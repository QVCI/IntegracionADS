import { useEffect, useState } from 'react';
import { GoodsReceiptForm } from '../components/GoodsReceiptForm.jsx';

export function GoodsReceiptPage({ api }) {
  const [pendientes, setPendientes] = useState([]);
  const [ordenActiva, setOrdenActiva] = useState(null);
  const [msg, setMsg] = useState({ texto: '', error: false });

  const cargar = () => api.listarPendientesRecepcion({}).then((r) => setPendientes(r.ordenesPendientes));

  useEffect(() => { cargar(); }, []);

  return (
    <section>
      <h2>Recepción de Mercancía (CU11)</h2>
      <ul>
        {pendientes.map((o) => (
          <li key={o.idOrdenCompra}>
            {o.folio} — {o.proveedorNombre} (${Number(o.total).toFixed(2)}){' '}
            <button type="button" onClick={async () => {
              try {
                setMsg({ texto: '', error: false });
                setOrdenActiva((await api.obtenerOrden(o.idOrdenCompra)).orden);
                setTimeout(() => document.getElementById('form-recepcion')?.scrollIntoView?.({ behavior: 'smooth' }), 50);
              } catch (e) { setMsg({ texto: e.message, error: true }); }
            }}>
              Recibir
            </button>
          </li>
        ))}
      </ul>
      {pendientes.length === 0 && <p>No hay órdenes enviadas pendientes de recibir.</p>}
      <p style={{ color: msg.error ? 'crimson' : 'green' }}>{msg.texto}</p>
      <div id="form-recepcion">
        {ordenActiva && (
          <GoodsReceiptForm
            key={ordenActiva.idOrdenCompra}
            orden={ordenActiva}
            onConfirmarRecepcion={async (payload) => {
              try {
                await api.recibirMercancia(ordenActiva.idOrdenCompra, payload);
                setMsg({ texto: `Recepción de ${ordenActiva.folio} registrada: la existencia se actualizó.`, error: false });
                setOrdenActiva(null);
                await cargar();
              } catch (e) { setMsg({ texto: e.message, error: true }); }
            }}
          />
        )}
      </div>
    </section>
  );
}
