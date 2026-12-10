import { ErrorNegocio } from '../shared/errores.js';

export class DetalleOrdenCompraService {
  calcularLineasYTotales(items, mapaProductoProveedor) {
    if (!Array.isArray(items) || !items.length) {
      throw new ErrorNegocio('ORDEN_SIN_PRODUCTOS', 'La orden de compra debe incluir al menos un producto', 400);
    }

    let subtotalOrden = 0;
    let impuestosOrden = 0;

    const detallesCalculados = items.map((item) => {
      const cant = Number(item.cantidadSolicitada);
      if (!(cant > 0)) {
        throw new ErrorNegocio('CANTIDAD_INVALIDA', 'La cantidad solicitada debe ser mayor a 0', 400);
      }

      const rel = mapaProductoProveedor.get(Number(item.idProducto));
      const costoUnitario =
        item.costoUnitario !== undefined && item.costoUnitario !== null
          ? Number(item.costoUnitario)
          : Number(rel.ultimoCosto);

      if (costoUnitario < 0) {
        throw new ErrorNegocio('VALIDACION', 'El costo unitario no puede ser negativo', 400);
      }

      const tasaIva = item.tasaIva !== undefined ? Number(item.tasaIva) : 0.16;
      const subtotal = Number((cant * costoUnitario).toFixed(2));
      const impuesto = Number((subtotal * tasaIva).toFixed(2));
      const total = Number((subtotal + impuesto).toFixed(2));

      subtotalOrden += subtotal;
      impuestosOrden += impuesto;

      return {
        idProducto: Number(item.idProducto),
        codigoProveedor: rel.codigoProveedor || null,
        cantidadSolicitada: cant,
        costoUnitario,
        tasaIva,
        subtotal,
        impuesto,
        total,
      };
    });

    return {
      detalles: detallesCalculados,
      subtotal: Number(subtotalOrden.toFixed(2)),
      impuestos: Number(impuestosOrden.toFixed(2)),
      total: Number((subtotalOrden + impuestosOrden).toFixed(2)),
    };
  }
}
