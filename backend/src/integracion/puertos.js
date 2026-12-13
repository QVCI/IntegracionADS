export const DEFINICION_PUERTOS = Object.freeze({
  auth: ['autenticar'],
  permisos: ['tienePermiso'],
  catalogo: ['obtenerProducto', 'obtenerProductoPorCodigo', 'buscarProductos'],
  configuracion: ['obtenerConfiguracion', 'listarFormasPago'],
  inventario: ['consultarExistencia', 'validarDisponibilidad', 'registrarSalidaVenta', 'registrarEntradaDevolucion'],
  turnos: ['obtenerTurnoAbierto', 'obtenerTurno'],
});

const eventosNoOp = { publicar: async () => {} };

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

export async function publicarSeguro(puertos, nombre, payload, logger = console) {
  try { await puertos.eventos.publicar(nombre, payload); } catch (err) { logger.warn?.(`[agente2] evento ${nombre} no publicado`, err?.message); }
}
