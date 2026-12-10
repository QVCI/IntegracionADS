import { Errores } from '../shared/errores.js';
import { PERMISOS, verificarPermiso } from '../shared/permisos.js';
import { conTransaccion } from '../shared/transaccion.js';
import { aCentavos, deCentavos, importeCentavos, redondear3 } from '../shared/dinero.js';
import { publicarSeguro } from '../integracion/puertos.js';
import { clienteRepository } from '../clientes/clienteRepository.js';
import { detalleVentaRepository } from '../ventas/repositorios/detalleVentaRepository.js';
import { ventaRepository } from '../ventas/repositorios/ventaRepository.js';
import { distribuirReembolso } from './domain/reembolso.js';
import { devolucionRepository } from './devolucionRepository.js';

/**
 * CU6 Cancelar venta o devolver (RN7, RN13).
 * - Requiere permiso cancelar_devolver y motivo; registra usuario, fecha/hora y turno.
 * - Reintegra existencias con el agente 3 dentro de la misma transacción.
 * - Revierte el crédito del cliente cuando aplica; el resto se reembolsa en efectivo y queda
 *   en el turno actual para que el corte (agente 4) lo descuente.
 * - Cancelar no procede si el turno de la venta ya fue cortado. La devolución sí, porque se
 *   registra en el turno actual.
 */
export class DevolucionService {
  constructor({ pool, puertos, creditoService, logger = console }) {
    this.pool = pool; this.puertos = puertos; this.creditoService = creditoService; this.logger = logger;
  }

  async #precondiciones(usuario, motivo) {
    verificarPermiso(this.puertos, usuario, PERMISOS.CANCELAR_DEVOLVER);
    const m = String(motivo ?? '').trim();
    if (!m) throw Errores.motivoRequerido();
    const turno = await this.puertos.turnos.obtenerTurnoAbierto({
      idUsuario: usuario.idUsuario, idCaja: usuario.idCaja, idSucursal: usuario.idSucursal,
    });
    if (!turno) throw Errores.turnoNoAbierto();
    return { motivo: m, turno };
  }

  async #ventaCobrada(tx, usuario, idVenta) {
    const v = await ventaRepository.obtener(tx, idVenta, { bloquear: true });
    if (!v || v.estado === 'PENDIENTE' || v.idSucursal !== usuario.idSucursal) throw Errores.ventaNoEncontrada();
    if (v.estado !== 'COMPLETADA') throw Errores.ventaNoCancelable('La venta ya está cancelada');
    return v;
  }

  /** Núcleo común: registra devolución + detalle, ajusta crédito e inventario. */
  async #aplicar(tx, { usuario, venta, turno, motivo, tipo, lineas }) {
    const montoC = lineas.reduce((s, l) => s + l.importeC, 0);
    const costoC = lineas.reduce((s, l) => s + importeCentavos(l.cantidad, l.renglon.costoUnitario), 0);

    let cliente = null;
    if (venta.montoCredito > 0 && venta.idCliente) {
      cliente = await clienteRepository.obtener(tx, venta.idCliente, { bloquear: true });
    }
    const { ajusteCredito, reembolsoEfectivo } = distribuirReembolso({
      monto: deCentavos(montoC), montoCreditoVenta: venta.montoCredito,
      creditoYaRevertido: await devolucionRepository.creditoRevertido(tx, venta.idVenta),
      saldoCliente: cliente?.saldoActual ?? 0,
    });

    const idDevolucion = await devolucionRepository.insertar(tx, {
      idVenta: venta.idVenta, tipo, idSucursal: venta.idSucursal, idTurno: turno.idTurno, idUsuario: usuario.idUsuario,
      motivo, monto: deCentavos(montoC), costoDevuelto: deCentavos(costoC),
      montoReembolsoEfectivo: reembolsoEfectivo, montoAjusteCredito: ajusteCredito,
    });
    for (const l of lineas) {
      const ok = await detalleVentaRepository.sumarDevuelta(tx, l.renglon.idDetalleVenta, l.cantidad);
      if (ok !== 1) throw Errores.devolucionInvalida('La cantidad a devolver excede lo vendido', { idDetalleVenta: l.renglon.idDetalleVenta });
      await devolucionRepository.insertarDetalle(tx, idDevolucion, {
        idDetalleVenta: l.renglon.idDetalleVenta, idProducto: l.renglon.idProducto, cantidad: l.cantidad,
        precioUnitario: l.renglon.precioUnitario, costoUnitario: l.renglon.costoUnitario, importe: deCentavos(l.importeC),
      });
    }
    if (cliente && ajusteCredito > 0) {
      await this.creditoService.revertirCredito(tx, {
        cliente, monto: ajusteCredito, tipo: tipo === 'CANCELACION' ? 'CANCELACION_VENTA' : 'DEVOLUCION',
        idVenta: venta.idVenta, idDevolucion, idUsuario: usuario.idUsuario, idTurno: turno.idTurno,
      });
    }
    const lineasInv = lineas.filter((l) => l.renglon.usaInventario && l.renglon.idProducto)
      .map((l) => ({ idDetalleVenta: l.renglon.idDetalleVenta, idProducto: l.renglon.idProducto, cantidad: l.cantidad }));
    if (lineasInv.length) {
      await this.puertos.inventario.registrarEntradaDevolucion({
        tx, idSucursal: venta.idSucursal, idUsuario: usuario.idUsuario, idVenta: venta.idVenta, idDevolucion, tipo, lineas: lineasInv,
      });
    }
    return { idDevolucion, monto: deCentavos(montoC), montoReembolsoEfectivo: reembolsoEfectivo, montoAjusteCredito: ajusteCredito };
  }

  /** Importe proporcional de una cantidad devuelta; el último remanente cuadra al centavo con el importe original. */
  static importeDevuelto(renglon, cantidad) {
    const restante = redondear3(renglon.cantidad - renglon.cantidadDevuelta);
    if (cantidad === restante) {
      const yaDevueltoC = importeCentavos(renglon.cantidadDevuelta, renglon.precioUnitario);
      return Math.max(0, aCentavos(renglon.importe) - yaDevueltoC);
    }
    return importeCentavos(cantidad, renglon.precioUnitario);
  }

  async cancelarVenta(usuario, idVenta, { motivo }) {
    const pre = await this.#precondiciones(usuario, motivo);
    const r = await conTransaccion(this.pool, async (tx) => {
      const venta = await this.#ventaCobrada(tx, usuario, idVenta);
      const turnoVenta = await this.puertos.turnos.obtenerTurno(venta.idTurno);
      if (!turnoVenta || turnoVenta.estado !== 'ABIERTO') throw Errores.turnoCortado(undefined, { idTurno: venta.idTurno });
      const renglones = await detalleVentaRepository.listarPorVenta(tx, idVenta, { bloquear: true });
      const lineas = renglones
        .map((renglon) => ({ renglon, cantidad: redondear3(renglon.cantidad - renglon.cantidadDevuelta) }))
        .filter((l) => l.cantidad > 0)
        .map((l) => ({ ...l, importeC: DevolucionService.importeDevuelto(l.renglon, l.cantidad) }));
      const res = await this.#aplicar(tx, { usuario, venta, turno: pre.turno, motivo: pre.motivo, tipo: 'CANCELACION', lineas });
      if (await ventaRepository.marcarCancelada(tx, idVenta, { motivo: pre.motivo, idUsuario: usuario.idUsuario }) !== 1) {
        throw Errores.conflicto();
      }
      return res;
    });
    await publicarSeguro(this.puertos, 'venta.cancelada', { idVenta, ...r, idTurno: pre.turno.idTurno }, this.logger);
    return r;
  }

  async registrarDevolucion(usuario, idVenta, { motivo, articulos }) {
    const pre = await this.#precondiciones(usuario, motivo);
    if (!Array.isArray(articulos) || articulos.length === 0) throw Errores.devolucionInvalida('Indique los artículos a devolver');
    const r = await conTransaccion(this.pool, async (tx) => {
      const venta = await this.#ventaCobrada(tx, usuario, idVenta);
      const renglones = await detalleVentaRepository.listarPorVenta(tx, idVenta, { bloquear: true });
      const vistos = new Set();
      const lineas = articulos.map((a) => {
        const renglon = renglones.find((x) => x.idDetalleVenta === Number(a.idDetalleVenta));
        if (!renglon || vistos.has(renglon.idDetalleVenta)) throw Errores.devolucionInvalida('Artículo inválido o repetido', { idDetalleVenta: a.idDetalleVenta });
        vistos.add(renglon.idDetalleVenta);
        const cantidad = redondear3(a.cantidad);
        const restante = redondear3(renglon.cantidad - renglon.cantidadDevuelta);
        if (!(cantidad > 0) || cantidad > restante) {
          throw Errores.devolucionInvalida(`Puede devolver como máximo ${restante} de ${renglon.descripcion}`, { idDetalleVenta: renglon.idDetalleVenta, maximo: restante });
        }
        return { renglon, cantidad, importeC: DevolucionService.importeDevuelto(renglon, cantidad) };
      });
      return this.#aplicar(tx, { usuario, venta, turno: pre.turno, motivo: pre.motivo, tipo: 'DEVOLUCION', lineas });
    });
    await publicarSeguro(this.puertos, 'devolucion.registrada', { idVenta, ...r, idTurno: pre.turno.idTurno }, this.logger);
    return r;
  }

  async listarPorVenta(usuario, idVenta) {
    return devolucionRepository.listarPorVenta(this.pool, idVenta);
  }
}
