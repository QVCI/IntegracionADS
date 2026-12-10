/** Modo de cobro: una forma de pago, pago mixto o crédito. Solo muestra formas habilitadas (RN11). */
export function PaymentMethodSelector({ formasPago, modo, idForma, onCambiar, permiteCredito }) {
  const simples = formasPago.filter((f) => f.tipo !== 'CREDITO');
  return (
    <div className="metodos" role="radiogroup" aria-label="Forma de pago">
      {simples.map((f) => (
        <button key={f.idFormaPago} type="button" role="radio" aria-checked={modo === 'simple' && idForma === f.idFormaPago}
          className={modo === 'simple' && idForma === f.idFormaPago ? 'activo' : ''} onClick={() => onCambiar('simple', f.idFormaPago)}>
          {f.nombre}
        </button>
      ))}
      <button type="button" role="radio" aria-checked={modo === 'mixto'} className={modo === 'mixto' ? 'activo' : ''} onClick={() => onCambiar('mixto')}>Mixto</button>
      {permiteCredito && (
        <button type="button" role="radio" aria-checked={modo === 'credito'} className={modo === 'credito' ? 'activo' : ''} onClick={() => onCambiar('credito')}>Crédito</button>
      )}
    </div>
  );
}
