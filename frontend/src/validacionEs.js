function mensaje(c) {
  const v = c.validity;
  if (v.valueMissing) return c.type === 'checkbox' ? 'Marca esta casilla para continuar' : c.tagName === 'SELECT' ? 'Elige una opción' : 'Completa este campo';
  if (v.typeMismatch) return c.type === 'email' ? 'Escribe un correo válido' : 'El formato no es válido';
  if (v.rangeUnderflow) return `El valor debe ser mayor o igual a ${c.min}`;
  if (v.rangeOverflow) return `El valor debe ser menor o igual a ${c.max}`;
  if (v.stepMismatch) return 'Escribe un valor válido';
  if (v.tooShort) return `Escribe al menos ${c.minLength} caracteres`;
  if (v.patternMismatch) return c.title || 'El formato no es válido';
  return 'Revisa este campo';
}
document.addEventListener('invalid', e => e.target.setCustomValidity(mensaje(e.target)), true);
document.addEventListener('input', e => e.target.setCustomValidity?.(''), true);
