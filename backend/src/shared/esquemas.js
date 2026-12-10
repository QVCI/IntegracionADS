import { z } from 'zod';

const textoOpcional = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v === '' ? null : v));
const monto = z.coerce.number().positive().max(9999999);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD');

export const esquemas = {
  crearTicket: z.object({ nombreTicket: textoOpcional(60) }).strict(),
  actualizarTicket: z.object({
    nombreTicket: textoOpcional(60),
    idCliente: z.number().int().positive().nullable().optional(),
    tipoPrecio: z.enum(['MENUDEO', 'MAYOREO']).optional(),
    notas: textoOpcional(255),
  }).strict(),
  agregarArticulo: z.union([
    z.object({ idProducto: z.number().int().positive(), cantidad: z.number().positive().optional() }).strict(),
    z.object({ codigoBarras: z.string().trim().min(1).max(50), cantidad: z.number().positive().optional() }).strict(),
    z.object({
      productoComun: z.object({
        descripcion: z.string().trim().min(1, 'Capture la descripción').max(200),
        precio: monto,
        tasaIva: z.number().min(0).max(100).optional(),
      }).strict(),
      cantidad: z.number().positive().optional(),
    }).strict(),
  ]),
  modificarCantidad: z.object({ cantidad: z.number().positive() }).strict(),
  cobrar: z.object({
    pagos: z.array(z.object({
      idFormaPago: z.number().int().positive(),
      monto,
      referencia: textoOpcional(50),
    }).strict()).min(1, 'Indique al menos una forma de pago').max(10),
    idCliente: z.number().int().positive().nullable().optional(),
    notas: textoOpcional(255),
  }).strict(),
  prevalidarCobro: z.object({
    pagos: z.array(z.object({ idFormaPago: z.number().int().positive(), monto, referencia: textoOpcional(50) }).strict()).min(1),
  }).strict(),
  filtrosVentas: z.object({
    desde: fecha.optional(), hasta: fecha.optional(),
    folio: z.coerce.number().int().positive().optional(),
    idCliente: z.coerce.number().int().positive().optional(),
    idTurno: z.coerce.number().int().positive().optional(),
    idUsuario: z.coerce.number().int().positive().optional(),
    idSucursal: z.coerce.number().int().positive().optional(),
    estado: z.enum(['COMPLETADA', 'CANCELADA']).optional(),
    limite: z.coerce.number().int().min(1).max(200).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  }),
  cliente: z.object({
    nombres: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    apellidos: textoOpcional(100),
    telefono: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Teléfono inválido').optional().nullable().or(z.literal('').transform(() => null)),
    correoElectronico: z.string().trim().email('Correo inválido').max(150).optional().nullable().or(z.literal('').transform(() => null)),
    domicilio1: textoOpcional(150), domicilio2: textoOpcional(150), colonia: textoOpcional(80),
    municipio: textoOpcional(80), estadoGeografico: textoOpcional(60),
    codigoPostal: z.string().trim().regex(/^[0-9]{5}$/, 'El código postal debe tener 5 dígitos').optional().nullable().or(z.literal('').transform(() => null)),
    notas: textoOpcional(255),
  }).strict(),
  filtrosClientes: z.object({
    q: z.string().trim().max(100).optional(),
    soloConCredito: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
    incluirInactivos: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
    limite: z.coerce.number().int().min(1).max(200).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  }),
  autorizarCredito: z.object({
    autorizado: z.boolean(),
    limiteCredito: z.number().min(0).max(9999999).optional(),
    motivo: textoOpcional(255),
  }).strict().refine((d) => !d.autorizado || d.limiteCredito !== undefined, { message: 'Indique el límite de crédito', path: ['limiteCredito'] }),
  disponibilidadCredito: z.object({ monto }).strict(),
  rangoFechas: z.object({ desde: fecha.optional(), hasta: fecha.optional() }),
  abono: z.object({
    idCliente: z.number().int().positive(),
    monto,
    idFormaPago: z.number().int().positive(),
    montoRecibido: monto.optional(),
    referencia: textoOpcional(50),
  }).strict(),
  filtrosAbonos: z.object({
    idCliente: z.coerce.number().int().positive().optional(),
    idTurno: z.coerce.number().int().positive().optional(),
    limite: z.coerce.number().int().min(1).max(500).optional(),
  }),
  cancelacion: z.object({ motivo: z.string().trim().min(1, 'Capture el motivo').max(255) }).strict(),
  devolucion: z.object({
    motivo: z.string().trim().min(1, 'Capture el motivo').max(255),
    articulos: z.array(z.object({ idDetalleVenta: z.number().int().positive(), cantidad: z.number().positive() }).strict()).min(1),
  }).strict(),
  filtrosIntegracion: z.object({
    desde: fecha.optional(), hasta: fecha.optional(),
    idSucursal: z.coerce.number().int().positive().optional(),
    idTurno: z.coerce.number().int().positive().optional(),
    estado: z.enum(['COMPLETADA', 'CANCELADA']).optional(),
    limite: z.coerce.number().int().min(1).max(5000).optional(),
  }),
};
