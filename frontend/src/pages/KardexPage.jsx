import { useEffect, useState } from 'react';

export function KardexPage({ api, idProducto }) {
  const [kardex, setKardex] = useState(null);

  useEffect(() => {
    if (idProducto) api.obtenerKardex(idProducto, {}).then((r) => setKardex(r.kardex));
  }, [idProducto]);

  if (!kardex) return <p>Seleccione un producto para consultar su Kardex.</p>;

  return (
    <section>
      <h2>Kardex: {kardex.producto.descripcion} ({kardex.producto.codigoBarras})</h2>
      <div>
        <span>Saldo Inicial: {kardex.resumen.saldoInicial}</span> |{' '}
        <span>Entradas: +{kardex.resumen.totalEntradas}</span> |{' '}
        <span>Salidas: -{kardex.resumen.totalSalidas}</span> |{' '}
        <strong>Saldo Final: {kardex.resumen.saldoFinal}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Tipo</th>
            <th>Folio / Ref</th>
            <th>Motivo</th>
            <th>Entrada</th>
            <th>Salida</th>
            <th>Saldo</th>
            <th>Costo Unit.</th>
          </tr>
        </thead>
        <tbody>
          {kardex.movimientos.map((m) => (
            <tr key={m.idMovimiento}>
              <td>{new Date(m.fechaMovimiento).toLocaleString()}</td>
              <td>{m.tipoMovimiento}</td>
              <td>{m.folioReferencia || '—'}</td>
              <td>{m.motivo}</td>
              <td>{m.entradaCantidad || '—'}</td>
              <td>{m.salidaCantidad || '—'}</td>
              <td><strong>{m.saldoExistencia}</strong></td>
              <td>${m.costoUnitario.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
