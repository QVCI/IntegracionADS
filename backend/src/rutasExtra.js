import { Router } from 'express';
import { leerConfiguracion } from './integracion/puertosReales.js';

export function rutasExtra(pool, auth) {
  const r = Router(), sesion = auth.requirePermiso(), admin = auth.requirePermiso('admin');
  const q = async (sql, p) => (await pool.query(sql, p))[0];

  r.get('/auth/me', sesion, async (req, res) => {
    const [u] = await q('SELECT nombre FROM usuario WHERE id=?', [req.user.id]);
    const p = await q('SELECT permiso FROM permiso_usuario WHERE usuario_id=?', [req.user.id]);
    res.json({ idUsuario: req.user.id, idSucursal: req.user.sucursalId, rol: req.user.rol,
      nombre: u.nombre, permisos: p.map(x => x.permiso) });
  });
  r.get('/cajas', sesion, async (req, res) => res.json(await q(
    `SELECT c.id, c.nombre, t.id AS turnoId, t.usuario_id AS usuarioId FROM caja c
     LEFT JOIN turno t ON t.caja_id=c.id AND t.estado<>'CERRADO' WHERE c.sucursal_id=?`, [req.user.sucursalId])));
  r.get('/productos', sesion, async (req, res) => res.json(await q(
    'SELECT id_producto AS id, codigo_barras AS codigo, descripcion, precio_venta AS precio FROM producto WHERE activo')));
  r.get('/reportes/ventas', admin, async (req, res) => res.json(await q(
    `SELECT DATE_FORMAT(fecha_hora_cobro,'%Y-%m-%d') AS fecha, COUNT(*) AS ventas, SUM(total) AS total, SUM(ganancia) AS ganancia
     FROM vw_a2_ventas_cobradas WHERE estado='COMPLETADA' AND id_sucursal=? GROUP BY 1 ORDER BY 1 DESC LIMIT 60`,
    [req.user.sucursalId])));
  r.get('/reportes/top-productos', admin, async (req, res) => res.json(await q(
    `SELECT d.descripcion AS producto, SUM(d.cantidad - d.cantidad_devuelta) AS unidades,
            ROUND(SUM(d.importe * (d.cantidad - d.cantidad_devuelta) / d.cantidad), 2) AS importe
     FROM vw_a2_detalle_ventas_cobradas d JOIN vw_a2_ventas_cobradas v ON v.id_venta = d.id_venta
     WHERE v.estado='COMPLETADA' AND v.id_sucursal=? AND v.fecha_hora_cobro >= CURDATE() - INTERVAL 30 DAY
     GROUP BY d.id_producto, d.descripcion ORDER BY unidades DESC LIMIT 10`, [req.user.sucursalId])));
  r.get('/reportes/formas-pago', admin, async (req, res) => res.json(await q(
    `SELECT p.forma_pago_nombre AS forma_pago, COUNT(*) AS pagos, SUM(p.monto) AS monto
     FROM vw_a2_pagos_venta p WHERE p.estado_venta='COMPLETADA' AND p.id_sucursal=?
       AND p.fecha_hora >= CURDATE() - INTERVAL 30 DAY GROUP BY 1`, [req.user.sucursalId])));
  r.get('/reportes/inventario-valorizado', admin, async (req, res) => res.json(await q(
    `SELECT p.descripcion AS producto, s.existencia, s.costo_promedio, ROUND(s.existencia * s.costo_promedio, 2) AS valor
     FROM inventario_stock s JOIN producto p ON p.id_producto = s.id_producto AND p.activo WHERE s.id_sucursal=? ORDER BY valor DESC`,
    [req.user.sucursalId])));
  const COLUMNAS = { productoComunHabilitado: 'producto_comun_habilitado', ofrecerCredito: 'ofrecer_credito',
    permitirExistenciaNegativa: 'permitir_existencia_negativa', bloquearCobroMenor: 'bloquear_cobro_menor', comprasHabilitadas: 'compras_habilitadas' };
  r.get('/configuracion', admin, async (req, res) => {
    const formas = await q('SELECT id_forma_pago AS id, nombre, habilitada FROM forma_pago');
    res.json({ ...(await leerConfiguracion(pool)), formasPago: formas.map(f => ({ ...f, habilitada: Boolean(f.habilitada) })) });
  });
  r.put('/configuracion', admin, async (req, res) => {
    const campos = Object.keys(req.body ?? {}).filter(k => COLUMNAS[k] && typeof req.body[k] === 'boolean');
    if (!campos.length) return res.status(400).json({ error: 'No hay ajustes válidos que guardar' });
    await q(`UPDATE configuracion SET ${campos.map(k => `${COLUMNAS[k]}=?`).join(',')} WHERE id=1`, campos.map(k => req.body[k]));
    res.json(await leerConfiguracion(pool));
  });
  r.put('/formas-pago/:id', admin, async (req, res) => {
    if (Number(req.params.id) === 1 && req.body?.habilitada === false)
      return res.status(409).json({ error: 'El efectivo no se puede deshabilitar' });
    await q('UPDATE forma_pago SET habilitada=? WHERE id_forma_pago=?', [Boolean(req.body?.habilitada), req.params.id]);
    res.json({ ok: true });
  });
  return r;
}
