import { useRef, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { ProductSelector } from './ProductSelector.jsx';

/**
 * Captura por código de barras (Enter agrega) o búsqueda por descripción.
 * Solo envía id/código y cantidad: el precio lo decide el backend.
 */
export function ProductSearch({ onAgregar, permiteProductoComun }) {
  const { api } = useApi();
  const [texto, setTexto] = useState('');
  const [cant, setCant] = useState('1');
  const [resultados, setResultados] = useState(null);
  const ref = useRef(null);

  const limpiar = () => { setTexto(''); setCant('1'); setResultados(null); ref.current?.focus(); };

  async function enviar(e) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    if (/^\d{4,}$/.test(t)) {
      const ok = await onAgregar({ codigoBarras: t, cantidad: Number(cant) || 1 });
      if (ok) return limpiar();
    }
    setResultados(await api.buscarProductos(t));
  }

  async function elegir(p) {
    if (await onAgregar({ idProducto: p.idProducto, cantidad: Number(cant) || 1 })) limpiar();
  }

  async function productoComun() {
    const descripcion = window.prompt('Descripción del Producto Común');
    if (!descripcion) return;
    const precio = Number(window.prompt('Precio unitario'));
    if (!(precio > 0)) return;
    if (await onAgregar({ productoComun: { descripcion, precio }, cantidad: Number(cant) || 1 })) limpiar();
  }

  return (
    <div className="product-search">
      <form onSubmit={enviar} className="fila">
        <label className="campo corto">Cant.
          <input type="number" min="0.001" step="0.001" value={cant} onChange={(e) => setCant(e.target.value)} />
        </label>
        <label className="campo crece">Código de barras o descripción
          <input ref={ref} autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escanee o escriba y presione Enter" />
        </label>
        <button type="submit">Agregar</button>
        {permiteProductoComun && <button type="button" className="secundario" onClick={productoComun}>Producto común</button>}
      </form>
      <ProductSelector productos={resultados} onElegir={elegir} onCerrar={() => setResultados(null)} />
    </div>
  );
}
