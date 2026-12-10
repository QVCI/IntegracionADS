import { useEffect, useState } from 'react';

export function LowStockProductsPage({ api, onCrearOrden }) {
  const [productos, setProductos] = useState([]);

  useEffect(() => {
    api.obtenerBajoStock({}).then((r) => setProductos(r.productosBajoStock));
  }, []);

  return (
    <section>
      <h2>Productos con Bajo Stock (RN21)</h2>
      <table>
        <thead>
          <tr><th>Código</th><th>Producto</th><th>Almacén</th><th>Existencia</th><th>Mínimo</th><th>Déficit</th></tr>
        </thead>
        <tbody>
          {productos.map((p) => (
            <tr key={`${p.idAlmacen}-${p.idProducto}`}>
              <td>{p.producto?.codigoBarras || '—'}</td>
              <td>{p.producto?.descripcion || `#${p.idProducto}`}</td>
              <td>{p.nombreAlmacen}</td>
              <td>{p.existencia}</td>
              <td>{p.stockMinimo}</td>
              <td><strong>{p.deficit}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
      {onCrearOrden && <button onClick={onCrearOrden}>Ir a Órdenes de Compra</button>}
    </section>
  );
}
