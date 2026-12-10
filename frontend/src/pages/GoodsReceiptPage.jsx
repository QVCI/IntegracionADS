import { useEffect, useState } from 'react';
import { GoodsReceiptForm } from '../components/GoodsReceiptForm.jsx';

export function GoodsReceiptPage({ api }) {
  const [pendientes, setPendientes] = useState([]);
  const [ordenActiva, setOrdenActiva] = useState(null);

  const cargar = () => api.listarPendientesRecepcion({}).then((r) => setPendientes(r.ordenesPendientes));

  useEffect(() => { cargar(); }, []);

  return (
    <section>
      <h2>Recepción de Mercancía (CU11)</h2>
      <ul>
        {pendientes.map((o) => (
          <li key={o.idOrdenCompra}>
            {o.folio} — {o.proveedorNombre} (${Number(o.total).toFixed(2)}){' '}
            <button onClick={() => api.obtenerOrden(o.idOrdenCompra).then((r) => setOrdenActiva(r.orden))}>
              Recibir
            </button>
          </li>
        ))}
      </ul>
      {ordenActiva && (
        <GoodsReceiptForm
          orden={ordenActiva}
          onConfirmarRecepcion={async (payload) => {
            await api.recibirMercancia(ordenActiva.idOrdenCompra, payload);
            setOrdenActiva(null);
            await cargar();
          }}
        />
      )}
    </section>
  );
}
