export function PurchaseOrderStatus({ estado }) {
  const colores = {
    BORRADOR: '#6b7280',
    PENDIENTE: '#d97706',
    ENVIADA: '#2563eb',
    RECIBIDA: '#16a34a',
    CANCELADA: '#dc2626',
  };
  return (
    <span style={{ padding: '2px 8px', borderRadius: '4px', color: '#fff', background: colores[estado] || '#374151' }}>
      {estado}
    </span>
  );
}
