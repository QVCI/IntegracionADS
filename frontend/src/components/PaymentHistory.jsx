import { dinero, fechaHora } from '../utils/formato.js';

/** Movimientos del estado de cuenta: cargos por venta a crédito, abonos y reversos. */
const ETIQUETAS = { CARGO_VENTA: 'Venta a crédito', ABONO: 'Abono', CANCELACION_VENTA: 'Cancelación', DEVOLUCION: 'Devolución' };
export function PaymentHistory({ movimientos }) {
  return (
    <table className="payment-history">
      <thead><tr><th>Fecha</th><th>Concepto</th><th>Cargo</th><th>Abono</th><th>Saldo</th></tr></thead>
      <tbody>
        {movimientos.length === 0 && <tr><td colSpan={5} className="vacio">Sin movimientos</td></tr>}
        {movimientos.map((m) => (
          <tr key={m.idMovimientoCredito}>
            <td>{fechaHora(m.fechaHora)}</td>
            <td>{ETIQUETAS[m.tipo]}{m.folioVenta ? ` · folio ${m.folioVenta}` : ''}</td>
            <td>{m.cargo ? dinero(m.cargo) : ''}</td><td>{m.abono ? dinero(m.abono) : ''}</td><td>{dinero(m.saldoNuevo)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
