import { cantidad, dinero } from '../utils/formato.js';

/** Resultados de búsqueda con precio y disponibilidad. */
export function ProductSelector({ productos, onElegir, onCerrar }) {
  if (!productos) return null;
  return (
    <div className="selector">
      <div className="selector-titulo">
        <strong>{productos.length ? 'Seleccione un producto' : 'Sin resultados'}</strong>
        <button type="button" className="enlace" onClick={onCerrar}>Cerrar</button>
      </div>
      <table>
        <thead><tr><th>Código</th><th>Descripción</th><th>Precio</th><th>Mayoreo</th><th>Existencia</th></tr></thead>
        <tbody>
          {productos.map((p) => (
            <tr key={p.idProducto} className="clicable" onClick={() => onElegir(p)}>
              <td>{p.codigoBarras}</td><td>{p.descripcion}</td><td>{dinero(p.precioVenta)}</td>
              <td>{p.precioMayoreo ? dinero(p.precioMayoreo) : '—'}</td>
              <td className={p.usaInventario && p.existencia <= 0 ? 'texto-error' : ''}>{p.usaInventario ? cantidad(p.existencia) : 'N/A'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
