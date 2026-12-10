/** Mensaje de error/éxito con color distintivo (RNF2). */
export function Mensaje({ error, exito, onCerrar }) {
  if (!error && !exito) return null;
  return (
    <div className={`mensaje ${error ? 'mensaje-error' : 'mensaje-exito'}`} role={error ? 'alert' : 'status'}>
      <span>{error ? error.message : exito}</span>
      {onCerrar && <button type="button" className="enlace" onClick={onCerrar} aria-label="Cerrar">×</button>}
    </div>
  );
}
