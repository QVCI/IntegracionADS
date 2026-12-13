import { Errores } from './errores.js';

export const PERMISOS = Object.freeze({
  COBRAR: 'cobrar',
  COBRAR_CREDITO: 'cobrar_credito',
  MAYOREO: 'mayoreo',
  PRODUCTO_COMUN: 'producto_comun',
  ELIMINAR_ARTICULOS: 'eliminar_articulos',
  CANCELAR_DEVOLVER: 'cancelar_devolver',
  HISTORIAL_VENTAS: 'historial_ventas',
  CLIENTES: 'clientes',
  AUTORIZAR_CREDITO: null,
});

export const esAdministrador = (usuario) => usuario?.rol === 'ADMINISTRADOR';

export function verificarPermiso(puertos, usuario, clave) {
  if (!usuario) throw Errores.noAutenticado();
  if (esAdministrador(usuario)) return;
  if (clave && puertos.permisos.tienePermiso(usuario, clave)) return;
  throw Errores.permisoInsuficiente(undefined, { permiso: clave ?? 'ADMINISTRADOR' });
}

export const requierePermiso = (puertos, clave) => (req, res, next) => {
  verificarPermiso(puertos, req.usuario, clave);
  next();
};
