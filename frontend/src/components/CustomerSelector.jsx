import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';

/** Asigna o quita el cliente del ticket. Sin cliente = venta de mostrador (RN8). */
export function CustomerSelector({ ticket, onAsignar }) {
  const { api } = useApi();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState(null);

  if (ticket?.idCliente) {
    return (
      <div className="customer-selector fila">
        <span>Cliente: <strong>{ticket.clienteNombre}</strong></span>
        <button type="button" className="enlace" onClick={() => onAsignar(null)}>Quitar cliente</button>
      </div>
    );
  }
  return (
    <div className="customer-selector">
      <form className="fila" onSubmit={async (e) => { e.preventDefault(); setLista(await api.listarClientes({ q })); }}>
        <label className="campo crece">Asignar cliente (opcional)
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, teléfono o número" />
        </label>
        <button type="submit" className="secundario">Buscar</button>
      </form>
      {lista && (
        <ul className="lista">
          {lista.length === 0 && <li>Sin resultados</li>}
          {lista.map((c) => (
            <li key={c.idCliente}>
              <button type="button" className="enlace" onClick={() => { onAsignar(c.idCliente); setLista(null); setQ(''); }}>
                {c.nombreCompleto} {c.tieneCreditoAutorizado && <small>· crédito disponible {dinero(c.creditoDisponible)}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
