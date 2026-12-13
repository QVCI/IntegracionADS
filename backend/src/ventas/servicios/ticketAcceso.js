import { Errores } from '../../shared/errores.js';
import { esAdministrador } from '../../shared/permisos.js';
import { ventaRepository } from '../repositorios/ventaRepository.js';

export async function obtenerTicketPropio(db, usuario, idVenta, { bloquear = false } = {}) {
  const t = await ventaRepository.obtener(db, idVenta, { bloquear });
  if (!t || t.estado !== 'PENDIENTE' || t.idSucursal !== usuario.idSucursal) throw Errores.ticketNoEncontrado();
  if (t.idUsuario !== usuario.idUsuario && !esAdministrador(usuario)) throw Errores.ticketNoEncontrado();
  return t;
}
