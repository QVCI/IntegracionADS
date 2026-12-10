import { useEffect, useState } from 'react';

export function PurchaseOrderForm({ api, sugerenciaIa = null, onCreated }) {
  const [proveedores, setProveedores] = useState([]);
  const [idProveedor, setIdProveedor] = useState(sugerenciaIa?.idProveedor || '');
  const [productosProveedor, setProductosProveedor] = useState([]);
  const [items, setItems] = useState(sugerenciaIa?.items || []);
  const [notas, setNotas] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listarProveedores({}).then((r) => setProveedores(r.proveedores));
  }, []);

  useEffect(() => {
    if (!idProveedor) {
      setProductosProveedor([]);
      return;
    }
    api.obtenerProveedor(idProveedor).then((r) => setProductosProveedor(r.productos));
  }, [idProveedor]);

  const agregarLinea = (rel) => {
    if (items.some((i) => Number(i.idProducto) === Number(rel.idProducto))) return;
    setItems([
      ...items,
      {
        idProducto: rel.idProducto,
        descripcion: rel.producto?.descripcion || `Producto #${rel.idProducto}`,
        cantidadSolicitada: 1,
        costoUnitario: rel.ultimoCosto,
      },
    ]);
  };

  const subtotal = items.reduce((s, i) => s + Number(i.cantidadSolicitada) * Number(i.costoUnitario), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.crearOrden({
        idProveedor: Number(idProveedor),
        items,
        notas,
        idRecomendacionIa: sugerenciaIa?.idRecomendacionIa || null,
      });
      onCreated?.(res.orden);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <h3>Nueva Orden de Compra {sugerenciaIa ? '(Confirmación de Sugerencia IA)' : ''}</h3>
      {error && <p className="a3-error">{error}</p>}
      <select required value={idProveedor} onChange={(e) => { setIdProveedor(e.target.value); setItems([]); }}>
        <option value="">-- Seleccione Proveedor Único (RN14) --</option>
        {proveedores.map((p) => (
          <option key={p.idProveedor} value={p.idProveedor}>{p.razonSocial}</option>
        ))}
      </select>

      {productosProveedor.length > 0 && (
        <div>
          <h4>Catálogo del Proveedor</h4>
          {productosProveedor.map((rel) => (
            <button type="button" key={rel.idProducto} onClick={() => agregarLinea(rel)}>
              + {rel.producto?.descripcion} (${rel.ultimoCosto})
            </button>
          ))}
        </div>
      )}

      <table>
        <thead>
          <tr><th>Producto</th><th>Cantidad</th><th>Costo Unit.</th><th>Subtotal</th></tr>
        </thead>
        <tbody>
          {items.map((it, idx) => (
            <tr key={it.idProducto}>
              <td>{it.descripcion}</td>
              <td>
                <input
                  type="number"
                  min="1"
                  value={it.cantidadSolicitada}
                  onChange={(e) => {
                    const copia = [...items];
                    copia[idx].cantidadSolicitada = Number(e.target.value);
                    setItems(copia);
                  }}
                />
              </td>
              <td>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={it.costoUnitario}
                  onChange={(e) => {
                    const copia = [...items];
                    copia[idx].costoUnitario = Number(e.target.value);
                    setItems(copia);
                  }}
                />
              </td>
              <td>${(it.cantidadSolicitada * it.costoUnitario).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Subtotal estimado: <strong>${subtotal.toFixed(2)}</strong></p>
      <input type="text" placeholder="Notas de la orden..." value={notas} onChange={(e) => setNotas(e.target.value)} />
      <button type="submit" disabled={!items.length}>Confirmar y Generar Orden</button>
    </form>
  );
}
