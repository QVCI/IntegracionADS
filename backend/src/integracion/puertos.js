/**
 * Puertos de integración con los agentes 1, 3 y 4.
 * Firmas completas y semántica: docs/CONTRATOS_INTEGRACION.md.
 * Este módulo NO implementa autenticación, catálogo, inventario ni turnos: los recibe inyectados.
 */

export const DEFINICION_PUERTOS = Object.freeze({
  // Agente 1
  auth: ['autenticar'],
  permisos: ['tienePermiso'],
  catalogo: ['obtenerProducto', 'obtenerProductoPorCodigo', 'buscarProductos'],
  configuracion: ['obtenerConfiguracion', 'listarFormasPago'],
  // Agente 3
  inventario: ['consultarExistencia', 'validarDisponibilidad', 'registrarSalidaVenta', 'registrarEntradaDevolucion'],
  // Agente 4
  turnos: ['obtenerTurnoAbierto', 'obtenerTurno'],
});

const eventosNoOp = { publicar: async () => {} };

/** Verifica que cada puerto tenga sus funciones; lanza un error de arranque claro si falta alguna. */
export function validarPuertos(puertos) {
  const faltantes = [];
  for (const [puerto, funciones] of Object.entries(DEFINICION_PUERTOS)) {
    for (const f of funciones) {
      if (typeof puertos?.[puerto]?.[f] !== 'function') faltantes.push(`${puerto}.${f}`);
    }
  }
  if (faltantes.length) {
    throw new Error(`Agente 2: faltan implementaciones de puertos de integración: ${faltantes.join(', ')}`);
  }
  return { ...puertos, eventos: puertos.eventos ?? eventosNoOp };
}

const TIPOS = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'CREDITO'];

/** Deriva el tipo de forma de pago si el agente 1 no lo proporciona (nombres de abarrotec_v5.sql). */
export function normalizarFormaPago(fp) {
  const nombre = String(fp.nombre ?? '').trim();
  const base = nombre.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tipo = fp.tipo && [...TIPOS, 'OTRO'].includes(fp.tipo) ? fp.tipo : (TIPOS.find((t) => base.startsWith(t)) ?? 'OTRO');
  return {
    idFormaPago: Number(fp.idFormaPago),
    nombre,
    habilitada: Boolean(fp.habilitada),
    comisionPct: Number(fp.comisionPct ?? 0),
    tipo,
    esMixto: base === 'MIXTO',
  };
}

/** Publica un evento sin que un fallo del suscriptor afecte la operación ya confirmada. */
export async function publicarSeguro(puertos, nombre, payload, logger = console) {
  try { await puertos.eventos.publicar(nombre, payload); } catch (err) { logger.warn?.(`[agente2] evento ${nombre} no publicado`, err?.message); }
}
