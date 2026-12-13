import { useState } from 'react';

export function GoodsReceiptForm({ orden, onConfirmarRecepcion }) {
  const [partidas, setPartidas] = useState(
    orden.detalles.map((d) => ({
      idProducto: d.idProducto,
      descripcion: d.producto?.descripcion || `Producto #${d.idProducto}`,
      cantidadSolicitada: d.cantidadSolicitada,
      cantidadRecibida: d.cantidadSolicitada,
      costoUnitarioReal: d.costoUnitario,
    }))
  );
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEnviando(true);
    try {
      await onConfirmarRecepcion({ partidasRecibidas: partidas, notasRecepcion: notas });
    } finally { setEnviando(false); }
  };

  return (
    <form onSubmit={handleSubmit}>
      <h3>Recepción de Orden {orden.folio} — {orden.proveedorNombre}</h3>
      <table>
        <thead>
          <tr><th>Producto</th><th>Solicitado</th><th>Recibido</th><th>Costo Real</th></tr>
        </thead>
        <tbody>
          {partidas.map((p, idx) => (
            <tr key={p.idProducto}>
              <td>{p.descripcion}</td>
              <td>{p.cantidadSolicitada}</td>
              <td>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={p.cantidadRecibida}
                  onChange={(e) => {
                    const copia = partidas.map((x) => ({ ...x }));
                    copia[idx].cantidadRecibida = Number(e.target.value);
                    setPartidas(copia);
                  }}
                />
              </td>
              <td>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={p.costoUnitarioReal}
                  onChange={(e) => {
                    const copia = partidas.map((x) => ({ ...x }));
                    copia[idx].costoUnitarioReal = Number(e.target.value);
                    setPartidas(copia);
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <input type="text" placeholder="Observaciones de recepción" value={notas} onChange={(e) => setNotas(e.target.value)} />
      <button type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Confirmar Recepción y Actualizar Stock'}</button>
    </form>
  );
}
