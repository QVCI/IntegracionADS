import { Router } from 'express';
import { generarCfdi, cfdiHtml } from './cfdi.js';

const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/;

export function facturacionRouter(pool, auth) {
  const r = Router(), sesion = auth.requirePermiso();
  const q = async (sql, p) => (await pool.query(sql, p))[0];

  r.get('/facturas', sesion, async (req, res) => res.json(await q(
    'SELECT id, id_venta, serie, folio, uuid, rfc_receptor, nombre_receptor, total, creado_en FROM factura WHERE id_sucursal=? ORDER BY id DESC LIMIT 100',
    [req.user.sucursalId])));

  r.post('/facturas', sesion, async (req, res) => {
    const { receptor = {}, folio } = req.body ?? {};
    let { idVenta } = req.body ?? {};
    const rfc = String(receptor.rfc ?? '').toUpperCase().trim();
    if ((!idVenta && !folio) || !RFC.test(rfc) || !receptor.nombre || !receptor.regimenFiscal || !receptor.usoCfdi || !/^\d{5}$/.test(receptor.codigoPostal ?? ''))
      return res.status(400).json({ error: 'Datos fiscales del receptor incompletos o RFC inválido' });
    const [venta] = idVenta
      ? await q('SELECT * FROM vw_a2_ventas_cobradas WHERE id_venta=? AND id_sucursal=?', [idVenta, req.user.sucursalId])
      : await q('SELECT * FROM vw_a2_ventas_cobradas WHERE folio=? AND id_sucursal=?', [String(folio).trim(), req.user.sucursalId]);
    idVenta = venta?.id_venta;
    if (!venta || venta.estado !== 'COMPLETADA') return res.status(404).json({ error: 'Venta no encontrada o no está completada' });
    if ((await q('SELECT id FROM factura WHERE id_venta=?', [idVenta])).length) return res.status(409).json({ error: 'La venta ya fue facturada' });
    const lineas = await q('SELECT * FROM vw_a2_detalle_ventas_cobradas WHERE id_venta=?', [idVenta]);
    const [pago] = await q('SELECT tipo FROM vw_a2_pagos_venta WHERE id_venta=? ORDER BY monto DESC LIMIT 1', [idVenta]);
    const [{ siguiente }] = await q('SELECT COALESCE(MAX(folio),0)+1 AS siguiente FROM factura WHERE id_sucursal=?', [req.user.sucursalId]);
    const datos = { ...receptor, rfc };
    const f = generarCfdi({ venta, lineas, formaPago: pago?.tipo, receptor: datos, serie: 'A', folio: siguiente });
    if (!f.conceptos.length) return res.status(409).json({ error: 'La venta no tiene conceptos facturables' });
    const [ins] = await pool.query(
      'INSERT INTO factura (id_venta,id_sucursal,serie,folio,uuid,rfc_receptor,nombre_receptor,total,xml) VALUES (?,?,?,?,?,?,?,?,?)',
      [idVenta, req.user.sucursalId, 'A', siguiente, f.uuid, rfc, receptor.nombre, f.total, f.xml]);
    res.status(201).json({ id: ins.insertId, uuid: f.uuid, total: f.total });
  });

  const obtener = async (req, res) => {
    const [f] = await q('SELECT * FROM factura WHERE id=? AND id_sucursal=?', [req.params.id, req.user.sucursalId]);
    if (!f) res.status(404).json({ error: 'Factura no encontrada' });
    return f;
  };
  r.get('/facturas/:id/xml', sesion, async (req, res) => {
    const f = await obtener(req, res); if (!f) return;
    res.type('application/xml').set('Content-Disposition', `attachment; filename="${f.uuid}.xml"`).send(f.xml);
  });
  r.get('/facturas/:id/html', sesion, async (req, res) => {
    const f = await obtener(req, res); if (!f) return;
    const get = (a, x) => (x.match(new RegExp(`${a}="([^"]*)"`)) ?? [])[1] ?? '';
    const lineas = await q('SELECT * FROM vw_a2_detalle_ventas_cobradas WHERE id_venta=?', [f.id_venta]);
    const [venta] = await q('SELECT * FROM vw_a2_ventas_cobradas WHERE id_venta=?', [f.id_venta]);
    const rec = f.xml.match(/<cfdi:Receptor [^>]*>/)[0];
    const receptor = { rfc: f.rfc_receptor, nombre: f.nombre_receptor, regimenFiscal: get('RegimenFiscalReceptor', rec),
      usoCfdi: get('UsoCFDI', rec), codigoPostal: get('DomicilioFiscalReceptor', rec) };
    const d = generarCfdi({ venta, lineas, receptor, serie: f.serie, folio: f.folio });
    Object.assign(d, { uuid: f.uuid, fecha: get('Fecha', f.xml), sello: get('Sello', f.xml), cadena: `||4.0|${f.serie}|${f.folio}|${get('Fecha', f.xml)}|${Number(f.total).toFixed(2)}|MXN|${d.emisor.rfc}|${f.rfc_receptor}|${f.uuid}||` });
    res.type('html').send(cfdiHtml(d, receptor, f.serie, f.folio));
  });
  return r;
}
