import { Errores } from '../../shared/errores.js';
import { PERMISOS, esAdministrador, verificarPermiso } from '../../shared/permisos.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { publicarSeguro } from '../../integracion/puertos.js';
import { calcularTotales } from '../domain/calculos.js';
import { clienteRepository } from '../../clientes/clienteRepository.js';
import { detalleVentaRepository } from '../repositorios/detalleVentaRepository.js';
import { folioRepository } from '../repositorios/folioRepository.js';
import { pagoVentaRepository } from '../repositorios/pagoVentaRepository.js';
import { ventaRepository } from '../repositorios/ventaRepository.js';
import { devolucionRepository } from '../../devoluciones/devolucionRepository.js';
import { obtenerTicketPropio } from './ticketAcceso.js';

/**
 * VentaService: tickets (CU4), cobro (CU5) y consulta de ventas.
 * Ticket = venta en estado PENDIENTE; al cobrar pasa a COMPLETADA con folio (README §15 regla 4).
 */
export class VentaService {
  constructor({ pool, puertos, detalleVentaService, pagoVentaService, logger = console }) {
    this.pool = pool; this.puertos = puertos; this.detalles = detalleVentaService; this.pagos = pagoVentaService;
    this.logger = logger;
  }

  async #conDetalle(db, venta) {
    if (!venta) return null;
    const [articulos, pagos] = await Promise.all([
      detalleVentaRepository.listarPorVenta(db, venta.idVenta),
      venta.estado === 'PENDIENTE' ? [] : pagoVentaRepository.listarPorVenta(db, venta.idVenta),
    ]);
    return { ...venta, articulos, pagos };
  }

  // ---------- Tickets (CU4) ----------

  /** RN6: siempre existe al menos un ticket abierto; si no hay, se crea uno. */
  async listarTickets(usuario) {
    let tickets = await ventaRepository.listarTickets(this.pool, usuario);
    if (tickets.length === 0) {
      await ventaRepository.crearTicket(this.pool, { ...usuario });
      tickets = await ventaRepository.listarTickets(this.pool, usuario);
    }
    return Promise.all(tickets.map((t) => this.#conDetalle(this.pool, t)));
  }

  async crearTicket(usuario, { nombreTicket } = {}) {
    const id = await ventaRepository.crearTicket(this.pool, { ...usuario, nombreTicket: nombreTicket ?? null });
    return this.obtenerTicket(usuario, id);
  }

  async obtenerTicket(usuario, idVenta) {
    const t = await obtenerTicketPropio(this.pool, usuario, idVenta);
    return this.#conDetalle(this.pool, t);
  }

  /** Nombre (ticket pendiente), cliente, tipo de precio (mayoreo requiere permiso) y notas. */
  async actualizarTicket(usuario, idVenta, cambios) {
    if (cambios.tipoPrecio === 'MAYOREO') verificarPermiso(this.puertos, usuario, PERMISOS.MAYOREO);
    if (cambios.idCliente) {
      const cliente = await clienteRepository.obtener(this.pool, cambios.idCliente);
      if (!cliente) throw Errores.clienteNoEncontrado();
      if (!cliente.activo) throw Errores.clienteInactivo();
    }
    await conTransaccion(this.pool, async (tx) => {
      const t = await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      await ventaRepository.actualizarCabecera(tx, idVenta, cambios);
      if (cambios.tipoPrecio && cambios.tipoPrecio !== t.tipoPrecio) {
        await this.detalles.refrescarPrecios(tx, { ...t, tipoPrecio: cambios.tipoPrecio });
      }
    });
    return this.obtenerTicket(usuario, idVenta);
  }

  /** Descarta un ticket no cobrado. Si tiene artículos se requiere permiso para eliminarlos. */
  async descartarTicket(usuario, idVenta) {
    const t = await this.obtenerTicket(usuario, idVenta);
    if (t.articulos.length > 0) verificarPermiso(this.puertos, usuario, PERMISOS.ELIMINAR_ARTICULOS);
    await ventaRepository.eliminarTicket(this.pool, idVenta);
    return this.listarTickets(usuario);
  }

  // ---------- Consulta de productos para el punto de venta ----------

  async #conExistencia(usuario, p) {
    const inv = p.usaInventario
      ? await this.puertos.inventario.consultarExistencia({ idProducto: p.idProducto, idSucursal: usuario.idSucursal })
      : { existencia: null, usaInventario: false };
    return {
      idProducto: p.idProducto, codigoBarras: p.codigoBarras, descripcion: p.descripcion, tipoVenta: p.tipoVenta,
      precioVenta: Number(p.precioVenta), precioMayoreo: Number(p.precioMayoreo ?? 0),
      usaInventario: Boolean(p.usaInventario), existencia: inv.existencia,
    };
  }

  async buscarProductos(usuario, texto) {
    const t = String(texto ?? '').trim();
    if (!t) return [];
    const exacto = await this.puertos.catalogo.obtenerProductoPorCodigo(t);
    const lista = exacto ? [exacto] : await this.puertos.catalogo.buscarProductos(t, { limite: 20 });
    return Promise.all(lista.filter((p) => p.activo !== false).map((p) => this.#conExistencia(usuario, p)));
  }

  async consultarProducto(usuario, { idProducto, codigoBarras }) {
    const p = idProducto
      ? await this.puertos.catalogo.obtenerProducto(idProducto)
      : await this.puertos.catalogo.obtenerProductoPorCodigo(codigoBarras);
    if (!p || p.activo === false) throw Errores.productoNoEncontrado();
    return this.#conExistencia(usuario, p);
  }

  // ---------- Cobro (CU5) ----------

  /**
   * Cobra un ticket de forma atómica: venta, detalles, pagos, folio, cargo a crédito y salida de
   * inventario se confirman juntos o no se confirma nada (DS-01).
   * @returns {{ venta, cambio, ticketSiguiente }}
   */
  async cobrar(usuario, idVenta, { pagos, idCliente, notas } = {}) {
    verificarPermiso(this.puertos, usuario, PERMISOS.COBRAR);
    const formas = await this.pagos.formasPago({ soloHabilitadas: false });
    const idsCredito = new Set(formas.filter((f) => f.tipo === 'CREDITO').map((f) => f.idFormaPago));
    if ((pagos ?? []).some((p) => idsCredito.has(Number(p.idFormaPago)))) {
      verificarPermiso(this.puertos, usuario, PERMISOS.COBRAR_CREDITO);
    }

    const turno = await this.puertos.turnos.obtenerTurnoAbierto({
      idUsuario: usuario.idUsuario, idCaja: usuario.idCaja, idSucursal: usuario.idSucursal,
    });
    if (!turno) throw Errores.turnoNoAbierto();
    const config = await this.puertos.configuracion.obtenerConfiguracion();

    // Paso previo fuera de la transacción de cobro: los precios definitivos vienen del catálogo.
    const cambioPrecios = await conTransaccion(this.pool, async (tx) => {
      const t = await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      return this.detalles.refrescarPrecios(tx, t);
    });
    if (cambioPrecios) {
      throw Errores.preciosActualizados(undefined, { ticket: await this.obtenerTicket(usuario, idVenta) });
    }

    const resultado = await conTransaccion(this.pool, async (tx) => {
      const ticket = await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      const articulos = await detalleVentaRepository.listarPorVenta(tx, idVenta, { bloquear: true });
      if (articulos.length === 0) throw Errores.ticketVacio();
      const totales = calcularTotales(articulos);
      const resultadoPagos = await this.pagos.prevalidar({ total: totales.total, pagos });

      const idClienteFinal = idCliente !== undefined ? idCliente : ticket.idCliente;
      let cliente = null;
      if (idClienteFinal) {
        cliente = await clienteRepository.obtener(tx, idClienteFinal, { bloquear: resultadoPagos.usaCredito });
        if (!cliente) throw Errores.clienteNoEncontrado();
        if (!cliente.activo) throw Errores.clienteInactivo();
      } else if (resultadoPagos.usaCredito) {
        throw Errores.clienteRequeridoCredito(); // RN8: venta de mostrador
      }

      const folio = await folioRepository.siguiente(tx, ticket.idSucursal);
      await this.pagos.registrarPagos(tx, { venta: ticket, cliente, resultadoPagos, idTurno: turno.idTurno, usuario, config });

      const filas = await ventaRepository.marcarCobrada(tx, idVenta, {
        ...totales, folio, idTurno: turno.idTurno, idUsuarioCobro: usuario.idUsuario, idCaja: usuario.idCaja,
        idCliente: idClienteFinal ?? null, esCredito: resultadoPagos.usaCredito, montoCredito: resultadoPagos.montoCredito,
        cambio: resultadoPagos.cambio, notas,
      });
      if (filas !== 1) throw Errores.conflicto('El ticket ya no está pendiente');

      const lineasInventario = articulos.filter((a) => a.usaInventario && a.idProducto)
        .map((a) => ({ idDetalleVenta: a.idDetalleVenta, idProducto: a.idProducto, cantidad: a.cantidad }));
      if (lineasInventario.length) {
        await this.puertos.inventario.registrarSalidaVenta({
          tx, idSucursal: ticket.idSucursal, idUsuario: usuario.idUsuario, idVenta, folio, lineas: lineasInventario,
        });
      }
      return { folio, cambio: resultadoPagos.cambio };
    });

    const venta = await this.obtenerVenta(usuario, idVenta, { sinPermiso: true });
    await publicarSeguro(this.puertos, 'venta.cobrada', {
      idVenta, folio: resultado.folio, idSucursal: venta.idSucursal, idTurno: venta.idTurno, total: venta.total,
    }, this.logger);
    const tickets = await this.listarTickets(usuario); // garantiza el ticket abierto (RN6)
    return { venta, cambio: resultado.cambio, ticketSiguiente: tickets[tickets.length - 1] };
  }

  // ---------- Historial ----------

  async listarVentas(usuario, filtros) {
    verificarPermiso(this.puertos, usuario, PERMISOS.HISTORIAL_VENTAS);
    const idSucursal = esAdministrador(usuario) && filtros.idSucursal ? filtros.idSucursal : usuario.idSucursal;
    return ventaRepository.listarVentas(this.pool, { ...filtros, idSucursal });
  }

  async obtenerVenta(usuario, idVenta, { sinPermiso = false } = {}) {
    if (!sinPermiso) verificarPermiso(this.puertos, usuario, PERMISOS.HISTORIAL_VENTAS);
    const v = await ventaRepository.obtener(this.pool, idVenta);
    if (!v || v.estado === 'PENDIENTE') throw Errores.ventaNoEncontrada();
    if (v.idSucursal !== usuario.idSucursal && !esAdministrador(usuario)) throw Errores.ventaNoEncontrada();
    const completa = await this.#conDetalle(this.pool, v);
    completa.devoluciones = await devolucionRepository.listarPorVenta(this.pool, idVenta);
    return completa;
  }
}
