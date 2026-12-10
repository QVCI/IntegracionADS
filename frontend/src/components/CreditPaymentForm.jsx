import { useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';

/**
 * Cobro a crédito (RN8, RN9): requiere cliente con crédito autorizado; muestra disponible y
 * permite completar con efectivo. La validación definitiva la hace el backend al cobrar.
 */
export function CreditPaymentForm({ ticket, montoCredito, onMontoCredito, efectivo, onEfectivo }) {
  const { api } = useApi();
  const [estado, setEstado] = useState(null);
  useEffect(() => {
    if (!ticket.idCliente || !(Number(montoCredito) > 0)) { setEstado(null); return; }
    api.disponibilidadCredito(ticket.idCliente, Number(montoCredito)).then(setEstado).catch(() => setEstado(null));
  }, [api, ticket.idCliente, montoCredito]);

  if (!ticket.idCliente) return <p className="texto-error">Una venta de mostrador no puede cobrarse a crédito. Asigne un cliente al ticket.</p>;
  return (
    <div className="credito">
      <p>Cliente: <strong>{ticket.clienteNombre}</strong></p>
      <div className="fila">
        <label className="campo">A crédito
          <input type="number" min="0" step="0.01" value={montoCredito} onChange={(e) => onMontoCredito(e.target.value)} />
        </label>
        <label className="campo">Efectivo (resto)
          <input type="number" min="0" step="0.01" value={efectivo} onChange={(e) => onEfectivo(e.target.value)} />
        </label>
      </div>
      {estado && (
        <p className={estado.autorizado ? 'texto-exito' : 'texto-error'}>
          {estado.autorizado ? `Crédito disponible: ${dinero(estado.disponible)}. Nuevo saldo: ${dinero(estado.saldoNuevo)}` : `${estado.mensaje}. Disponible: ${dinero(estado.disponible)}`}
        </p>
      )}
    </div>
  );
}
