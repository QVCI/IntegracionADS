import { useEffect, useState } from 'react';
import { PurchaseOrderForm } from '../components/PurchaseOrderForm.jsx';
import { PurchaseOrderDetails } from '../components/PurchaseOrderDetails.jsx';
import { PurchaseOrderStatus } from '../components/PurchaseOrderStatus.jsx';

export function PurchaseOrderPage({ api }) {
  const [ordenes, setOrdenes] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [msg, setMsg] = useState('');
  const mostrar = (orden) => { setDetalle(orden); setTimeout(() => document.getElementById('detalle-orden')?.scrollIntoView?.({ behavior: 'smooth' }), 50); };
  const intentar = async (accion) => { try { setMsg(''); await accion(); } catch (e) { setMsg(e.message); } };

  const cargar = () => api.listarOrdenes({}).then((r) => setOrdenes(r.ordenes));

  useEffect(() => { cargar(); }, []);

  return (
    <section>
      <h2>Órdenes de Compra (CU10)</h2>
      <PurchaseOrderForm api={api} onCreated={async (oc) => { mostrar(oc); await cargar(); }} />
      <table>
        <thead>
          <tr><th>Folio</th><th>Proveedor</th><th>Total</th><th>Estado</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          {ordenes.map((o) => (
            <tr key={o.idOrdenCompra}>
              <td>{o.folio}</td>
              <td>{o.proveedorNombre}</td>
              <td>${Number(o.total).toFixed(2)}</td>
              <td><PurchaseOrderStatus estado={o.estado} /></td>
              <td><button type="button" onClick={() => intentar(async () => mostrar((await api.obtenerOrden(o.idOrdenCompra)).orden))}>Ver</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ color: 'crimson' }}>{msg}</p>
      <div id="detalle-orden">
        <PurchaseOrderDetails
          orden={detalle}
          onEnviar={(id) => intentar(async () => { const r = await api.enviarOrden(id); setDetalle(r.orden); await cargar(); })}
          onCancelar={(id) => intentar(async () => {
            const motivo = prompt('Motivo de cancelación:');
            if (motivo) { const r = await api.cancelarOrden(id, motivo); setDetalle(r.orden); await cargar(); }
          })}
        />
      </div>
    </section>
  );
}
