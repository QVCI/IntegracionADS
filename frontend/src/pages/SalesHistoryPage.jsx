import { useCallback, useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero, fechaHora } from '../utils/formato.js';
import { Mensaje } from '../components/Mensaje.jsx';
import { ReturnModal } from '../components/ReturnModal.jsx';

const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Historial de ventas con detalle, pagos y devoluciones; acceso a cancelar o devolver (CU6). */
export function SalesHistoryPage() {
  const { api, usuario } = useApi();
  const [filtros, setFiltros] = useState({ desde: hoy(), hasta: hoy(), folio: '' });
  const [datos, setDatos] = useState(null);
  const [venta, setVenta] = useState(null);
  const [devolviendo, setDevolviendo] = useState(false);
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const puedeDevolver = usuario.rol === 'ADMINISTRADOR' || usuario.permisos.includes('cancelar_devolver');

  const buscar = useCallback(() => api.listarVentas(filtros).then(setDatos).catch(setError), [api, filtros]);
  useEffect(() => { buscar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="historial">
      <form className="fila" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <label className="campo">Desde<input type="date" value={filtros.desde} onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })} /></label>
        <label className="campo">Hasta<input type="date" value={filtros.hasta} onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })} /></label>
        <label className="campo corto">Folio<input value={filtros.folio} onChange={(e) => setFiltros({ ...filtros, folio: e.target.value })} /></label>
        <button type="submit">Buscar</button>
      </form>
      <Mensaje error={error} exito={exito} onCerrar={() => { setError(null); setExito(null); }} />
      <div className="dos-columnas">
        <table>
          <thead><tr><th>Folio</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {datos?.ventas.map((v) => (
              <tr key={v.idVenta} className={`clicable ${venta?.idVenta === v.idVenta ? 'seleccionada' : ''}`} onClick={() => api.obtenerVenta(v.idVenta).then(setVenta).catch(setError)}>
                <td>{v.folio}</td><td>{fechaHora(v.fechaHoraCobro)}</td><td>{v.clienteNombre || 'Mostrador'}</td><td>{dinero(v.total)}</td>
                <td className={v.estado === 'CANCELADA' ? 'texto-error' : ''}>{v.estado}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {venta && (
          <div className="detalle">
            <h3>Folio {venta.folio} · {dinero(venta.total)}</h3>
            <ul>{venta.articulos.map((a) => <li key={a.idDetalleVenta}>{a.cantidad} × {a.descripcion} = {dinero(a.importe)}{a.cantidadDevuelta > 0 && ` (devuelto ${a.cantidadDevuelta})`}</li>)}</ul>
            <h4>Pagos</h4>
            <ul>{venta.pagos.map((p) => <li key={p.idPagoVenta}>{p.formaPagoNombre}: {dinero(p.monto)}{p.cambio > 0 && ` (cambio ${dinero(p.cambio)})`}</li>)}</ul>
            {venta.devoluciones.length > 0 && (<><h4>Devoluciones</h4><ul>{venta.devoluciones.map((d) => <li key={d.idDevolucion}>{d.tipo} {dinero(d.monto)} · {d.motivo} · {fechaHora(d.fechaHora)}</li>)}</ul></>)}
            {puedeDevolver && venta.estado === 'COMPLETADA' && <button type="button" onClick={() => setDevolviendo(true)}>Cancelar / devolver</button>}
          </div>
        )}
      </div>
      {devolviendo && (
        <ReturnModal venta={venta} onCerrar={() => setDevolviendo(false)} onTerminado={async (r) => {
          setDevolviendo(false);
          setExito(`Operación registrada. Reembolso en efectivo: ${dinero(r.montoReembolsoEfectivo)}; ajuste a crédito: ${dinero(r.montoAjusteCredito)}`);
          setVenta(await api.obtenerVenta(venta.idVenta)); buscar();
        }} />
      )}
    </section>
  );
}
