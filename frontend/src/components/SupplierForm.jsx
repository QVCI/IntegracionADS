import { useState } from 'react';

export function SupplierForm({ inicial = {}, onSubmit }) {
  const [form, setForm] = useState({
    rfc: inicial.rfc || '',
    razonSocial: inicial.razonSocial || '',
    nombreComercial: inicial.nombreComercial || '',
    contactoNombre: inicial.contactoNombre || '',
    telefono: inicial.telefono || '',
    correo: inicial.correo || '',
    direccion: inicial.direccion || '',
    diasCredito: inicial.diasCredito ?? 0,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit}>
      <input required placeholder="Razón Social *" value={form.razonSocial} onChange={(e) => setForm({ ...form, razonSocial: e.target.value })} />
      <input placeholder="RFC" maxLength={13} value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} />
      <input placeholder="Nombre Comercial" value={form.nombreComercial} onChange={(e) => setForm({ ...form, nombreComercial: e.target.value })} />
      <input placeholder="Contacto" value={form.contactoNombre} onChange={(e) => setForm({ ...form, contactoNombre: e.target.value })} />
      <input placeholder="Teléfono" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
      <input type="email" placeholder="Correo electrónico" value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} />
      <input placeholder="Dirección" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
      <input type="number" min="0" placeholder="Días de crédito (plazo que te da para pagarle)" title="Informativo: cuántos días te da el proveedor para pagar" value={form.diasCredito} onChange={(e) => setForm({ ...form, diasCredito: Number(e.target.value) })} />
      <button type="submit">Guardar Proveedor</button>
    </form>
  );
}
