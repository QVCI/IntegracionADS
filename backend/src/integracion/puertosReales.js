import { aCentavos } from '../shared/dinero.js';

const mapProducto = r => r ? {
  idProducto: r.id_producto, codigoBarras: r.codigo_barras, descripcion: r.descripcion, tipoVenta: r.tipo_venta,
  precioVenta: Number(r.precio_venta), precioMayoreo: Number(r.precio_mayoreo), precioCosto: Number(r.precio_costo),
  costo: Number(r.precio_costo), tasaIva: Number(r.tasa_iva), idDepartamento: r.id_departamento,
  usaInventario: Boolean(r.usa_inventario), activo: Boolean(r.activo),
} : null;

export function crearCatalogo(pool) {
  const filas = async (sql, p) => (await pool.query(sql, p))[0];
  return {
    obtenerProducto: async id => mapProducto((await filas('SELECT * FROM producto WHERE id_producto=?', [id]))[0]),
    obtenerProductoPorCodigo: async c => mapProducto((await filas('SELECT * FROM producto WHERE codigo_barras=?', [c]))[0]),
    obtenerProductosPorIds: async ids => ids.length
      ? (await filas('SELECT * FROM producto WHERE id_producto IN (?)', [ids])).map(mapProducto) : [],
    buscarProductos: async (t, { limite = 20 } = {}) => (await filas(
      'SELECT * FROM producto WHERE activo AND (descripcion LIKE ? OR codigo_barras LIKE ?) LIMIT ?',
      [`%${t}%`, `${t}%`, limite])).map(mapProducto),
    actualizarCostoProducto: async ({ tx, idProducto, nuevoCosto }) => {
      await (tx ?? pool).query('UPDATE producto SET precio_costo=? WHERE id_producto=?', [nuevoCosto, idProducto]);
    },
  };
}

export function crearTurnos(pool) {
  const uno = async (sql, p) => {
    const [[t]] = await pool.query(sql, p);
    return t ? { idTurno: t.id, estado: t.estado, idSucursal: t.sucursal_id } : null;
  };
  return {
    obtenerTurnoAbierto: ({ idUsuario, idSucursal }) =>
      uno("SELECT * FROM turno WHERE usuario_id=? AND sucursal_id=? AND estado='ABIERTO' LIMIT 1", [idUsuario, idSucursal]),
    obtenerTurno: id => uno('SELECT * FROM turno WHERE id=?', [id]),
  };
}

export const crearVentasParaCaja = integracion => ({
  async resumenTurno(id) {
    const r = await integracion.resumenTurno(id), d = r.devoluciones, pagos = {};
    for (const p of r.pagosPorForma) pagos[p.tipo] = (pagos[p.tipo] ?? 0) + aCentavos(p.monto);
    const ventasTotal = aCentavos(r.ventas.total) - aCentavos(d.devoluciones) - aCentavos(d.cancelaciones);
    return {
      pagos, ventasTotal,
      abonosEfectivo: aCentavos(r.abonos.porForma.find(a => a.tipo === 'EFECTIVO')?.monto),
      devolucionesEfectivo: aCentavos(d.reembolsoEfectivo),
      costoTotal: ventasTotal - (aCentavos(r.ventas.ganancia) - aCentavos(d.utilidadDevuelta)),
      operacionesPendientes: 0,
    };
  },
});

export async function leerConfiguracion(pool) {
  const [[c]] = await pool.query('SELECT * FROM configuracion WHERE id=1');
  return { productoComunHabilitado: Boolean(c.producto_comun_habilitado), ofrecerCredito: Boolean(c.ofrecer_credito),
    permitirExistenciaNegativa: Boolean(c.permitir_existencia_negativa), bloquearCobroMenor: Boolean(c.bloquear_cobro_menor),
    comprasHabilitadas: Boolean(c.compras_habilitadas), contactoNegocioCompleto: true };
}

export function crearPuertos({ pool, auth, catalogo, inventario }) {
  return {
    auth: {
      autenticar: (req, res, next) => auth.requirePermiso()(req, res, async () => {
        try {
          const [[u]] = await pool.query('SELECT nombre FROM usuario WHERE id=?', [req.user.id]);
          const [p] = await pool.query('SELECT permiso FROM permiso_usuario WHERE usuario_id=?', [req.user.id]);
          req.usuario = { idUsuario: req.user.id, nombre: u.nombre, rol: req.user.rol,
            idSucursal: req.user.sucursalId, idCaja: null, permisos: p.map(x => x.permiso) };
          next();
        } catch (e) { next(e); }
      }),
    },
    permisos: { tienePermiso: (u, clave) => u.rol === 'ADMINISTRADOR' || u.permisos.includes(clave) },
    catalogo, inventario,
    configuracion: {
      obtenerConfiguracion: () => leerConfiguracion(pool),
      obtenerConfiguracionCompras: async () => {
        const c = await leerConfiguracion(pool);
        return { comprasHabilitadas: c.comprasHabilitadas, contactoNegocioCompleto: true };
      },
      listarFormasPago: async () => (await pool.query('SELECT * FROM forma_pago'))[0].map(f => ({
        idFormaPago: f.id_forma_pago, nombre: f.nombre, habilitada: Boolean(f.habilitada), comisionPct: Number(f.comision_pct) })),
    },
    turnos: crearTurnos(pool),
  };
}
