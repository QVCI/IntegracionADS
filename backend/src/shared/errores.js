/**
 * Errores de negocio del módulo de Ventas. Todos se serializan como
 * { error: { codigo, mensaje, detalles } } (ver docs/CONTRATOS_INTEGRACION.md §5).
 */
export class AppError extends Error {
  constructor(codigo, mensaje, status = 400, detalles = undefined) {
    super(mensaje);
    this.name = 'AppError';
    this.codigo = codigo;
    this.status = status;
    this.detalles = detalles;
  }
}

const e = (codigo, status, mensajePorDefecto) => (mensaje = mensajePorDefecto, detalles) =>
  new AppError(codigo, mensaje, status, detalles);

export const Errores = {
  validacion: e('VALIDACION', 400, 'Datos inválidos'),
  noAutenticado: e('NO_AUTENTICADO', 401, 'Sesión no válida'),
  permisoInsuficiente: e('PERMISO_INSUFICIENTE', 403, 'No tiene permiso para realizar esta acción'),
  noEncontrado: e('NO_ENCONTRADO', 404, 'Recurso no encontrado'),
  productoNoEncontrado: e('PRODUCTO_NO_ENCONTRADO', 404, 'Producto no encontrado'),
  clienteNoEncontrado: e('CLIENTE_NO_ENCONTRADO', 404, 'Cliente no encontrado'),
  ticketNoEncontrado: e('TICKET_NO_ENCONTRADO', 404, 'El ticket no existe o ya fue cobrado'),
  ventaNoEncontrada: e('VENTA_NO_ENCONTRADA', 404, 'Venta no encontrada'),
  existenciaInsuficiente: e('EXISTENCIA_INSUFICIENTE', 409, 'Existencia insuficiente'),
  cantidadInvalida: e('CANTIDAD_INVALIDA', 400, 'Cantidad inválida'),
  productoComunDeshabilitado: e('PRODUCTO_COMUN_DESHABILITADO', 403, 'La venta de Producto Común no está habilitada'),
  ticketVacio: e('TICKET_VACIO', 400, 'El ticket no tiene artículos'),
  preciosActualizados: e('PRECIOS_ACTUALIZADOS', 409, 'Los precios cambiaron; revise el ticket antes de cobrar'),
  turnoNoAbierto: e('TURNO_NO_ABIERTO', 409, 'No hay un turno abierto para esta caja'),
  turnoCortado: e('TURNO_CORTADO', 409, 'No se puede cancelar una venta de un turno ya cortado'),
  formaPagoDeshabilitada: e('FORMA_PAGO_DESHABILITADA', 400, 'La forma de pago no está habilitada'),
  formaPagoInvalida: e('FORMA_PAGO_INVALIDA', 400, 'Forma de pago inválida para esta operación'),
  referenciaRequerida: e('REFERENCIA_REQUERIDA', 400, 'Capture el número de referencia o aprobación'),
  pagoInsuficiente: e('PAGO_INSUFICIENTE', 400, 'La suma de pagos no cubre el total de la venta'),
  pagoExcedeTotal: e('PAGO_EXCEDE_TOTAL', 400, 'Solo el efectivo puede exceder el total y generar cambio'),
  clienteRequeridoCredito: e('CLIENTE_REQUERIDO_CREDITO', 400, 'Una venta de mostrador no puede cobrarse a crédito; asigne un cliente'),
  creditoDeshabilitado: e('CREDITO_DESHABILITADO', 400, 'El negocio no ofrece crédito'),
  clienteSinCredito: e('CLIENTE_SIN_CREDITO', 400, 'El cliente no tiene crédito autorizado'),
  limiteCreditoExcedido: e('LIMITE_CREDITO_EXCEDIDO', 400, 'Excede límite de crédito'),
  abonoExcedeSaldo: e('ABONO_EXCEDE_SALDO', 400, 'El abono excede el saldo pendiente del cliente'),
  clienteInactivo: e('CLIENTE_INACTIVO', 400, 'El cliente está dado de baja'),
  clienteConSaldo: e('CLIENTE_CON_SALDO', 409, 'No se puede dar de baja un cliente con saldo pendiente'),
  motivoRequerido: e('MOTIVO_REQUERIDO', 400, 'Capture el motivo'),
  ventaNoCancelable: e('VENTA_NO_CANCELABLE', 409, 'La venta no puede cancelarse en su estado actual'),
  devolucionInvalida: e('DEVOLUCION_INVALIDA', 400, 'Cantidad a devolver inválida'),
  conflicto: e('CONFLICTO', 409, 'Conflicto de concurrencia; intente de nuevo'),
};

export function middlewareNoEncontrado(req, res) {
  res.status(404).json({ error: { codigo: 'RUTA_NO_ENCONTRADA', mensaje: `Ruta no encontrada: ${req.method} ${req.path}` } });
}

/** Middleware final de Express. Los errores desconocidos no filtran detalles internos. */
export function crearManejadorErrores({ logger = console } = {}) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (err instanceof AppError || (err && typeof err.codigo === 'string' && Number.isInteger(err.status))) {
      return res.status(err.status).json({ error: { codigo: err.codigo, mensaje: err.message, detalles: err.detalles } });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { codigo: 'JSON_INVALIDO', mensaje: 'El cuerpo de la petición no es JSON válido' } });
    }
    if (err?.code === 'ER_LOCK_DEADLOCK' || err?.code === 'ER_LOCK_WAIT_TIMEOUT') {
      return res.status(409).json({ error: { codigo: 'CONFLICTO', mensaje: 'La operación chocó con otra en curso; intente de nuevo' } });
    }
    logger.error?.('[agente2] error no controlado', err);
    return res.status(500).json({ error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error al procesar la operación' } });
  };
}
