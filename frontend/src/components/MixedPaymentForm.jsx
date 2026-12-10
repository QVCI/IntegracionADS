/** Varias formas de pago para un mismo cobro (RN12). Cada renglón: forma, monto y referencia. */
export function MixedPaymentForm({ formasPago, pagos, onCambiar }) {
  const actualizar = (i, campo, valor) => onCambiar(pagos.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)));
  const requiereRef = (id) => ['TARJETA', 'TRANSFERENCIA'].includes(formasPago.find((f) => f.idFormaPago === Number(id))?.tipo);
  return (
    <div className="mixto">
      {pagos.map((p, i) => (
        <div className="fila" key={i}>
          <select value={p.idFormaPago} onChange={(e) => actualizar(i, 'idFormaPago', Number(e.target.value))} aria-label="Forma de pago">
            {formasPago.map((f) => <option key={f.idFormaPago} value={f.idFormaPago}>{f.nombre}</option>)}
          </select>
          <input type="number" min="0" step="0.01" value={p.monto} onChange={(e) => actualizar(i, 'monto', e.target.value)} placeholder="Monto" aria-label="Monto" />
          <input value={p.referencia ?? ''} onChange={(e) => actualizar(i, 'referencia', e.target.value)}
            placeholder={requiereRef(p.idFormaPago) ? 'Referencia (obligatoria)' : 'Referencia'}
            className={requiereRef(p.idFormaPago) && !p.referencia ? 'requerido' : ''} aria-label="Referencia" />
          {pagos.length > 1 && <button type="button" className="enlace texto-error" onClick={() => onCambiar(pagos.filter((_, j) => j !== i))}>Quitar</button>}
        </div>
      ))}
      <button type="button" className="secundario" onClick={() => onCambiar([...pagos, { idFormaPago: formasPago[0]?.idFormaPago, monto: '' }])}>+ Agregar forma de pago</button>
    </div>
  );
}
