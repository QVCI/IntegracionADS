export function StockMovementHistory({ movimientos }) {
  return (
    <table className="a3-table">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Almacén</th>
          <th>Tipo</th>
          <th>Cantidad</th>
          <th>Ant. / Nueva</th>
          <th>Folio</th>
          <th>Motivo</th>
        </tr>
      </thead>
      <tbody>
        {movimientos.map((m) => (
          <tr key={m.idMovimiento}>
            <td>{new Date(m.fechaMovimiento).toLocaleString()}</td>
            <td>{m.nombreAlmacen}</td>
            <td>{m.tipoMovimiento}</td>
            <td>{m.naturaleza === 'ENTRADA' ? `+${m.cantidad}` : `-${m.cantidad}`}</td>
            <td>{m.existenciaAnterior} → <strong>{m.existenciaNueva}</strong></td>
            <td>{m.folioReferencia || '—'}</td>
            <td>{m.motivo}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
