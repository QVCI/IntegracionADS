import express from 'express';
import { validarPuertos } from './integracion/puertos.js';
import { crearManejadorErrores, middlewareNoEncontrado } from './shared/errores.js';
import { crearRutas } from './rutas.js';
import { DetalleVentaService } from './ventas/servicios/detalleVentaService.js';
import { PagoVentaService } from './ventas/servicios/pagoVentaService.js';
import { VentaService } from './ventas/servicios/ventaService.js';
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

/** Construye los servicios del módulo. Útil para que otros agentes los usen en el mismo proceso. */
export function crearServicios({ pool, puertos: puertosEntrada, logger = console }) {
  const puertos = validarPuertos(puertosEntrada);
  const creditoService = new CreditoService({ pool, puertos });
  const detalleVentaService = new DetalleVentaService({ pool, puertos });
  const pagoVentaService = new PagoVentaService({ pool, puertos, creditoService });
  return {
    puertos,
    creditoService,
    detalleVentaService,
    pagoVentaService,
    ventaService: new VentaService({ pool, puertos, detalleVentaService, pagoVentaService, logger }),
    clienteService: new ClienteService({ pool, puertos }),
    abonoService: new AbonoService({ pool, puertos, logger }),
    devolucionService: new DevolucionService({ pool, puertos, creditoService, logger }),
    integracionAgente4Service: new IntegracionAgente4Service({ pool }),
  };
}

/** Router del módulo, para montarlo en la app compartida: app.use('/api', crearRouterVentas(...)). */
export function crearRouterVentas({ pool, puertos, logger }) {
  const s = crearServicios({ pool, puertos, logger });
  const controladores = {
    venta: new VentaController(s),
    cliente: new ClienteController(s),
    credito: new CreditoController(s),
    abono: new AbonoController(s),
    devolucion: new DevolucionController(s),
    integracion: new IntegracionController(s),
  };
  return { router: crearRutas({ puertos: s.puertos, controladores }), servicios: s };
}

/** App Express autónoma (desarrollo y pruebas). */
export function createApp({ pool, puertos, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/salud', (req, res) => res.json({ modulo: 'agente2-ventas', estado: 'ok' }));
  const { router, servicios } = crearRouterVentas({ pool, puertos, logger });
  app.use('/api', router);
  app.use(middlewareNoEncontrado);
  app.use(crearManejadorErrores({ logger }));
  app.locals.servicios = servicios;
  return app;
}
