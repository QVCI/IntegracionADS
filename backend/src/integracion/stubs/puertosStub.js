/**
 * Implementaciones STUB de los puertos de los agentes 1, 3 y 4, respaldadas por las tablas de
 * test/fixtures/esquema_compartido_stub.sql. Solo para desarrollo y pruebas; en el sistema
 * integrado se reemplazan por los servicios reales (ver README §7).
 */
import { AppError } from '../../shared/errores.js';

const n = Number;
const mapProducto = (r) => r && ({
  idProducto: r.id_producto, codigoBarras: r.codigo_barras, descripcion: r.descripcion, tipoVenta: r.tipo_venta,
  precioVenta: n(r.precio_venta), precioMayoreo: n(r.precio_mayoreo), precioCosto: n(r.precio_costo),
  tasaIva: n(r.tasa_iva), idDepartamento: r.id_departamento, usaInventario: Boolean(r.usa_inventario), activo: Boolean(r.activo),
});

export function crearPuertosStub(pool, { configuracion: configInicial = {} } = {}) {
  const config = {
    productoComunHabilitado: true, ofrecerCredito: true, permitirExistenciaNegativa: false, bloquearCobroMenor: true,
    ...configInicial,
  };
  const eventos = [];

  return {
    /** Token de desarrollo: "Authorization: Bearer dev:<idUsuario>". */
    auth: {
      async autenticar(req, res, next) {
        const m = /^Bearer dev:(\d+)$/.exec(req.get('authorization') ?? '');
        if (!m) return res.status(401).json({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Sesión no válida' } });
        const [[u]] = await pool.execute('SELECT * FROM usuario WHERE id_usuario = ? AND activo = TRUE', [m[1]]);
        if (!u) return res.status(401).json({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Usuario inactivo o inexistente' } });
        req.usuario = {
          idUsuario: u.id_usuario, nombre: u.nombre, rol: u.rol, idSucursal: u.id_sucursal, idCaja: u.id_caja,
          permisos: u.permisos ? u.permisos.split(',').map((s) => s.trim()).filter(Boolean) : [],
        };
        return next();
      },
    },
    permisos: {
      tienePermiso: (usuario, clave) => usuario.rol === 'ADMINISTRADOR' || usuario.permisos.includes(clave),
    },
    catalogo: {
      async obtenerProducto(id) { const [[r]] = await pool.execute('SELECT * FROM producto WHERE id_producto = ?', [id]); return mapProducto(r) ?? null; },
      async obtenerProductoPorCodigo(c) { const [[r]] = await pool.execute('SELECT * FROM producto WHERE codigo_barras = ?', [c]); return mapProducto(r) ?? null; },
      async buscarProductos(texto, { limite = 20 } = {}) {
        const [rows] = await pool.query('SELECT * FROM producto WHERE activo = TRUE AND (descripcion LIKE ? OR codigo_barras LIKE ?) ORDER BY descripcion LIMIT ?',
          [`%${texto}%`, `${texto}%`, limite]);
        return rows.map(mapProducto);
      },
    },
    configuracion: {
      obtenerConfiguracion: async () => ({ ...config }),
      async listarFormasPago() {
        const [rows] = await pool.execute('SELECT * FROM forma_pago ORDER BY id_forma_pago');
        return rows.map((r) => ({ idFormaPago: r.id_forma_pago, nombre: r.nombre, habilitada: Boolean(r.habilitada), comisionPct: n(r.comision_pct) }));
      },
      /** Solo stub: permite a las pruebas cambiar la configuración. */
      _set(cambios) { Object.assign(config, cambios); },
    },
    inventario: {
      async consultarExistencia({ idProducto, idSucursal }) {
        const [[r]] = await pool.execute('SELECT existencia FROM stub_existencia WHERE id_producto = ? AND id_sucursal = ?', [idProducto, idSucursal]);
        return { existencia: n(r?.existencia ?? 0), usaInventario: true };
      },
      async validarDisponibilidad({ idSucursal, lineas }) {
        return Promise.all(lineas.map(async (l) => {
          const { existencia } = await this.consultarExistencia({ idProducto: l.idProducto, idSucursal });
          return { idProducto: l.idProducto, disponible: existencia >= l.cantidad, existencia };
        }));
      },
      async registrarSalidaVenta({ tx, idSucursal, idUsuario, idVenta, lineas }) {
        for (const l of lineas) {
          const [[r]] = await tx.execute('SELECT existencia FROM stub_existencia WHERE id_producto = ? AND id_sucursal = ? FOR UPDATE', [l.idProducto, idSucursal]);
          const existencia = n(r?.existencia ?? 0);
          if (!config.permitirExistenciaNegativa && existencia < l.cantidad) {
            throw new AppError('EXISTENCIA_INSUFICIENTE', 'Existencia insuficiente', 409, { idProducto: l.idProducto, existencia });
          }
          await tx.execute('INSERT INTO stub_existencia (id_producto, id_sucursal, existencia) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE existencia = existencia - ?',
            [l.idProducto, idSucursal, -l.cantidad, l.cantidad]);
          await tx.execute('INSERT INTO stub_movimiento_inventario (id_producto, id_sucursal, tipo, cantidad, id_venta, id_usuario) VALUES (?, ?, \'SALIDA_VENTA\', ?, ?, ?)',
            [l.idProducto, idSucursal, -l.cantidad, idVenta, idUsuario]);
        }
      },
      async registrarEntradaDevolucion({ tx, idSucursal, idUsuario, idVenta, idDevolucion, tipo, lineas }) {
        for (const l of lineas) {
          await tx.execute('UPDATE stub_existencia SET existencia = existencia + ? WHERE id_producto = ? AND id_sucursal = ?', [l.cantidad, l.idProducto, idSucursal]);
          await tx.execute('INSERT INTO stub_movimiento_inventario (id_producto, id_sucursal, tipo, cantidad, id_venta, id_devolucion, id_usuario) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [l.idProducto, idSucursal, tipo, l.cantidad, idVenta, idDevolucion, idUsuario]);
        }
      },
    },
    turnos: {
      async obtenerTurnoAbierto({ idUsuario, idSucursal }) {
        const [[r]] = await pool.execute('SELECT * FROM turno WHERE id_usuario = ? AND id_sucursal = ? AND estado = \'ABIERTO\' ORDER BY id_turno DESC LIMIT 1', [idUsuario, idSucursal]);
        return r ? { idTurno: r.id_turno, estado: r.estado } : null;
      },
      async obtenerTurno(idTurno) {
        const [[r]] = await pool.execute('SELECT * FROM turno WHERE id_turno = ?', [idTurno]);
        return r ? { idTurno: r.id_turno, estado: r.estado, idSucursal: r.id_sucursal } : null;
      },
    },
    eventos: { publicar: async (nombre, payload) => { eventos.push({ nombre, payload }); } },
    _eventos: eventos,
  };
}
