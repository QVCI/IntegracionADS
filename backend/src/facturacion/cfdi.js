import { createHash, randomUUID } from 'node:crypto';

const EMISOR = {
  rfc: process.env.EMISOR_RFC ?? 'EKU9003173C9', nombre: process.env.EMISOR_NOMBRE ?? 'ESCUELA KEMPER URGATE',
  regimen: '601', cp: process.env.EMISOR_CP ?? '07738',
};
const FORMA = { EFECTIVO: '01', TARJETA: '04', TRANSFERENCIA: '03' };
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const f2 = n => Number(n).toFixed(2);
const attrs = o => Object.entries(o).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');

export function generarCfdi({ venta, lineas, formaPago, receptor, serie, folio }) {
  const conceptos = lineas.map(l => {
    const base = Number(l.base_gravable), tasa = Number(l.tasa_iva) / 100, iva = Number(l.iva);
    return { l, base, tasa, iva, cant: Number(l.cantidad) - Number(l.cantidad_devuelta ?? 0) };
  }).filter(c => c.cant > 0);
  const subtotal = conceptos.reduce((s, c) => s + c.base, 0);
  const traslados = {};
  for (const c of conceptos) {
    const t = traslados[c.tasa] ??= { base: 0, importe: 0 };
    t.base += c.base; t.importe += c.iva;
  }
  const totalIva = Object.values(traslados).reduce((s, t) => s + t.importe, 0);
  const total = subtotal + totalIva, uuid = randomUUID().toUpperCase();
  const fecha = new Date().toISOString().slice(0, 19);
  const comp = { Version: '4.0', Serie: serie, Folio: folio, Fecha: fecha, FormaPago: venta.es_credito ? '99' : (FORMA[formaPago] ?? '99'),
    SubTotal: f2(subtotal), Moneda: 'MXN', Total: f2(total), TipoDeComprobante: 'I', Exportacion: '01',
    MetodoPago: venta.es_credito ? 'PPD' : 'PUE', LugarExpedicion: EMISOR.cp };
  const cadena = `||4.0|${serie}|${folio}|${fecha}|${f2(total)}|MXN|${EMISOR.rfc}|${receptor.rfc}|${uuid}||`;
  const sello = createHash('sha256').update(cadena).digest('base64');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- SIMULACIÓN SIN VALIDEZ FISCAL -->
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" ${attrs({ ...comp, NoCertificado: '00000000000000000000', Sello: sello })}>
  <cfdi:Emisor ${attrs({ Rfc: EMISOR.rfc, Nombre: EMISOR.nombre, RegimenFiscal: EMISOR.regimen })}/>
  <cfdi:Receptor ${attrs({ Rfc: receptor.rfc, Nombre: receptor.nombre, DomicilioFiscalReceptor: receptor.codigoPostal,
    RegimenFiscalReceptor: receptor.regimenFiscal, UsoCFDI: receptor.usoCfdi })}/>
  <cfdi:Conceptos>
${conceptos.map(c => `    <cfdi:Concepto ${attrs({ ClaveProdServ: '01010101', NoIdentificacion: c.l.codigo_barras ?? '', Cantidad: c.cant,
      ClaveUnidad: 'H87', Unidad: 'Pieza', Descripcion: c.l.descripcion, ValorUnitario: f2(c.base / c.cant), Importe: f2(c.base), ObjetoImp: '02' })}>
      <cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado ${attrs({ Base: f2(c.base), Impuesto: '002', TipoFactor: 'Tasa',
        TasaOCuota: c.tasa.toFixed(6), Importe: f2(c.iva) })}/></cfdi:Traslados></cfdi:Impuestos>
    </cfdi:Concepto>`).join('\n')}
  </cfdi:Conceptos>
  <cfdi:Impuestos ${attrs({ TotalImpuestosTrasladados: f2(totalIva) })}>
    <cfdi:Traslados>
${Object.entries(traslados).map(([tasa, t]) => `      <cfdi:Traslado ${attrs({ Base: f2(t.base), Impuesto: '002', TipoFactor: 'Tasa',
  TasaOCuota: Number(tasa).toFixed(6), Importe: f2(t.importe) })}/>`).join('\n')}
    </cfdi:Traslados>
  </cfdi:Impuestos>
  <cfdi:Complemento>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" ${attrs({ Version: '1.1', UUID: uuid, FechaTimbrado: fecha,
      RfcProvCertif: 'SIMULADO', SelloCFD: sello, NoCertificadoSAT: '00000000000000000000', SelloSAT: sello })}/>
  </cfdi:Complemento>
</cfdi:Comprobante>
`;
  return { xml, uuid, total: Number(f2(total)), emisor: EMISOR, conceptos, subtotal, totalIva, fecha, cadena, sello, comp };
}

export function cfdiHtml(f, receptor, serie, folio) {
  const fila = c => `<tr><td>${c.cant}</td><td>${esc(c.l.descripcion)}</td><td>$${f2(c.base / c.cant)}</td><td>$${f2(c.base)}</td></tr>`;
  return `<!doctype html><meta charset="utf-8"><title>Factura ${serie}${folio}</title>
<style>body{font:14px sans-serif;max-width:800px;margin:20px auto;position:relative}table{width:100%;border-collapse:collapse}
td,th{border:1px solid #999;padding:4px}.m{position:fixed;top:40%;left:10%;font-size:70px;color:rgba(200,0,0,.15);transform:rotate(-20deg);pointer-events:none}
.s{word-break:break-all;font-size:10px}</style>
<div class="m">SIN VALIDEZ FISCAL</div>
<h2>Factura (simulada) ${serie}-${folio}</h2>
<p><b>Emisor:</b> ${esc(f.emisor.nombre)} (${f.emisor.rfc}) · Régimen ${f.emisor.regimen} · CP ${f.emisor.cp}<br>
<b>Receptor:</b> ${esc(receptor.nombre)} (${esc(receptor.rfc)}) · Régimen ${esc(receptor.regimenFiscal)} · Uso CFDI ${esc(receptor.usoCfdi)} · CP ${esc(receptor.codigoPostal)}<br>
<b>Fecha:</b> ${f.fecha} · <b>Forma de pago:</b> ${f.comp.FormaPago} · <b>Método:</b> ${f.comp.MetodoPago} · <b>UUID:</b> ${f.uuid}</p>
<table><tr><th>Cant.</th><th>Descripción</th><th>Valor unitario</th><th>Importe</th></tr>${f.conceptos.map(fila).join('')}</table>
<p align="right">Subtotal $${f2(f.subtotal)}<br>IVA $${f2(f.totalIva)}<br><b>Total $${f2(f.total)} MXN</b></p>
<p class="s"><b>Cadena original:</b> ${esc(f.cadena)}<br><b>Sello:</b> ${f.sello}</p>
<p><i>Documento generado con fines académicos; no fue timbrado ante el SAT.</i></p>`;
}
