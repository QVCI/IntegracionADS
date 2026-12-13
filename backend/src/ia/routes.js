import { Router } from 'express';

export function iaRouter(pool, auth, crearOrden, url = process.env.IA_URL ?? 'http://127.0.0.1:8001') {
  const r = Router(), admin = auth.requirePermiso('admin');
  const q = async (sql, p) => (await pool.query(sql, p))[0];
  const python = async (ruta, cuerpo) => {
    try {
      const resp = await fetch(`${url}${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(30000) });
      return { estado: resp.status, datos: await resp.json() };
    } catch { return { estado: 503, datos: { error: 'El servicio de IA no está disponible' } }; }
  };

  r.get('/prediccion', admin, async (req, res) => {
    const fecha = String(req.query.fecha ?? new Date(Date.now() + 864e5).toLocaleDateString('en-CA'));
    const historial = await q(
      `SELECT DATE_FORMAT(fecha_hora_cobro,'%Y-%m-%d') AS fecha, SUM(total) AS total
       FROM vw_a2_ventas_cobradas WHERE estado='COMPLETADA' AND id_sucursal=? AND fecha_hora_cobro < CURDATE()
       GROUP BY 1 ORDER BY 1`, [req.user.sucursalId]);
    const { estado, datos } = await python('/analizar', { fecha, historial });
    res.status(estado).json(datos);
  });

  r.post('/recomendaciones/generar', admin, async (req, res) => {
    const suc = req.user.sucursalId;
    const stock = await q(`SELECT s.id_producto, s.existencia, s.stock_minimo FROM inventario_stock s
      JOIN producto p ON p.id_producto = s.id_producto AND p.activo WHERE s.id_sucursal=?`, [suc]);
    const ventas = await q(
      `SELECT d.id_producto, DATE(v.fecha_hora_cobro) AS dia, SUM(d.cantidad - d.cantidad_devuelta) AS n
       FROM vw_a2_detalle_ventas_cobradas d JOIN vw_a2_ventas_cobradas v ON v.id_venta = d.id_venta
       WHERE v.estado='COMPLETADA' AND v.id_sucursal=? AND v.fecha_hora_cobro >= CURDATE() - INTERVAL 30 DAY
       GROUP BY 1, 2`, [suc]);
    const prov = await q('SELECT id_producto, id_proveedor, ultimo_costo FROM producto_proveedor WHERE activo ORDER BY es_principal ASC');
    const proveedor = new Map(prov.map(p => [Number(p.id_producto), p]));
    const productos = stock.map(s => {
      const dias = Array(30).fill(0);
      ventas.filter(v => v.id_producto === s.id_producto).forEach((v, i) => { dias[i] = Number(v.n); });
      return { idProducto: Number(s.id_producto), existencia: Number(s.existencia), stockMinimo: Number(s.stock_minimo), ventasDiarias: dias };
    });
    const { estado, datos } = await python('/analizar-compras', { productos });
    if (estado !== 200) return res.status(estado).json(datos);
    await q("DELETE FROM recomendacion_compra WHERE id_sucursal=? AND estado='PENDIENTE'", [suc]);
    for (const x of datos.recomendaciones) {
      const p = proveedor.get(x.idProducto);
      await q(`INSERT INTO recomendacion_compra (id_sucursal,id_producto,id_proveedor,cantidad_sugerida,costo_unitario,justificacion)
               VALUES (?,?,?,?,?,?)`, [suc, x.idProducto, p?.id_proveedor ?? null, x.cantidadSugerida, p?.ultimo_costo ?? 0, x.justificacion]);
    }
    res.json({ generadas: datos.recomendaciones.length });
  });

  r.get('/recomendaciones', admin, async (req, res) => res.json(await q(
    `SELECT r.*, p.descripcion FROM recomendacion_compra r JOIN producto p ON p.id_producto=r.id_producto
     WHERE r.id_sucursal=? AND r.estado='PENDIENTE'`, [req.user.sucursalId])));

  r.post('/recomendaciones/:id/confirmar', admin, async (req, res) => {
    const [rec] = await q("SELECT * FROM recomendacion_compra WHERE id=? AND id_sucursal=? AND estado='PENDIENTE'", [req.params.id, req.user.sucursalId]);
    if (!rec) return res.status(404).json({ error: 'Recomendación no encontrada' });
    if (!rec.id_proveedor) return res.status(409).json({ error: 'El producto no tiene proveedor asociado' });
    const orden = await crearOrden({ idSucursal: req.user.sucursalId, idProveedor: Number(rec.id_proveedor), idUsuarioCrea: req.user.id,
      idRecomendacionIa: Number(rec.id), items: [{ idProducto: Number(rec.id_producto), cantidadSolicitada: Number(rec.cantidad_sugerida),
        costoUnitario: Number(rec.costo_unitario) }] });
    await q("UPDATE recomendacion_compra SET estado='CONFIRMADA', id_orden_compra=? WHERE id=?", [orden.idOrdenCompra ?? orden.id ?? null, rec.id]);
    res.status(201).json({ orden });
  });

  r.post('/recomendaciones/:id/descartar', admin, async (req, res) => {
    await q("UPDATE recomendacion_compra SET estado='DESCARTADA' WHERE id=? AND id_sucursal=?", [req.params.id, req.user.sucursalId]);
    res.json({ ok: true });
  });
  return r;
}
