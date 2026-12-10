import { useEffect, useState } from 'react';
import { PurchaseOrderForm } from '../components/PurchaseOrderForm.jsx';
import { PurchaseOrderDetails } from '../components/PurchaseOrderDetails.jsx';
import { PurchaseOrderStatus } from '../components/PurchaseOrderStatus.jsx';

export function PurchaseOrderPage({ api }) {
  const [ordenes, setOrdenes] = useState([]);
  const [detalle, setDetalle] = useState(null);

  const cargar = () => api.listarOrdenes({}).then((r) => setOrdenes(r.ordenes));

  useEffect(() => { cargar(); }, []);

  return (
    <section>
      <h2>Órdenes de Compra (CU10)</h2>
      <PurchaseOrderForm api={api} onCreated={async (oc) => { setDetalle(oc); await cargar(); }} />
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
              <td><button onClick={() => api.obtenerOrden(o.idOrdenCompra).then((r) => setDetalle(r.orden))}>Ver</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <PurchaseOrderDetails
        orden={detalle}
        onEnviar={async (id) => { const r = await api.enviarOrden(id); setDetalle(r.orden); await cargar(); }}
        onCancelar={async (id) => {
          const motivo = prompt('Motivo de cancelación:');
          if (motivo) { const r = await api.cancelarOrden(id, motivo); setDetalle(r.orden); await cargar(); }
        }}
      />
    </section>
  );
}
