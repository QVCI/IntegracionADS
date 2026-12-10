import { Errores } from './errores.js';

/** Claves de permiso individuales (diccionario de datos, permiso_usuario.permiso; RN2). */
export const PERMISOS = Object.freeze({
  COBRAR: 'cobrar',
  COBRAR_CREDITO: 'cobrar_credito',
  MAYOREO: 'mayoreo',
  PRODUCTO_COMUN: 'producto_comun',
  ELIMINAR_ARTICULOS: 'eliminar_articulos',
  CANCELAR_DEVOLVER: 'cancelar_devolver',
  HISTORIAL_VENTAS: 'historial_ventas',
  CLIENTES: 'clientes',
  // Decisión de diseño (CONTRATOS §6): autorizar crédito queda reservado al Administrador.
  AUTORIZAR_CREDITO: null,
});

export const esAdministrador = (usuario) => usuario?.rol === 'ADMINISTRADOR';

/** Verifica un permiso usando el puerto del agente 1. clave null = solo Administrador. */
export function verificarPermiso(puertos, usuario, clave) {
  if (!usuario) throw Errores.noAutenticado();
  if (esAdministrador(usuario)) return;
  if (clave && puertos.permisos.tienePermiso(usuario, clave)) return;
  throw Errores.permisoInsuficiente(undefined, { permiso: clave ?? 'ADMINISTRADOR' });
}

/** Middleware de controlador (RNF5). */
export const requierePermiso = (puertos, clave) => (req, res, next) => {
  verificarPermiso(puertos, req.usuario, clave);
  next();
};
