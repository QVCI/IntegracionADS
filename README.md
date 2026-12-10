# AbarroTec · Agente 2 — Ventas, Clientes y Créditos

> **Módulo:** Ventas, Clientes y Créditos (paquetes `Ventas` y `ClientesCreditos`)
> **Casos de uso:** CU4 Registrar venta · CU5 Cobrar venta · CU6 Cancelar venta o devolver · CU7 Registrar cliente · CU8 Registrar abono
> **Reglas de negocio:** RN2, RN4, RN6, RN7, RN8, RN9, RN11, RN12, RN13, RN20, RN26 · RNF5, RNF18
> **Tecnologías:** Node.js 24 · Express 5.3 · MySQL 8.0.46 (InnoDB) · React 18
> **Proyecto:** AbarroTec, Análisis y Diseño de Sistemas, ESCOM–IPN, grupo 5CM3

Este documento explica qué entrega el Agente 2, qué necesita de los agentes 1, 3 y 4, y cómo integrarlo en el sistema común. Las firmas detalladas de cada interfaz están en [`docs/CONTRATOS_INTEGRACION.md`](docs/CONTRATOS_INTEGRACION.md).

---

## 1. Responsabilidad del módulo

El módulo cubre el ciclo completo de una venta, desde la captura de artículos hasta el cobro, además de clientes, créditos, abonos, cancelaciones y devoluciones.

| Incluye | No incluye (lo aporta otro agente) |
|---|---|
| Tickets múltiples y tickets pendientes con nombre | Autenticación y sesión (Agente 1) |
| Captura por código de barras o búsqueda; cantidades; eliminar artículos | Catálogo de productos y precios (Agente 1) |
| Precio de menudeo/mayoreo y Producto Común | Usuarios, permisos, sucursales y formas de pago (Agente 1) |
| Cobro en efectivo, tarjeta, transferencia, crédito, otras formas y pago mixto | Existencias y movimientos de inventario (Agente 3) |
| Cálculo de cambio y folio consecutivo por sucursal | Turnos, corte de caja y facturación (Agente 4) |
| Clientes, autorización de crédito, límites, estado de cuenta y saldos | Reportes financieros e IA |
| Abonos a crédito | |
| Cancelaciones y devoluciones parciales con motivo y trazabilidad | |
| Datos de ventas, pagos, devoluciones y abonos para el Agente 4 | |

**Regla de diseño principal:** el ticket es la cuenta abierta (`venta.estado = 'PENDIENTE'`, sin folio) y la venta es el registro definitivo (`COMPLETADA` o `CANCELADA`, con folio). Solo las ventas cobradas por completo llegan a corte, facturación y reportes.

---

## 2. Estructura del módulo

```text
agente2-ventas/
├── README.md                         ← este documento
├── docs/
│   └── CONTRATOS_INTEGRACION.md      ← firmas de los puertos y garantías
├── backend/
│   ├── package.json                  ← express 5, mysql2, zod; pruebas con node:test + supertest
│   ├── migrations/
│   │   ├── 001_a2_tablas.sql         ← tablas propias del módulo
│   │   ├── 002_a2_vistas_integracion.sql  ← vistas de solo lectura para el Agente 4
│   │   └── 003_a2_fk_compartidas.sql ← FK hacia tablas de otros agentes (opcional, coordinar)
│   └── src/
│       ├── app.js                    ← createApp / crearRouterVentas / crearServicios
│       ├── rutas.js                  ← todas las rutas bajo /api
│       ├── integracion/puertos.js    ← definición y validación de los puertos
│       ├── shared/                   ← errores, transacciones, dinero, permisos, validación
│       ├── ventas/                   ← VentaService, DetalleVentaService, PagoVentaService, VentaController
│       ├── clientes/                 ← ClienteService, ClienteController
│       ├── creditos/                 ← CreditoService, AbonoService y sus controladores
│       ├── devoluciones/             ← DevolucionService, DevolucionController
│       └── integracionAgente4/       ← IntegracionAgente4Service, IntegracionController
└── frontend/                         ← componentes React del punto de venta
```

Cada área sigue el patrón de las secuencias del proyecto: **Vista → Controlador → Servicio → Repositorio → MySQL**, más el puerto del agente externo cuando aplica.

| Capa | Clases |
|---|---|
| Entidades / tablas | `Venta`, `DetalleVenta`, `PagoVenta`, `Cliente`, `Abono`, `Devolucion` (+ `DetalleDevolucion`, `MovimientoCredito`, `HistorialCreditoCliente`) |
| Servicios | `VentaService`, `DetalleVentaService`, `PagoVentaService`, `ClienteService`, `CreditoService`, `AbonoService`, `DevolucionService`, `IntegracionAgente4Service` |
| Controladores | `VentaController`, `ClienteController`, `CreditoController`, `AbonoController`, `DevolucionController`, `IntegracionController` |
| Componentes React | `PuntoVentaPage`, `TicketTabs`, `TicketTable`, `ProductSearch`, `ProductSelector`, `CustomerSelector`, `PaymentModal`, `PaymentMethodSelector`, `MixedPaymentForm`, `CreditPaymentForm`, `SalesHistoryPage`, `ReturnModal`, `CustomerForm`, `CustomerAccountPage`, `PaymentHistory` |

---

## 3. Dependencias con los otros agentes

El módulo no reimplementa nada ajeno. Recibe **puertos** (objetos con funciones) en `createApp({ pool, puertos })`. Al arrancar, `validarPuertos()` revisa que existan todas las funciones y, si falta alguna, falla con un mensaje que la nombra.

### 3.1 Lo que necesito del Agente 1

| Puerto | Funciones | Uso |
|---|---|---|
| `auth` | `autenticar(req, res, next)` | Debe poblar `req.usuario = { idUsuario, nombre, rol, idSucursal, idCaja, permisos[] }` o responder 401. |
| `permisos` | `tienePermiso(usuario, clave)` | Permisos individuales (RN2). El Administrador siempre pasa. |
| `catalogo` | `obtenerProducto(id)`, `obtenerProductoPorCodigo(codigo)`, `buscarProductos(texto, { limite })` | Precio, costo, IVA, tipo de venta, departamento y si usa inventario. |
| `configuracion` | `obtenerConfiguracion()`, `listarFormasPago()` | `productoComunHabilitado`, `ofrecerCredito`, `permitirExistenciaNegativa`, `bloquearCobroMenor`; formas de pago con `habilitada`, `comisionPct` y `tipo`. |

Claves de permiso que usa el módulo: `cobrar`, `cobrar_credito`, `mayoreo`, `producto_comun`, `eliminar_articulos`, `cancelar_devolver`, `historial_ventas`, `clientes`. Autorizar crédito y fijar límites queda reservado al rol `ADMINISTRADOR`.

Si `forma_pago` no tiene columna `tipo`, el módulo lo deriva del nombre (`EFECTIVO`, `TARJETA`, `TRANSFERENCIA`, `CREDITO`; cualquier otro es `OTRO`). La fila `MIXTO` de `abarrotec_v5.sql` se ignora: un pago mixto es un cobro con varios pagos.

### 3.2 Lo que necesito del Agente 3 (Inventario)

| Función | Cuándo se llama |
|---|---|
| `consultarExistencia({ idProducto, idSucursal })` | Búsqueda de productos y consulta de precio/disponibilidad. |
| `validarDisponibilidad({ idSucursal, lineas })` | Al agregar un artículo o aumentar su cantidad. |
| `registrarSalidaVenta({ tx, idSucursal, idUsuario, idVenta, folio, lineas })` | Dentro de la transacción de cobro. |
| `registrarEntradaDevolucion({ tx, idSucursal, idUsuario, idVenta, idDevolucion, tipo, lineas })` | Dentro de la transacción de cancelación o devolución. |

**Requisito clave:** `tx` es la conexión `mysql2/promise` de la transacción abierta por Ventas. El Agente 3 debe ejecutar sus `INSERT`/`UPDATE` con esa conexión y **no** hacer `commit` ni `rollback`. Así venta, pagos, crédito e inventario se confirman o se revierten juntos. Si no alcanza la existencia, debe lanzar un error con `codigo: 'EXISTENCIA_INSUFICIENTE'` y `status: 409`.

La existencia se descuenta **al cobrar** (DS-01). Mientras la cuenta es un ticket solo se valida disponibilidad, así que quitar un artículo antes del cobro no mueve inventario.

### 3.3 Lo que necesito del Agente 4 (Turnos)

| Función | Uso |
|---|---|
| `obtenerTurnoAbierto({ idUsuario, idCaja, idSucursal })` → `{ idTurno, estado }` o `null` | Sin turno abierto no se cobra, no se abona y no se devuelve. |
| `obtenerTurno(idTurno)` → `{ idTurno, estado: 'ABIERTO' \| 'CERRADO' }` | Bloquear la cancelación de ventas de un turno ya cortado (RN13). |

### 3.4 Lo que entrego al Agente 4 (corte, facturación y reportes)

**Vistas SQL de solo lectura** (migración 002):

| Vista | Contenido |
|---|---|
| `vw_a2_ventas_cobradas` | Ventas `COMPLETADA`/`CANCELADA`: folio, turno, cajero, cliente, subtotal, impuestos, total, ganancia, monto a crédito, cambio. |
| `vw_a2_detalle_ventas_cobradas` | Renglones con cantidad devuelta, base gravable e IVA (para facturar). |
| `vw_a2_pagos_venta` | Cada pago: forma, tipo, monto aplicado, recibido, cambio, comisión, referencia y turno. |
| `vw_a2_devoluciones` | Devoluciones y cancelaciones: motivo, usuario, turno, monto, reembolso en efectivo y ajuste a crédito. |
| `vw_a2_abonos` | Abonos con forma de pago, turno y saldos anterior/nuevo. |
| `vw_a2_movimientos_turno` | Todo lo anterior unido por `id_turno`, con `efecto_efectivo` (+ entra, − sale de caja). |

**Endpoints HTTP:** `GET /api/integracion/ventas`, `GET /api/integracion/turnos/:idTurno/movimientos`, `GET /api/integracion/turnos/:idTurno/resumen`.

**Servicio JS en el mismo proceso:** `crearServicios(...).integracionAgente4Service` con `listarVentas(filtros)`, `movimientosTurno(idTurno)` y `resumenTurno(idTurno)`.

**Eventos opcionales:** si se inyecta `puertos.eventos.publicar(nombre, payload)`, se llama después del `commit` con `venta.cobrada`, `venta.cancelada`, `devolucion.registrada` y `abono.registrado`.

**Garantías:**
- Los tickets `PENDIENTE` nunca aparecen en las vistas.
- En toda venta cobrada, `SUM(pago_venta.monto) = venta.total`. El cambio se guarda aparte.
- Las cancelaciones también se registran en `devolucion` con `tipo = 'CANCELACION'`, en el turno en que se hicieron. Para el neto del turno: ventas − devoluciones − cancelaciones.
- El resumen no incluye fondo inicial ni entradas/salidas de efectivo (CU13); eso es del Agente 4.

---

## 4. Base de datos

### 4.1 Tablas propias del Agente 2

| Tabla | Descripción |
|---|---|
| `cliente` | Datos del cliente, `tiene_credito_autorizado`, `limite_credito`, `saldo_actual`, baja lógica. |
| `historial_credito_cliente` | Autorizaciones, revocaciones y cambios de límite (quién, cuándo, motivo). |
| `venta` | Ticket (`PENDIENTE`) y venta (`COMPLETADA`/`CANCELADA`); `id_sucursal`, `id_turno`, folio único por sucursal. |
| `detalle_venta` | Renglones con precio aplicado, costo, IVA, importe y cantidad devuelta. `id_producto` es NULL en Producto Común. |
| `pago_venta` | Un renglón por forma de pago (pago mixto = varios renglones). |
| `abono` | Abonos con saldo anterior y nuevo; `saldo_nuevo = saldo_anterior − monto`. |
| `devolucion` / `detalle_devolucion` | Cancelaciones y devoluciones parciales por renglón. |
| `movimiento_credito` | Libro de cargos y abonos del cliente; base del estado de cuenta. |
| `folio_venta_sucursal` | Último folio por sucursal, bloqueado con `FOR UPDATE` al cobrar (RN6). |

Las restricciones `CHECK` protegen las reglas en la base de datos, además de en el servicio: una venta cobrada siempre tiene folio, turno y cajero; una cancelada siempre tiene motivo, usuario y fecha; el cambio solo existe en efectivo; ningún saldo queda negativo.

### 4.2 Relación con el esquema compartido

El esquema canónico aún no está decidido (README del proyecto §12). Por eso:

1. **No se crean ni alteran tablas de otros agentes.** El folio vive en `folio_venta_sucursal` en lugar de `sucursal.ultimo_folio`.
2. Las llaves foráneas hacia `usuario`, `sucursal`, `caja`, `producto`, `departamento`, `forma_pago` y `turno` están aparte, en `003_a2_fk_compartidas.sql`. Se aplica cuando esas tablas existan con esos nombres.
3. Diferencias con `abarrotec_v5.sql` que hay que acordar:
   - `venta.estado` usa `PENDIENTE / COMPLETADA / CANCELADA` (README §9.2) en lugar de `ABIERTA / PENDIENTE_PAGO / PAGO_COMPLETADO / RECHAZADA / CANCELADA`. Las vistas de reportes de v5 que filtran `PAGO_COMPLETADO` deben leer `vw_a2_ventas_cobradas`.
   - `venta` agrega `id_sucursal` e `id_turno`; `folio` es nulo mientras es ticket.
   - `devolucion` se complementa con `detalle_devolucion`.

---

## 5. API REST

Todas las rutas están bajo `/api` y pasan por `auth.autenticar`. Los errores siempre tienen la forma:

```json
{ "error": { "codigo": "LIMITE_CREDITO_EXCEDIDO", "mensaje": "Excede límite de crédito", "detalles": { "disponible": 150 } } }
```

### Punto de venta (CU4)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| GET | `/ventas/tickets` | sesión | Tickets abiertos del cajero. Si no hay, crea uno (RN6). |
| POST | `/ventas/tickets` | sesión | Nuevo ticket `{ nombreTicket? }`. |
| GET | `/ventas/tickets/:id` | sesión | Ticket con artículos y totales. |
| PATCH | `/ventas/tickets/:id` | `mayoreo` si cambia a mayoreo | `{ nombreTicket, idCliente, tipoPrecio, notas }`. |
| DELETE | `/ventas/tickets/:id` | `eliminar_articulos` si tiene artículos | Descarta un ticket no cobrado. |
| POST | `/ventas/tickets/:id/articulos` | `producto_comun` para Producto Común | `{ idProducto \| codigoBarras, cantidad }` o `{ productoComun: { descripcion, precio }, cantidad }`. |
| PATCH | `/ventas/tickets/:id/articulos/:idDetalle` | sesión | `{ cantidad }`. |
| DELETE | `/ventas/tickets/:id/articulos/:idDetalle` | `eliminar_articulos` | Quita un artículo. |
| GET | `/ventas/productos?q=` | sesión | Búsqueda por código o descripción, con existencia. |
| GET | `/ventas/productos/:codigo` o `/ventas/productos/id:123` | sesión | Precio y disponibilidad. |
| GET | `/ventas/formas-pago` | sesión | Formas de pago habilitadas (RN11). |

### Cobro (CU5)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| POST | `/ventas/tickets/:id/cobro/validacion` | `cobrar` | Previsualiza cambio y validez de los pagos sin guardar nada. |
| POST | `/ventas/tickets/:id/cobro` | `cobrar` (+ `cobrar_credito` si hay crédito) | Cobra y devuelve `{ venta, cambio, ticketSiguiente }`. |

Cuerpo del cobro:

```json
{
  "idCliente": 7,
  "pagos": [
    { "idFormaPago": 3, "monto": 100.00, "referencia": "APROB-55821" },
    { "idFormaPago": 1, "monto": 50.00 }
  ],
  "notas": "Entrega a domicilio"
}
```

`monto` es lo que entrega el cliente. El servidor calcula el total, el cambio (solo del efectivo) y la comisión; nunca toma precios del cliente.

### Historial, cancelación y devolución (CU6)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| GET | `/ventas?desde&hasta&folio&idCliente&idTurno&estado` | `historial_ventas` | Historial paginado de la sucursal. |
| GET | `/ventas/:id` | `historial_ventas` | Venta con artículos, pagos y devoluciones. |
| POST | `/ventas/:id/cancelacion` | `cancelar_devolver` | `{ motivo }`. Rechaza ventas de turno cortado. |
| POST | `/ventas/:id/devoluciones` | `cancelar_devolver` | `{ motivo, articulos: [{ idDetalleVenta, cantidad }] }`. |
| GET | `/ventas/:id/devoluciones` | `historial_ventas` | Devoluciones de la venta. |

### Clientes (CU7) y créditos

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| GET | `/clientes?q&soloConCredito&incluirInactivos` | sesión | Búsqueda para `CustomerSelector`. |
| POST | `/clientes` | `clientes` | Alta; solo `nombres` es obligatorio. |
| GET | `/clientes/:id` | sesión | Ficha con crédito disponible. |
| PUT | `/clientes/:id` | `clientes` | Modificación. |
| DELETE | `/clientes/:id` | `clientes` | Baja lógica; no procede con saldo pendiente. |
| PUT | `/creditos/clientes/:id/autorizacion` | Administrador | `{ autorizado, limiteCredito, motivo }`. |
| POST | `/creditos/clientes/:id/disponibilidad` | sesión | `{ monto }` → si alcanza el crédito. |
| GET | `/creditos/clientes/:id/estado-cuenta?desde&hasta` | `clientes` | Movimientos, totales e historial de autorizaciones. |
| GET | `/creditos/saldos` | `clientes` | Reporte de saldos. |

### Abonos (CU8)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| POST | `/abonos` | `clientes` | `{ idCliente, monto, idFormaPago, montoRecibido?, referencia? }`. |
| GET | `/abonos?idCliente&idTurno` | `clientes` | Historial de abonos. |
| GET | `/abonos/:id` | `clientes` | Comprobante con saldo anterior y nuevo. |

### Integración con el Agente 4

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/integracion/ventas?desde&hasta&idSucursal&idTurno&estado` | Ventas cobradas para facturación y reportes. |
| GET | `/integracion/turnos/:idTurno/movimientos` | Movimientos del turno con efecto en efectivo. |
| GET | `/integracion/turnos/:idTurno/resumen` | Totales por forma de pago, abonos, devoluciones y efectivo neto. |

### Códigos de error

| Código | HTTP | Regla |
|---|---|---|
| `VALIDACION` | 400 | Campos vacíos o con formato inválido (RN24); `detalles.campos` lista cuáles. |
| `PERMISO_INSUFICIENTE` | 403 | RN2, RNF5. |
| `PRODUCTO_NO_ENCONTRADO` | 404 | Escenario 10.1. |
| `EXISTENCIA_INSUFICIENTE` | 409 | RN7. |
| `CANTIDAD_INVALIDA` | 400 | Decimales en productos por unidad. |
| `PRODUCTO_COMUN_DESHABILITADO` | 403 | RN4. |
| `TICKET_VACIO` / `TICKET_NO_ENCONTRADO` | 400 / 404 | — |
| `PRECIOS_ACTUALIZADOS` | 409 | El catálogo cambió; se devuelve el ticket recalculado. |
| `TURNO_NO_ABIERTO` / `TURNO_CORTADO` | 409 | RN13. |
| `FORMA_PAGO_DESHABILITADA` / `FORMA_PAGO_INVALIDA` | 400 | RN11. |
| `REFERENCIA_REQUERIDA` | 400 | Tarjeta y transferencia. |
| `PAGO_INSUFICIENTE` / `PAGO_EXCEDE_TOTAL` | 400 | RN12. |
| `CLIENTE_REQUERIDO_CREDITO` / `CLIENTE_SIN_CREDITO` / `CREDITO_DESHABILITADO` | 400 | RN8. |
| `LIMITE_CREDITO_EXCEDIDO` | 400 | RN9 (msj4 "Excede límite de crédito"). |
| `ABONO_EXCEDE_SALDO` | 400 | RN9. |
| `MOTIVO_REQUERIDO` / `VENTA_NO_CANCELABLE` / `DEVOLUCION_INVALIDA` | 400 / 409 | RN13. |
| `CLIENTE_CON_SALDO` / `CLIENTE_INACTIVO` | 409 / 400 | — |
| `CONFLICTO` | 409 | Bloqueo o cobro simultáneo; reintentar. |

---

## 6. Flujos transaccionales

**Cobro (DS-01).** Todo ocurre en una sola transacción InnoDB:

1. Verifica permiso `cobrar` (y `cobrar_credito` si aplica) y turno abierto.
2. Actualiza precios desde el catálogo. Si alguno cambió, responde `PRECIOS_ACTUALIZADOS` sin cobrar.
3. Bloquea el ticket (`FOR UPDATE`), recalcula totales y valida los pagos (RN11, RN12).
4. Si hay crédito: bloquea al cliente y verifica `saldo_actual + monto ≤ limite_credito` (RN8, RN9).
5. Obtiene el folio consecutivo de la sucursal (RN6).
6. Inserta pagos, carga el crédito, marca la venta `COMPLETADA`.
7. Llama a `inventario.registrarSalidaVenta({ tx, ... })`.
8. `commit`. Cualquier error en los pasos 3–7 revierte todo, incluido el folio.
9. Publica `venta.cobrada` y garantiza que quede un ticket abierto.

**Cancelación y devolución (RN13).** Permiso y motivo obligatorios; se registra usuario, fecha, hora y turno actual. La cancelación se rechaza si el turno de la venta ya fue cortado. Si la venta tuvo crédito, primero se reduce el saldo del cliente y el resto se reembolsa en efectivo. Las existencias se reintegran con el Agente 3 en la misma transacción.

**Abono (CU8).** Bloquea al cliente, valida que el monto no supere el saldo, registra el abono, actualiza saldo y fecha de último pago y deja el movimiento en el estado de cuenta.

---

## 7. Pasos de integración

### Paso 1. Base de datos

```bash
mysql -u <usuario> -p abarrotec < backend/migrations/001_a2_tablas.sql
mysql -u <usuario> -p abarrotec < backend/migrations/002_a2_vistas_integracion.sql
# Solo cuando existan las tablas compartidas y el equipo lo acuerde:
mysql -u <usuario> -p abarrotec < backend/migrations/003_a2_fk_compartidas.sql
```

Las migraciones 001 y 002 se probaron sobre MySQL 8.0.46.

### Paso 2. Montar el módulo en el backend común

```js
import express from 'express';
import { crearRouterVentas } from './agente2-ventas/backend/src/app.js';
import { pool } from './persistencia/pool.js';               // mysql2/promise compartido
import { autenticar } from './agente1/auth/middleware.js';
import { permisosService, catalogoService, configuracionService } from './agente1/index.js';
import { inventarioService } from './agente3/index.js';
import { turnoService } from './agente4/index.js';

const app = express();
app.use(express.json());

const { router: rutasVentas, servicios: ventas } = crearRouterVentas({
  pool,
  puertos: {
    auth: { autenticar },
    permisos: { tienePermiso: (u, clave) => permisosService.tienePermiso(u, clave) },
    catalogo: {
      obtenerProducto: (id) => catalogoService.obtener(id),
      obtenerProductoPorCodigo: (codigo) => catalogoService.obtenerPorCodigo(codigo),
      buscarProductos: (texto, opts) => catalogoService.buscar(texto, opts),
    },
    configuracion: {
      obtenerConfiguracion: () => configuracionService.ventas(),
      listarFormasPago: () => configuracionService.formasPago(),
    },
    inventario: inventarioService, // consultarExistencia, validarDisponibilidad, registrarSalidaVenta, registrarEntradaDevolucion
    turnos: {
      obtenerTurnoAbierto: (q) => turnoService.abierto(q),
      obtenerTurno: (id) => turnoService.obtener(id),
    },
    // eventos: { publicar: (nombre, payload) => bus.emit(nombre, payload) },   // opcional
  },
});

app.use('/api', rutasVentas);
// El Agente 4 puede usar ventas.integracionAgente4Service.resumenTurno(idTurno) directamente.
```

Los nombres de los servicios de los agentes 1, 3 y 4 de este ejemplo son ilustrativos: cada agente expone los suyos y aquí solo se adaptan a las funciones del puerto.

### Paso 3. Variables de entorno (modo autónomo)

| Variable | Valor por defecto |
|---|---|
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` |
| `DB_USER` / `DB_PASSWORD` | `abarrotec` / `abarrotec` |
| `DB_NAME` | `abarrotec` |
| `DB_POOL` | `10` |

### Paso 4. Frontend

`frontend/src/index.js` exporta `ModuloVentas`, las páginas y el cliente API. En la app integrada se usa así:

```jsx
import { ModuloVentas } from './agente2-ventas/frontend/src/index.js';
// usuario = { idUsuario, nombre, rol, permisos[] } y getToken() vienen de la sesión del Agente 1
<ModuloVentas usuario={usuario} getToken={getToken} baseUrl="/api" />
```

También se pueden registrar las páginas por separado en el enrutador común (`PuntoVentaPage`, `SalesHistoryPage`, `CustomerAccountPage`), envueltas en `ApiContext.Provider value={{ api: crearClienteApi({ getToken }), usuario }}`. El frontend oculta botones según permisos, pero quien decide es siempre el backend.

Atajos: **F12** abre el cobro y **Esc** lo cierra. La impresión física del ticket no está implementada: depende de la configuración de impresora del Agente 1.

### Paso 5. Ejecutar y probar el módulo de forma aislada

```bash
cd backend && npm install
node scripts/seedDev.js                 # crea abarrotec_dev con tablas stub de otros agentes y datos de ejemplo
DB_NAME=abarrotec_dev npm start         # API en http://localhost:3002/api (token: "Bearer dev:2")
cd ../frontend && npm install && npm run dev   # http://localhost:5173 (proxy /api → 3002)

cd ../backend && npm test               # pruebas unitarias + integración (requiere MySQL 8 local)
```

Las pruebas de integración crean y borran su propia base `a2_test_*` con el usuario `DB_USER` (por defecto `abarrotec`/`abarrotec`, con permiso para crear bases). Si MySQL usa `caching_sha2_password` sin TLS, cree ese usuario con `mysql_native_password`.

**Estado verificado (10/12/2026, MySQL 8.0.46, Node 22):** 78 de 78 pruebas pasan (26 unitarias, 52 de integración). Cubren flujos normales y de excepción: precios del servidor, existencia insuficiente, permisos, Producto Común, mayoreo, pago insuficiente, formas deshabilitadas, pago mixto, folios consecutivos por sucursal, reversión completa si el inventario falla, cobros simultáneos, límite de crédito, abonos, cancelación con turno cortado, devoluciones parciales y el resumen para el Agente 4. Además se recorrió en navegador el flujo completo: venta en efectivo, venta a crédito, estado de cuenta y devolución.

Los stubs (`src/integracion/stubs/puertosStub.js` y `test/fixtures/esquema_compartido_stub.sql`) existen solo para estas pruebas; no son parte de la entrega para producción.

### Paso 6. Verificación con el equipo

- [ ] Agente 1 confirma la forma de `req.usuario` y las claves de permiso.
- [ ] Agente 1 confirma si `forma_pago` tendrá columna `tipo`.
- [ ] Agente 3 confirma que sus funciones aceptan `tx` y no hacen `commit`.
- [ ] Agente 4 confirma el nombre de la tabla de turnos y el estado `CERRADO`.
- [ ] El equipo decide el esquema canónico y si el folio queda en `folio_venta_sucursal` o en `sucursal.ultimo_folio`.
- [ ] Se aplica `003_a2_fk_compartidas.sql`.

---

## 8. Decisiones pendientes de confirmar

1. **Autorizar crédito:** implementado solo para Administrador. Si debe ser un permiso individual, se cambia `PERMISOS.AUTORIZAR_CREDITO` en `src/shared/permisos.js`.
2. **Comisión de tarjeta (RN15 "por confirmar"):** se guarda en `pago_venta.comision` y no se suma al total.
3. **Reembolsos de ventas con crédito:** primero se reduce el saldo del cliente; el resto se entrega en efectivo.
4. **RN10 y RN15:** no tienen texto completo en las fuentes; no se inventaron reglas para ellas.

---

## 9. Fuentes

- `README_AbarroTec.md` y DeepWiki `QVCI/test` (casos de uso, reglas, estados, DS-01).
- `docs/diccionarios/MIA_diccionario_datos.md` y `MIA_diccionario_terminos.md`.
- `abarrotec_v5.sql` (nombres de tablas compartidas, `sp_registrarAbono`, vistas de reportes).
- `1000176105.pdf` (casos de uso, secuencia de cobro a crédito, tabla de tecnologías).
- Las capturas de Eleventa no estaban en el proyecto; se trabajó con su descripción textual.
