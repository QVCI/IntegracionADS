import { useEffect, useState } from 'react';
import { SupplierForm } from '../components/SupplierForm.jsx';

export function SupplierPage({ api }) {
  const [proveedores, setProveedores] = useState([]);
  const [q, setQ] = useState('');

  const cargar = () => api.listarProveedores({ q }).then((r) => setProveedores(r.proveedores));

  useEffect(() => { cargar(); }, [q]);

  return (
    <section>
      <h2>Gestión de Proveedores (CU9)</h2>
      <input type="search" placeholder="Buscar proveedor..." value={q} onChange={(e) => setQ(e.target.value)} />
      <SupplierForm onSubmit={async (datos) => { await api.crearProveedor(datos); await cargar(); }} />
      <table>
        <thead>
          <tr><th>Razón Social</th><th>RFC</th><th>Contacto</th><th>Teléfono</th><th>Crédito (días)</th></tr>
        </thead>
        <tbody>
          {proveedores.map((p) => (
            <tr key={p.idProveedor}>
              <td>{p.razonSocial}</td>
              <td>{p.rfc || '—'}</td>
              <td>{p.contactoNombre || '—'}</td>
              <td>{p.telefono || '—'}</td>
              <td>{p.diasCredito}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
