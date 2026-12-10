import { cantidad, dinero } from '../utils/formato.js';

/** Renglones del ticket: cantidades editables, eliminar artículo y totales calculados por el servidor. */
export function TicketTable({ ticket, onCambiarCantidad, onEliminar, puedeEliminar }) {
  if (!ticket) return null;
  return (
    <div className="ticket-table">
      <table>
        <thead><tr><th>Código</th><th>Descripción</th><th>Precio</th><th>Cant.</th><th>Importe</th><th /></tr></thead>
        <tbody>
          {ticket.articulos.length === 0 && <tr><td colSpan={6} className="vacio">Ticket vacío. Capture un producto.</td></tr>}
          {ticket.articulos.map((a) => (
            <tr key={a.idDetalleVenta}>
              <td>{a.codigoBarras ?? '—'}</td>
              <td>{a.descripcion}{a.esProductoComun && <span className="etiqueta">común</span>}</td>
              <td>{dinero(a.precioUnitario)}</td>
              <td>
                <input
                  type="number" min="0.001" step="0.001" className="cantidad" defaultValue={a.cantidad}
                  key={`${a.idDetalleVenta}-${a.cantidad}`}
                  onBlur={(e) => { const v = Number(e.target.value); if (v > 0 && v !== a.cantidad) onCambiarCantidad(a.idDetalleVenta, v); }}
                  aria-label={`Cantidad de ${a.descripcion}`}
                />
              </td>
              <td>{dinero(a.importe)}</td>
              <td>{puedeEliminar && <button type="button" className="enlace texto-error" onClick={() => onEliminar(a.idDetalleVenta)}>Quitar</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="totales">
        <span>{cantidad(ticket.articulos.reduce((s, a) => s + a.cantidad, 0))} artículos</span>
        <span>Subtotal {dinero(ticket.subtotal)}</span>
        <span>IVA {dinero(ticket.impuestos)}</span>
        <strong className="total">Total {dinero(ticket.total)}</strong>
      </div>
    </div>
  );
}
