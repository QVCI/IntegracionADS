import express, { Router } from 'express';
import { crearAuth } from './plataforma/auth.js';
import { plataformaRouter } from './plataforma/routes.js';
import { crearDb } from './db.js';
import { cajaRouter } from './caja/routes.js';
import { crearCajaService } from './caja/service.js';
import { crearRutas } from './rutas.js';
import { rutasInventario } from './rutasInventario.js';
import { iaRouter } from './ia/routes.js';
import { rutasExtra } from './rutasExtra.js';
import { facturacionRouter } from './facturacion/routes.js';
import { validarPuertos } from './integracion/puertos.js';
import { crearCatalogo, crearPuertos, crearVentasParaCaja } from './integracion/puertosReales.js';
import { crearManejadorErrores, middlewareNoEncontrado } from './shared/errores.js';
import { VentaService } from './ventas/servicios/ventaService.js';
import { DetalleVentaService } from './ventas/servicios/detalleVentaService.js';
import { PagoVentaService } from './ventas/servicios/pagoVentaService.js';
import { ClienteService } from './clientes/clienteService.js';
import { CreditoService } from './creditos/creditoService.js';
import { AbonoService } from './creditos/abonoService.js';
import { DevolucionService } from './devoluciones/devolucionService.js';
import { IntegracionAgente4Service } from './integracionAgente4/integracionAgente4Service.js';
import { VentaController } from './ventas/ventaController.js';
import { ClienteController } from './clientes/clienteController.js';
import { CreditoController } from './creditos/creditoController.js';
import { AbonoController } from './creditos/abonoController.js';
import { DevolucionController } from './devoluciones/devolucionController.js';
import { IntegracionController } from './integracionAgente4/integracionController.js';
import { StockService } from './inventario/StockService.js';
import { InventarioService } from './inventario/InventarioService.js';
import { MovimientoInventarioService } from './inventario/MovimientoInventarioService.js';
import { KardexService } from './inventario/KardexService.js';
import { ProveedorService } from './proveedores/ProveedorService.js';
import { ProductoProveedorService } from './proveedores/ProductoProveedorService.js';
import { DetalleOrdenCompraService } from './compras/DetalleOrdenCompraService.js';
import { OrdenCompraService } from './compras/OrdenCompraService.js';
import { RecepcionMercanciaService } from './compras/RecepcionMercanciaService.js';
import { InventarioController } from './inventario/InventarioController.js';
import { KardexController } from './inventario/KardexController.js';
import { MovimientoInventarioController } from './inventario/MovimientoInventarioController.js';
import { ProveedorController } from './proveedores/ProveedorController.js';
import { OrdenCompraController } from './compras/OrdenCompraController.js';
import { RecepcionController } from './compras/RecepcionController.js';

export function crearServicios({ pool, puertos, logger = console }) {
  const base = { pool, puertos, logger };
  const creditoService = new CreditoService(base);
  const detalleVentaService = new DetalleVentaService(base);
  const pagoVentaService = new PagoVentaService({ ...base, creditoService });
  return {
    creditoService, detalleVentaService, pagoVentaService,
    ventaService: new VentaService({ ...base, detalleVentaService, pagoVentaService }),
    clienteService: new ClienteService(base),
    abonoService: new AbonoService(base),
    devolucionService: new DevolucionService({ ...base, creditoService }),
    integracionAgente4Service: new IntegracionAgente4Service(base),
  };
}

function routerVentas(servicios, puertos) {
  return crearRutas({ puertos, controladores: {
    venta: new VentaController(servicios), cliente: new ClienteController(servicios),
    credito: new CreditoController(servicios), abono: new AbonoController(servicios),
    devolucion: new DevolucionController(servicios), integracion: new IntegracionController(servicios),
  } });
}

export function createApp({ pool, puertos, logger = console }) {
  const p = validarPuertos(puertos), app = express();
  app.use(express.json());
  app.use('/api', routerVentas(crearServicios({ pool, puertos: p, logger }), p));
  app.use(middlewareNoEncontrado, crearManejadorErrores({ logger }));
  return app;
}

function crearInventario(pool, catalogo, configuracion) {
  const stock = new StockService(pool, catalogo);
  const movimiento = new MovimientoInventarioService(pool, stock, catalogo);
  const proveedor = new ProveedorService(pool);
  const prodProv = new ProductoProveedorService(pool, catalogo);
  const orden = new OrdenCompraService(pool, proveedor, prodProv, new DetalleOrdenCompraService(), stock, configuracion, catalogo);
  return {
    stock, movimiento, orden,
    puerto: {
      consultarExistencia: async a => {
        const e = await stock.consultarExistencia(a);
        return { ...e, usaInventario: e.controlaInventario };
      },
      validarDisponibilidad: async a => { await stock.validarDisponibilidad(a); return []; },
      registrarSalidaVenta: a => movimiento.registrarSalidaVenta(a),
      registrarEntradaDevolucion: a => movimiento.registrarEntradaDevolucion(a),
    },
    controladores: {
      inventario: new InventarioController(new InventarioService(pool, catalogo), stock),
      kardex: new KardexController(new KardexService(pool, catalogo)),
      movimiento: new MovimientoInventarioController(movimiento),
      proveedor: new ProveedorController(proveedor, prodProv),
      orden: new OrdenCompraController(orden),
      recepcion: new RecepcionController(new RecepcionMercanciaService(pool, orden, movimiento, catalogo)),
    },
  };
}

export function crearApp(pool, { logger = console } = {}) {
  const db = pool.getConnection ? crearDb(pool) : pool, auth = crearAuth(db), catalogo = crearCatalogo(pool);
  const puertos = crearPuertos({ pool, auth, catalogo });
  const inv = crearInventario(pool, catalogo, puertos.configuracion);
  puertos.inventario = inv.puerto;
  const p = validarPuertos(puertos);
  const servicios = crearServicios({ pool, puertos: p, logger });
  const caja = crearCajaService({ db, ventas: crearVentasParaCaja(servicios.integracionAgente4Service) });

  const app = express();
  app.use(express.json());
  app.use('/api', plataformaRouter(db, auth));
  app.use('/api/caja', cajaRouter(caja, auth.requirePermiso));
  app.use('/api/ia', iaRouter(pool, auth, a => inv.orden.crearOrden(a)));
  app.use('/api', rutasExtra(pool, auth));
  app.use('/api', facturacionRouter(pool, auth));
  const admin = auth.requirePermiso('admin');
  app.post('/api/productos', admin, async (req, res) => {
    const b = req.body ?? {};
    if (!b.codigoBarras || !b.descripcion || !(b.precioVenta > 0) || !(b.precioCosto >= 0))
      return res.status(400).json({ error: 'Datos de producto incompletos' });
    const [[dup]] = await pool.query('SELECT 1 AS x FROM producto WHERE codigo_barras=?', [b.codigoBarras]);
    if (dup) return res.status(409).json({ error: 'Ya existe un producto con ese código de barras' });
    const [r] = await pool.query('INSERT INTO producto (codigo_barras,descripcion,precio_venta,precio_costo) VALUES (?,?,?,?)',
      [b.codigoBarras, b.descripcion, b.precioVenta, b.precioCosto]);
    const idSucursal = req.user.sucursalId, { idAlmacen } = await inv.stock.obtenerOInicializarAlmacenPrincipal(idSucursal);
    await pool.query(`INSERT INTO inventario_stock (id_sucursal,id_almacen,id_producto,existencia,stock_minimo,costo_promedio,ultimo_costo)
      VALUES (?,?,?,0,?,?,?)`, [idSucursal, idAlmacen, r.insertId, b.stockMinimo ?? 0, b.precioCosto, b.precioCosto]);
    if (b.existenciaInicial > 0) await inv.movimiento.registrarAjusteOMerma({ idSucursal, idAlmacen: null, idProducto: r.insertId,
      idUsuario: req.user.id, tipo: 'INCREMENTO', cantidad: b.existenciaInicial, motivo: 'Existencia inicial', costoUnitario: b.precioCosto });
    res.status(201).json({ idProducto: r.insertId });
  });
  app.put('/api/productos/:id', admin, async (req, res) => {
    const b = req.body ?? {};
    const [r] = await pool.query('UPDATE producto SET descripcion=COALESCE(?,descripcion), precio_venta=COALESCE(?,precio_venta) WHERE id_producto=?',
      [b.descripcion ?? null, b.precioVenta ?? null, req.params.id]);
    res.status(r.affectedRows ? 200 : 404).json({ ok: Boolean(r.affectedRows) });
  });
  app.delete('/api/productos/:id', admin, async (req, res) => {
    await pool.query('UPDATE producto SET activo=FALSE WHERE id_producto=?', [req.params.id]);
    res.json({ ok: true });
  });
  app.post('/api/cajas', admin, async (req, res) => {
    if (!req.body?.nombre) return res.status(400).json({ error: 'Falta el nombre' });
    const [r] = await pool.query('INSERT INTO caja (sucursal_id,nombre) VALUES (?,?)', [req.user.sucursalId, req.body.nombre]);
    res.status(201).json({ id: r.insertId });
  });
  const api = Router();
  api.use(rutasInventario(p, inv.controladores));
  api.use(routerVentas(servicios, p));
  app.use('/api', api);
  app.use(middlewareNoEncontrado, crearManejadorErrores({ logger }));
  return app;
}
