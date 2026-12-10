import { useState } from 'react';

export function StockAdjustmentModal({ item, onClose, onSubmit }) {
  const [tipo, setTipo] = useState('INCREMENTO');
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(null);

  if (!item) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await onSubmit({
        idProducto: item.idProducto,
        idAlmacen: item.idAlmacen,
        tipo,
        cantidad: Number(cantidad),
        motivo,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <dialog open className="a3-modal">
      <form onSubmit={handleSubmit}>
        <h3>Ajuste de Inventario — {item.producto?.descripcion}</h3>
        <p>Existencia actual: <strong>{item.existencia}</strong></p>
        {error && <p className="a3-error">{error}</p>}
        <label>
          Tipo de movimiento
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="INCREMENTO">Entrada por Ajuste (+)</option>
            <option value="DECREMENTO">Salida por Ajuste (-)</option>
            <option value="MERMA">Salida por Merma (-)</option>
          </select>
        </label>
        <label>
          Cantidad
          <input type="number" step="0.01" min="0.01" required value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        </label>
        <label>
          Motivo obligatorio (RNF18)
          <input type="text" required placeholder="Ej. Conteo físico cíclico / Producto caducado" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        <div>
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="submit">Registrar Movimiento</button>
        </div>
      </form>
    </dialog>
  );
}
