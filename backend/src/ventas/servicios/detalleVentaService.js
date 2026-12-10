import { Errores } from '../../shared/errores.js';
import { PERMISOS, verificarPermiso } from '../../shared/permisos.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { redondear2, redondear3 } from '../../shared/dinero.js';
import { calcularRenglon, calcularTotales, precioAplicable, validarCantidad } from '../domain/calculos.js';
import { detalleVentaRepository } from '../repositorios/detalleVentaRepository.js';
import { ventaRepository } from '../repositorios/ventaRepository.js';
import { obtenerTicketPropio } from './ticketAcceso.js';

/**
 * CU4 Registrar venta: captura de artículos en el ticket. El precio de cada renglón lo determina
 * el backend a partir del catálogo (agente 1); el frontend solo envía producto y cantidad.
 */
export class DetalleVentaService {
  constructor({ pool, puertos }) { this.pool = pool; this.puertos = puertos; }

  async #resolverProducto({ idProducto, codigoBarras }) {
    const p = idProducto
      ? await this.puertos.catalogo.obtenerProducto(idProducto)
      : await this.puertos.catalogo.obtenerProductoPorCodigo(String(codigoBarras).trim());
    if (!p || p.activo === false) throw Errores.productoNoEncontrado(undefined, { idProducto, codigoBarras });
    return p;
  }

  async #validarExistencia(usuario, producto, cantidadTotal) {
    if (!producto.usaInventario) return;
    const config = await this.puertos.configuracion.obtenerConfiguracion();
    if (config.permitirExistenciaNegativa) return;
    const [r] = await this.puertos.inventario.validarDisponibilidad({
      idSucursal: usuario.idSucursal, lineas: [{ idProducto: producto.idProducto, cantidad: cantidadTotal }],
    });
    if (r && !r.disponible) {
      throw Errores.existenciaInsuficiente(`Existencia insuficiente de ${producto.descripcion}`, {
        idProducto: producto.idProducto, existencia: r.existencia, solicitada: cantidadTotal,
      });
    }
  }

  static async recalcularTotales(db, idVenta) {
    const renglones = await detalleVentaRepository.listarPorVenta(db, idVenta);
    const totales = calcularTotales(renglones);
    await ventaRepository.actualizarTotales(db, idVenta, totales);
    return totales;
  }

  /** Agrega un producto (por id o código de barras) o un Producto Común. Si ya está, suma la cantidad. */
  async agregarArticulo(usuario, idVenta, entrada) {
    if (entrada.productoComun) return this.#agregarProductoComun(usuario, idVenta, entrada);
    const producto = await this.#resolverProducto(entrada);
    const cantidad = validarCantidad(entrada.cantidad ?? 1, producto.tipoVenta);

    return conTransaccion(this.pool, async (tx) => {
      const ticket = await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      const renglones = await detalleVentaRepository.listarPorVenta(tx, idVenta);
      const existente = renglones.find((r) => r.idProducto === producto.idProducto && !r.esProductoComun);
      const cantidadTotal = redondear3((existente?.cantidad ?? 0) + cantidad);
      validarCantidad(cantidadTotal, producto.tipoVenta);
      await this.#validarExistencia(usuario, producto, cantidadTotal);

      const precioUnitario = precioAplicable(producto, ticket.tipoPrecio);
      const datos = {
        cantidad: cantidadTotal, precioUnitario, costoUnitario: Number(producto.precioCosto ?? 0),
        tasaIva: Number(producto.tasaIva ?? 0), importe: calcularRenglon({ cantidad: cantidadTotal, precioUnitario }),
      };
      let idDetalle;
      if (existente) {
        idDetalle = existente.idDetalleVenta;
        await detalleVentaRepository.actualizarRenglon(tx, idDetalle, datos);
      } else {
        idDetalle = await detalleVentaRepository.insertar(tx, idVenta, {
          ...datos, idProducto: producto.idProducto, codigoBarras: producto.codigoBarras,
          descripcion: producto.descripcion, idDepartamento: producto.idDepartamento,
          usaInventario: Boolean(producto.usaInventario), esProductoComun: false,
        });
      }
      await DetalleVentaService.recalcularTotales(tx, idVenta);
      return { idDetalleVenta: idDetalle };
    });
  }

  /** RN4: Producto Común requiere la función habilitada y permiso del empleado. */
  async #agregarProductoComun(usuario, idVenta, { productoComun, cantidad = 1 }) {
    const config = await this.puertos.configuracion.obtenerConfiguracion();
    if (!config.productoComunHabilitado) throw Errores.productoComunDeshabilitado();
    verificarPermiso(this.puertos, usuario, PERMISOS.PRODUCTO_COMUN);
    const c = validarCantidad(cantidad, 'GRANEL');
    const precioUnitario = redondear2(productoComun.precio);
    if (!(precioUnitario > 0)) throw Errores.validacion('El precio del Producto Común debe ser mayor a cero');
    return conTransaccion(this.pool, async (tx) => {
      await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      const idDetalle = await detalleVentaRepository.insertar(tx, idVenta, {
        idProducto: null, descripcion: String(productoComun.descripcion).trim(), usaInventario: false,
        esProductoComun: true, cantidad: c, precioUnitario, costoUnitario: 0,
        tasaIva: Number(productoComun.tasaIva ?? 0), importe: calcularRenglon({ cantidad: c, precioUnitario }),
      });
      await DetalleVentaService.recalcularTotales(tx, idVenta);
      return { idDetalleVenta: idDetalle };
    });
  }

  async modificarCantidad(usuario, idVenta, idDetalle, cantidadNueva) {
    return conTransaccion(this.pool, async (tx) => {
      await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      const renglon = (await detalleVentaRepository.listarPorVenta(tx, idVenta)).find((r) => r.idDetalleVenta === idDetalle);
      if (!renglon) throw Errores.noEncontrado('El artículo no está en el ticket');
      let { precioUnitario, costoUnitario, tasaIva } = renglon;
      let tipoVenta = 'GRANEL';
      if (!renglon.esProductoComun) {
        const producto = await this.#resolverProducto({ idProducto: renglon.idProducto });
        tipoVenta = producto.tipoVenta;
        const cantidad = validarCantidad(cantidadNueva, tipoVenta);
        // Reducir cantidad nunca requiere validar existencia.
        if (cantidad > renglon.cantidad) await this.#validarExistencia(usuario, producto, cantidad);
        const ticket = await ventaRepository.obtener(tx, idVenta);
        precioUnitario = precioAplicable(producto, ticket.tipoPrecio);
        costoUnitario = Number(producto.precioCosto ?? 0);
        tasaIva = Number(producto.tasaIva ?? 0);
      }
      const cantidad = validarCantidad(cantidadNueva, tipoVenta);
      await detalleVentaRepository.actualizarRenglon(tx, idDetalle, {
        cantidad, precioUnitario, costoUnitario, tasaIva, importe: calcularRenglon({ cantidad, precioUnitario }),
      });
      await DetalleVentaService.recalcularTotales(tx, idVenta);
      return { idDetalleVenta: idDetalle };
    });
  }

  async eliminarArticulo(usuario, idVenta, idDetalle) {
    verificarPermiso(this.puertos, usuario, PERMISOS.ELIMINAR_ARTICULOS);
    return conTransaccion(this.pool, async (tx) => {
      await obtenerTicketPropio(tx, usuario, idVenta, { bloquear: true });
      const renglon = (await detalleVentaRepository.listarPorVenta(tx, idVenta)).find((r) => r.idDetalleVenta === idDetalle);
      if (!renglon) throw Errores.noEncontrado('El artículo no está en el ticket');
      // RN7: la existencia se descuenta al cobrar, así que quitar un artículo del ticket no mueve inventario.
      await detalleVentaRepository.eliminar(tx, idDetalle);
      await DetalleVentaService.recalcularTotales(tx, idVenta);
    });
  }

  /**
   * Vuelve a tomar precio, costo e IVA del catálogo para todos los renglones (antes de cobrar y al
   * cambiar a mayoreo). Devuelve true si algún precio cambió.
   */
  async refrescarPrecios(db, ticket) {
    const renglones = await detalleVentaRepository.listarPorVenta(db, ticket.idVenta);
    let cambio = false;
    for (const r of renglones) {
      if (r.esProductoComun) continue;
      const p = await this.puertos.catalogo.obtenerProducto(r.idProducto);
      if (!p || p.activo === false) throw Errores.productoNoEncontrado(`El producto ${r.descripcion} ya no está disponible`, { idProducto: r.idProducto });
      const precioUnitario = precioAplicable(p, ticket.tipoPrecio);
      const costoUnitario = Number(p.precioCosto ?? 0); const tasaIva = Number(p.tasaIva ?? 0);
      if (precioUnitario !== r.precioUnitario || costoUnitario !== r.costoUnitario || tasaIva !== r.tasaIva) {
        if (precioUnitario !== r.precioUnitario) cambio = true;
        await detalleVentaRepository.actualizarRenglon(db, r.idDetalleVenta, {
          cantidad: r.cantidad, precioUnitario, costoUnitario, tasaIva,
          importe: calcularRenglon({ cantidad: r.cantidad, precioUnitario }),
        });
      }
    }
    await DetalleVentaService.recalcularTotales(db, ticket.idVenta);
    return cambio;
  }
}
