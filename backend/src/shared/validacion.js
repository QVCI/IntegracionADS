import { Errores } from './errores.js';

/** Valida con un esquema zod y lanza VALIDACION con los campos que fallaron (RN24). */
export function validar(esquema, datos) {
  const r = esquema.safeParse(datos ?? {});
  if (!r.success) {
    const campos = r.error.issues.map((i) => ({ campo: i.path.join('.') || '(raíz)', mensaje: i.message }));
    throw Errores.validacion('Hay campos obligatorios vacíos o con formato inválido', { campos });
  }
  return r.data;
}

export const idParam = (v, nombre = 'id') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw Errores.validacion(`Parámetro ${nombre} inválido`, { campos: [{ campo: nombre, mensaje: 'Debe ser entero positivo' }] });
  return n;
};
