import { Errores } from '../shared/errores.js';
import { PERMISOS, verificarPermiso } from '../shared/permisos.js';
import { creditoDisponible } from '../creditos/domain/credito.js';
import { clienteRepository } from './clienteRepository.js';

/** CU7 Registrar cliente. Los datos de crédito se cambian solo con CreditoService.autorizarCredito. */
export class ClienteService {
  constructor({ pool, puertos }) { this.pool = pool; this.puertos = puertos; }

  static conCredito(c) { return c && { ...c, creditoDisponible: creditoDisponible(c) }; }

  async registrar(usuario, datos) {
    verificarPermiso(this.puertos, usuario, PERMISOS.CLIENTES);
    const id = await clienteRepository.insertar(this.pool, datos, usuario.idUsuario);
    return this.obtener(usuario, id);
  }

  async actualizar(usuario, idCliente, datos) {
    verificarPermiso(this.puertos, usuario, PERMISOS.CLIENTES);
    await this.obtener(usuario, idCliente);
    await clienteRepository.actualizar(this.pool, idCliente, datos);
    return this.obtener(usuario, idCliente);
  }

  async obtener(usuario, idCliente) {
    const c = await clienteRepository.obtener(this.pool, idCliente);
    if (!c) throw Errores.clienteNoEncontrado();
    return ClienteService.conCredito(c);
  }

  async listar(usuario, filtros) {
    return (await clienteRepository.listar(this.pool, filtros)).map(ClienteService.conCredito);
  }

  /** Baja lógica; se conserva el historial de ventas. No procede con saldo pendiente. */
  async darDeBaja(usuario, idCliente) {
    verificarPermiso(this.puertos, usuario, PERMISOS.CLIENTES);
    const c = await this.obtener(usuario, idCliente);
    if (c.saldoActual > 0) throw Errores.clienteConSaldo(undefined, { saldoActual: c.saldoActual });
    await clienteRepository.desactivar(this.pool, idCliente);
    return { ...c, activo: false };
  }
}
