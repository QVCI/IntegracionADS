import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';
import { Mensaje } from './Mensaje.jsx';

/** Cancelación total o devolución parcial (CU6). El motivo es obligatorio (RN13). */
export function ReturnModal({ venta, onTerminado, onCerrar }) {
  const { api } = useApi();
  const [tipo, setTipo] = useState('DEVOLUCION');
  const [motivo, setMotivo] = useState('');
  const [cantidades, setCantidades] = useState({});
  const [error, setError] = useState(null);

  async function confirmar() {
    try {
      const r = tipo === 'CANCELACION'
        ? await api.cancelarVenta(venta.idVenta, motivo)
        : await api.devolver(venta.idVenta, motivo, Object.entries(cantidades).filter(([, c]) => Number(c) > 0)
          .map(([id, c]) => ({ idDetalleVenta: Number(id), cantidad: Number(c) })));
      onTerminado(r);
    } catch (e) { setError(e); }
  }

  return (
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-label="Cancelar o devolver">
      <div className="modal">
        <h2>Venta folio {venta.folio}</h2>
        <div className="metodos">
          <button type="button" className={tipo === 'DEVOLUCION' ? 'activo' : ''} onClick={() => setTipo('DEVOLUCION')}>Devolver artículos</button>
          <button type="button" className={tipo === 'CANCELACION' ? 'activo' : ''} onClick={() => setTipo('CANCELACION')}>Cancelar venta</button>
        </div>
        {tipo === 'DEVOLUCION' && (
          <table>
            <thead><tr><th>Artículo</th><th>Vendido</th><th>Devuelto</th><th>A devolver</th></tr></thead>
            <tbody>
              {venta.articulos.map((a) => (
                <tr key={a.idDetalleVenta}>
                  <td>{a.descripcion}</td><td>{a.cantidad}</td><td>{a.cantidadDevuelta}</td>
                  <td><input type="number" min="0" max={a.cantidad - a.cantidadDevuelta} step="0.001" className="cantidad"
                    value={cantidades[a.idDetalleVenta] ?? ''} disabled={a.cantidad === a.cantidadDevuelta}
                    onChange={(e) => setCantidades({ ...cantidades, [a.idDetalleVenta]: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tipo === 'CANCELACION' && <p>Se cancelará el total pendiente de la venta ({dinero(venta.total)}) y se reintegrará la existencia.</p>}
        <label className="campo">Motivo *
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={motivo.trim() ? '' : 'requerido'} />
        </label>
        <Mensaje error={error} />
        <div className="acciones">
          <button type="button" className="secundario" onClick={onCerrar}>Cerrar</button>
          <button type="button" disabled={!motivo.trim()} onClick={confirmar}>Confirmar</button>
        </div>
      </div>
    </div>
  );
}
