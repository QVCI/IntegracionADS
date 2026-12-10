import { Errores } from '../shared/errores.js';
import { PERMISOS, verificarPermiso } from '../shared/permisos.js';
import { conTransaccion } from '../shared/transaccion.js';
import { aCentavos, deCentavos } from '../shared/dinero.js';
import { clienteRepository } from '../clientes/clienteRepository.js';
import { ClienteService } from '../clientes/clienteService.js';
import { creditoDisponible, verificarLimiteCredito } from './domain/credito.js';
import { movimientoCreditoRepository } from './movimientoCreditoRepository.js';

/** Autorización de crédito, límites, estado de cuenta, saldos y cargos/reversos del libro de crédito. */
export class CreditoService {
  constructor({ pool, puertos }) { this.pool = pool; this.puertos = puertos; }

  async autorizarCredito(usuario, idCliente, { autorizado, limiteCredito, motivo }) {
    verificarPermiso(this.puertos, usuario, PERMISOS.AUTORIZAR_CREDITO);
    const config = await this.puertos.configuracion.obtenerConfiguracion();
    if (autorizado && !config.ofrecerCredito) throw Errores.creditoDeshabilitado();
    await conTransaccion(this.pool, async (tx) => {
      const c = await clienteRepository.obtener(tx, idCliente, { bloquear: true });
      if (!c) throw Errores.clienteNoEncontrado();
      if (!c.activo) throw Errores.clienteInactivo();
      const limite = autorizado ? limiteCredito : c.limiteCredito;
      await clienteRepository.actualizarCredito(tx, idCliente, { tieneCreditoAutorizado: autorizado, limiteCredito: limite });
      await clienteRepository.insertarHistorialCredito(tx, {
        idCliente, idUsuario: usuario.idUsuario, autorizadoAnterior: c.tieneCreditoAutorizado, autorizadoNuevo: autorizado,
        limiteAnterior: c.limiteCredito, limiteNuevo: limite, motivo,
      });
    });
    const c = await clienteRepository.obtener(this.pool, idCliente);
    return { ...ClienteService.conCredito(c), advertencia: c.saldoActual > c.limiteCredito ? 'El saldo actual supera el nuevo límite; no podrá comprar a crédito hasta abonar' : undefined };
  }

  /** Previsualización para el modal de cobro: ¿alcanza el crédito para este monto? */
  async consultarDisponibilidad(usuario, idCliente, monto) {
    const config = await this.puertos.configuracion.obtenerConfiguracion();
    const c = await clienteRepository.obtener(this.pool, idCliente);
    if (!c) throw Errores.clienteNoEncontrado();
    try {
      const r = verificarLimiteCredito(c, monto, { ofrecerCredito: config.ofrecerCredito });
      return { autorizado: true, ...r, disponible: creditoDisponible(c) };
    } catch (err) {
      if (!err.codigo) throw err;
      return { autorizado: false, codigo: err.codigo, mensaje: err.message, disponible: creditoDisponible(c) };
    }
  }

  async estadoCuenta(usuario, idCliente, { desde, hasta } = {}) {
    const c = await clienteRepository.obtener(this.pool, idCliente);
    if (!c) throw Errores.clienteNoEncontrado();
    const movimientos = await movimientoCreditoRepository.listarPorCliente(this.pool, idCliente, { desde, hasta });
    const totales = movimientos.reduce((t, m) => ({ cargos: t.cargos + aCentavos(m.cargo), abonos: t.abonos + aCentavos(m.abono) }), { cargos: 0, abonos: 0 });
    return {
      cliente: ClienteService.conCredito(c),
      movimientos,
      totales: { cargos: deCentavos(totales.cargos), abonos: deCentavos(totales.abonos) },
      historialCredito: await clienteRepository.listarHistorialCredito(this.pool, idCliente),
    };
  }

  /** Reporte de saldos (vw_reporte_saldos de v5, ampliado a clientes con saldo aunque se revocara el crédito). */
  async reporteSaldos() {
    const [rows] = await this.pool.query(
      `SELECT * FROM cliente WHERE activo = TRUE AND (tiene_credito_autorizado = TRUE OR saldo_actual > 0)
       ORDER BY saldo_actual DESC, nombres`,
    );
    const clientes = rows.map((r) => ClienteService.conCredito(
      { idCliente: r.id_cliente, nombreCompleto: [r.nombres, r.apellidos].filter(Boolean).join(' '), telefono: r.telefono,
        tieneCreditoAutorizado: Boolean(r.tiene_credito_autorizado), limiteCredito: Number(r.limite_credito),
        saldoActual: Number(r.saldo_actual), fechaUltimoPago: r.fecha_ultimo_pago, activo: true },
    ));
    return { clientes, saldoTotal: deCentavos(clientes.reduce((s, c) => s + aCentavos(c.saldoActual), 0)) };
  }

  // ---- Operaciones internas del libro de crédito (siempre dentro de una transacción) ----

  async cargarVentaACredito(tx, { cliente, monto, idVenta, idUsuario, idTurno }) {
    const saldoNuevo = deCentavos(aCentavos(cliente.saldoActual) + aCentavos(monto));
    await clienteRepository.actualizarSaldo(tx, cliente.idCliente, saldoNuevo);
    await movimientoCreditoRepository.insertar(tx, {
      idCliente: cliente.idCliente, tipo: 'CARGO_VENTA', cargo: monto, saldoAnterior: cliente.saldoActual, saldoNuevo,
      idVenta, idUsuario, idTurno,
    });
    return saldoNuevo;
  }

  async revertirCredito(tx, { cliente, monto, tipo, idVenta, idDevolucion, idUsuario, idTurno }) {
    if (!(monto > 0)) return cliente.saldoActual;
    const saldoNuevo = deCentavos(aCentavos(cliente.saldoActual) - aCentavos(monto));
    await clienteRepository.actualizarSaldo(tx, cliente.idCliente, saldoNuevo);
    await movimientoCreditoRepository.insertar(tx, {
      idCliente: cliente.idCliente, tipo, abono: monto, saldoAnterior: cliente.saldoActual, saldoNuevo,
      idVenta, idDevolucion, idUsuario, idTurno,
    });
    return saldoNuevo;
  }
}
