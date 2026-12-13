import { PurchaseOrderStatus } from './PurchaseOrderStatus.jsx';

export function PurchaseOrderDetails({ orden, onEnviar, onCancelar }) {
  if (!orden) return null;

  return (
    <div className="a3-oc-details">
      <h3>Orden {orden.folio} <PurchaseOrderStatus estado={orden.estado} /></h3>
      <p>Proveedor: <strong>{orden.proveedorNombre}</strong> ({orden.proveedorCorreo || 'Sin correo'})</p>
      <p>Almacén Destino: {orden.almacenDestinoNombre}</p>
      <table>
        <thead>
          <tr><th>Cód. Prov.</th><th>Producto</th><th>Solicitado</th><th>Recibido</th><th>Costo</th><th>Total</th></tr>
        </thead>
        <tbody>
          {orden.detalles.map((d) => (
            <tr key={d.idDetalleOc}>
              <td>{d.codigoProveedor || '—'}</td>
              <td>{d.producto?.descripcion || `#${d.idProducto}`}</td>
              <td>{d.cantidadSolicitada}</td>
              <td>{d.cantidadRecibida}</td>
              <td>${Number(d.costoUnitario).toFixed(2)}</td>
              <td>${Number(d.total).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Subtotal: ${Number(orden.subtotal).toFixed(2)} | IVA: ${Number(orden.impuestos).toFixed(2)} | <strong>Total: ${Number(orden.total).toFixed(2)}</strong></p>
      <div>
        <button type="button" onClick={() => window.print()}>Imprimir Orden</button>
        {['BORRADOR', 'PENDIENTE'].includes(orden.estado) && (
          <>
            <button type="button" onClick={() => onEnviar(orden.idOrdenCompra)}>Marcar como Enviada</button>
            <button type="button" onClick={() => onCancelar(orden.idOrdenCompra)}>Cancelar Orden</button>
          </>
        )}
      </div>
    </div>
  );
}
