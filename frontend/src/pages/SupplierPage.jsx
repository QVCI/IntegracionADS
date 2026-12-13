import { useEffect, useState } from 'react';
import { SupplierForm } from '../components/SupplierForm.jsx';

export function SupplierPage({ api, onCambio }) {
  const [proveedores, setProveedores] = useState([]);
  const [q, setQ] = useState('');
  const [editando, setEditando] = useState(null);
  const [msg, setMsg] = useState('');
  const [formKey, setFormKey] = useState(0);

  const cargar = () => api.listarProveedores({ q }).then((r) => setProveedores(r.proveedores));

  useEffect(() => { cargar(); }, [q]);

  return (
    <section>
      <h2>Nuevo proveedor</h2>
      {editando && <p>Editando: <strong>{editando.razonSocial}</strong> <button type="button" onClick={() => { setEditando(null); setMsg(''); }}>Cancelar edición</button></p>}
      <SupplierForm key={editando?.idProveedor ?? `nuevo-${formKey}`} inicial={editando ?? {}} onSubmit={async (datos) => {
        try {
          if (editando) await api.actualizarProveedor(editando.idProveedor, datos); else await api.crearProveedor(datos);
          setEditando(null); setFormKey((k) => k + 1); setMsg('Proveedor guardado'); await cargar(); onCambio?.();
        } catch (e) { setMsg(e.message); }
      }} />
      <p>{msg}</p>

      <h2>Buscar proveedores</h2>
      <input type="search" placeholder="Buscar por nombre, RFC o contacto..." value={q} onChange={(e) => setQ(e.target.value)} />
      <table>
        <thead>
          <tr><th>Razón Social</th><th>RFC</th><th>Contacto</th><th>Teléfono</th><th>Crédito (días)</th><th></th></tr>
        </thead>
        <tbody>
          {proveedores.map((p) => (
            <tr key={p.idProveedor}>
              <td>{p.razonSocial}</td>
              <td>{p.rfc || '—'}</td>
              <td>{p.contactoNombre || '—'}</td>
              <td>{p.telefono || '—'}</td>
              <td>{p.diasCredito}</td>
              <td>
                <button type="button" onClick={() => setEditando(p)}>Editar</button>{' '}
                <button type="button" onClick={async () => {
                  if (!window.confirm(`¿Dar de baja a ${p.razonSocial}?`)) return;
                  try { await api.darDeBajaProveedor(p.idProveedor); setMsg(''); await cargar(); onCambio?.(); } catch (e) { setMsg(e.message); }
                }}>Dar de baja</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
