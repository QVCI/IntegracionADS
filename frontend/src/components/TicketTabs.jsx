import { dinero } from '../utils/formato.js';

/** Pestañas de tickets abiertos (varios tickets y tickets pendientes con nombre). */
export function TicketTabs({ tickets, activoId, onSeleccionar, onNuevo, onRenombrar, onDescartar }) {
  return (
    <div className="ticket-tabs" role="tablist">
      {tickets.map((t, i) => (
        <div key={t.idVenta} className={`tab ${t.idVenta === activoId ? 'activa' : ''}`}>
          <button type="button" role="tab" aria-selected={t.idVenta === activoId} onClick={() => onSeleccionar(t.idVenta)}>
            {t.nombreTicket || `Ticket ${i + 1}`} <small>{dinero(t.total)}</small>
          </button>
          {t.idVenta === activoId && (
            <>
              <button type="button" className="enlace" title="Guardar como pendiente con nombre" onClick={() => {
                const nombre = window.prompt('Nombre del ticket pendiente', t.nombreTicket ?? '');
                if (nombre !== null) onRenombrar(t.idVenta, nombre.trim() || null);
              }}>✎</button>
              <button type="button" className="enlace" title="Descartar ticket" onClick={() => onDescartar(t.idVenta)}>✕</button>
            </>
          )}
        </div>
      ))}
      <button type="button" className="tab-nueva" onClick={onNuevo} title="Nuevo ticket">+ Nuevo</button>
    </div>
  );
}
