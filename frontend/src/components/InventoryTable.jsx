export function InventoryTable({ items, onAjustar, onVerKardex }) {
  return (
    <table className="a3-table">
      <thead>
        <tr>
          <th>Código</th>
          <th>Producto</th>
          <th>Almacén</th>
          <th>Existencia</th>
          <th>Mínimo</th>
          <th>Costo Prom.</th>
          <th>Estado</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        {items.map((row) => (
          <tr key={row.idInventarioStock}>
            <td>{row.producto?.codigoBarras || '—'}</td>
            <td>{row.producto?.descripcion || `Producto #${row.idProducto}`}</td>
            <td>{row.nombreAlmacen}</td>
            <td><strong>{row.existencia}</strong></td>
            <td>{row.stockMinimo}</td>
            <td>${row.costoPromedio.toFixed(2)}</td>
            <td>
              {row.alertaBajoStock ? (
                <span className="badge badge-danger">Bajo Stock</span>
              ) : (
                <span className="badge badge-ok">Óptimo</span>
              )}
            </td>
            <td>
              <button onClick={() => onAjustar(row)}>Ajuste / Merma</button>
              <button onClick={() => onVerKardex(row.idProducto)}>Kardex</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
