# Contratos de integración — Agente 2 (Ventas, Clientes y Créditos)

Este documento fija las interfaces que el módulo de Ventas **consume** de los agentes 1, 3 y 4 y las que **expone** para el agente 4. El módulo no reimplementa ninguna de las entidades ajenas: todo acceso a ellas pasa por un *puerto* (objeto JavaScript inyectado en `createApp({ puertos })`). Las firmas están definidas y verificadas en `backend/src/integracion/puertos.js`; en desarrollo y pruebas se usan implementaciones *stub* (`backend/src/integracion/stubs/`), que deben sustituirse por las reales de cada agente.

## 0. Fuentes y decisiones de análisis

| Fuente | Qué se tomó |
|---|---|
| README_AbarroTec.md / DeepWiki QVCI/test | CU4–CU8, RN2, RN4, RN6–RN9, RN11–RN13, RN20, RN26, RNF5, RNF18; estados de Venta `PENDIENTE/COMPLETADA/CANCELADA`; DS-01; regla 4 de consistencia (Ticket ≠ Venta). |
| Diccionario de datos (zip) | Columnas de `cliente`, `venta`, `detalle_venta`, `pago_venta`, `devolucion_venta`, `abono_cliente`; folio por sucursal con `SELECT … FOR UPDATE` (RN6); permisos individuales (`producto_comun`, `mayoreo`, `cobrar`, `cobrar_credito`, `cancelar_devolver`, `eliminar_articulos`, `historial_ventas`, `clientes`). |
| `abarrotec_v5.sql` | Nombres de tablas compartidas (`usuario`, `producto`, `forma_pago`, `caja`), restricciones de `abono` (`saldo_nuevo = saldo_anterior - monto`), `sp_registrarAbono`, vistas de reportes que consumen `venta`/`detalle_venta`/`devolucion`. |
| PDF 1000176105 | Diagrama de casos de uso (CU4 → CU5, CU6 extiende CU4), secuencia de cobro a crédito (`verificarLimiteCredito(idCliente, montoVenta)`, `saldoProyectado = saldo_actual + montoVenta`, excepción `LimiteCreditoExcedido`, msj4), tabla de tecnologías. |

**Faltantes:** las capturas de Eleventa no están en el proyecto; los diagramas de clases, actividades y secuencia DS-01 no están como archivos (DeepWiki los describe pero no se renderizan). Se trabajó con las descripciones textuales.

**El esquema canónico no está decidido** (README §12, DeepWiki 5.2). Por eso el módulo:
1. Crea únicamente sus propias tablas (sección 4) y no altera tablas compartidas.
2. Deja las llaves foráneas hacia tablas de otros agentes en una migración separada y opcional (`003_a2_fk_compartidas.sql`), que se aplica cuando el esquema canónico exista.
3. Guarda los folios en una tabla propia `folio_venta_sucursal` en lugar de `sucursal.ultimo_folio`, para no modificar `sucursal` (agente 1) sin coordinación. Si el equipo prefiere la columna del diccionario, basta con cambiar `folioRepository`.

## 1. Agente 1 — Autenticación, usuarios, permisos, sucursales, catálogo y configuración

### 1.1 `auth.autenticar` (middleware Express)

```js
autenticar(req, res, next) // debe poblar req.usuario o responder 401
req.usuario = {
  idUsuario: number,
  nombre: string,
  rol: 'ADMINISTRADOR' | 'CAJERO',
  idSucursal: number,      // RN26: sucursal en la que opera la sesión
  idCaja: number | null,
  permisos: string[]       // claves del diccionario (permiso_usuario.permiso)
}
```

### 1.2 `permisos.tienePermiso(usuario, clave) → boolean`

El Administrador siempre tiene permiso. Claves que usa este módulo (archivo `src/shared/permisos.js`):

| Acción | Clave | Regla |
|---|---|---|
| Cobrar | `cobrar` | RN2 |
| Cobrar a crédito | `cobrar_credito` | RN2, RN8 |
| Venta de mayoreo | `mayoreo` | RN2 |
| Producto común | `producto_comun` | RN4 |
| Eliminar artículos del ticket | `eliminar_articulos` | RN2 |
| Cancelar / devolver | `cancelar_devolver` | RN13 |
| Historial de ventas | `historial_ventas` | RN2 |
| Registrar/modificar clientes, registrar abonos | `clientes` | CU7, CU8 |
| Autorizar crédito y fijar límite | solo rol `ADMINISTRADOR` | decisión de diseño, ver §6 |

### 1.3 `catalogo`

```js
obtenerProducto(idProducto) → Producto | null
obtenerProductoPorCodigo(codigoBarras) → Producto | null
buscarProductos(texto, { limite }) → Producto[]

Producto = {
  idProducto, codigoBarras, descripcion,
  tipoVenta: 'UNIDAD'|'GRANEL'|'PAQUETE',
  precioVenta: number, precioMayoreo: number, precioCosto: number,
  tasaIva: number, idDepartamento: number|null,
  usaInventario: boolean, activo: boolean
}
```

El precio de cada renglón **siempre** lo obtiene el backend de este puerto; el frontend solo envía id/código y cantidad. Única excepción: Producto Común (RN4), cuyo precio captura el cajero autorizado.

### 1.4 `configuracion`

```js
obtenerConfiguracion() → {
  productoComunHabilitado: boolean,     // RN4
  ofrecerCredito: boolean,              // configuracion.ofrecer_credito
  permitirExistenciaNegativa: boolean,  // RN7 (diccionario)
  bloquearCobroMenor: boolean           // RN12 (diccionario)
}
listarFormasPago() → FormaPago[]        // todas, habilitadas o no
FormaPago = { idFormaPago, nombre, habilitada: boolean, comisionPct: number,
              tipo: 'EFECTIVO'|'TARJETA'|'TRANSFERENCIA'|'CREDITO'|'OTRO' }
```

`tipo` gobierna la lógica (cambio solo en efectivo, referencia obligatoria en tarjeta/transferencia, cliente con crédito en crédito). Si el agente 1 no guarda `tipo`, el adaptador lo deriva del nombre (`EFECTIVO`, `TARJETA`, `TRANSFERENCIA`, `CREDITO`; el resto es `OTRO`). La fila `MIXTO` de `abarrotec_v5.sql` se ignora: el pago mixto es simplemente un cobro con varios pagos (RN12).

## 2. Agente 3 — Inventario

```js
consultarExistencia({ idProducto, idSucursal }) → { existencia: number, usaInventario: boolean }
validarDisponibilidad({ idSucursal, lineas: [{ idProducto, cantidad }] })
  → [{ idProducto, disponible: boolean, existencia: number }]
registrarSalidaVenta({ tx, idSucursal, idUsuario, idVenta, folio,
                       lineas: [{ idDetalleVenta, idProducto, cantidad }] }) → void
registrarEntradaDevolucion({ tx, idSucursal, idUsuario, idVenta, idDevolucion,
                             tipo: 'DEVOLUCION'|'CANCELACION',
                             lineas: [{ idDetalleVenta, idProducto, cantidad }] }) → void
```

Requisitos para el agente 3:
- **`tx` es la conexión MySQL (mysql2/promise) de la transacción abierta por Ventas.** Las salidas y entradas deben ejecutarse con esa conexión para que venta, pagos e inventario se confirmen o reviertan juntos (DS-01, persistencia atómica). El agente 3 no debe hacer `commit`/`rollback` sobre `tx`.
- `registrarSalidaVenta` es la validación autoritativa: debe bloquear la existencia (`FOR UPDATE`) y lanzar un error con `codigo = 'EXISTENCIA_INSUFICIENTE'` (y `detalles.idProducto`) si no alcanza, salvo que la configuración permita existencia negativa.
- Los productos con `usaInventario = false` y las líneas de Producto Común (sin `idProducto`) nunca se envían.
- Momento del descuento (RN7): se descuenta **al cobrar**. Mientras la cuenta es un ticket, solo se valida disponibilidad, así que eliminar un artículo antes del cobro no necesita reintegro.

## 3. Agente 4 — Turnos, corte de caja, facturación y reportes

### 3.1 Lo que este módulo consume: `turnos`

```js
obtenerTurnoAbierto({ idUsuario, idCaja, idSucursal }) → { idTurno, estado: 'ABIERTO' } | null
obtenerTurno(idTurno) → { idTurno, estado: 'ABIERTO'|'CERRADO', idSucursal } | null
```

- Sin turno abierto no se cobra ni se registran abonos o devoluciones (`TURNO_NO_ABIERTO`).
- Cancelar una venta cuyo turno está `CERRADO` se rechaza con `TURNO_CORTADO` (RN13).

### 3.2 Lo que este módulo expone

**Vistas SQL** (`migrations/002_a2_vistas_integracion.sql`), de solo lectura:

| Vista | Contenido | Uso en agente 4 |
|---|---|---|
| `vw_a2_ventas_cobradas` | Ventas `COMPLETADA` y `CANCELADA` con folio, turno, cajero, cliente, subtotal, impuestos, total, ganancia, crédito. | Corte, reportes, facturación por venta. |
| `vw_a2_detalle_ventas_cobradas` | Renglones de ventas cobradas, con cantidad devuelta. | Facturación (conceptos), ventas por departamento. |
| `vw_a2_pagos_venta` | Cada pago: forma, tipo, monto, recibido, cambio, comisión, referencia y turno. | Desglose por forma de pago (RN20). |
| `vw_a2_devoluciones` | Devoluciones y cancelaciones con motivo, usuario, turno, monto, reembolso en efectivo y ajuste a crédito. | Ajuste del corte (RN13). |
| `vw_a2_abonos` | Abonos con forma de pago, turno y saldos. | Corte (abonos del turno). |
| `vw_a2_movimientos_turno` | Unión de todo lo anterior por `id_turno`, con `efecto_efectivo` firmado. | Cálculo de efectivo esperado. |

**API HTTP** (`/api/integracion`, ver README §5):
- `GET /api/integracion/ventas?desde&hasta&idSucursal&idTurno&estado`
- `GET /api/integracion/turnos/:idTurno/movimientos`
- `GET /api/integracion/turnos/:idTurno/resumen` → totales por forma de pago, abonos, devoluciones y efectivo neto del módulo de ventas.

**Servicio JS** (si el agente 4 corre en el mismo proceso): `IntegracionAgente4Service` con `listarVentas(filtros)`, `movimientosTurno(idTurno)`, `resumenTurno(idTurno)`.

**Eventos (opcional):** puerto `eventos.publicar(nombre, payload)` llamado después del `commit`: `venta.cobrada`, `venta.cancelada`, `devolucion.registrada`, `abono.registrado`. Si no se inyecta, es un no-op.

Garantías para el agente 4:
- Una venta solo aparece en las vistas cuando está `COMPLETADA` (o `CANCELADA` después de haberse cobrado). Los tickets `PENDIENTE` nunca aparecen (restricción 9: no registrar ventas parcialmente cobradas).
- `SUM(pago_venta.monto) = venta.total` para toda venta cobrada; `monto` es lo aplicado y el cambio va aparte.
- Las cancelaciones también se registran en `devolucion` con `tipo = 'CANCELACION'`, así el corte tiene una sola fuente de reversos por turno (`id_turno` del momento de la operación).

## 4. Tablas propias del agente 2

`cliente`, `historial_credito_cliente`, `venta`, `detalle_venta`, `pago_venta`, `abono`, `movimiento_credito`, `devolucion`, `detalle_devolucion`, `folio_venta_sucursal`. Detalle en `migrations/001_a2_tablas.sql`.

Diferencias con `abarrotec_v5.sql` que el equipo debe conocer:
- `venta.estado` usa `PENDIENTE/COMPLETADA/CANCELADA` (README §9.2) en lugar de `ABIERTA/PENDIENTE_PAGO/PAGO_COMPLETADO/...`. Las vistas de reportes de v5 que filtran `estado = 'PAGO_COMPLETADO'` deben pasar a usar `vw_a2_ventas_cobradas`.
- `venta` agrega `id_sucursal` e `id_turno` (RN26 y RN13); `folio` es único por sucursal y nulo mientras es ticket.
- `detalle_venta.id_producto` admite NULL para Producto Común (diccionario #92).
- `devolucion` se acompaña de `detalle_devolucion` (devolución parcial por renglón, diccionario #104–110).

## 5. Formato de error común

```json
{ "error": { "codigo": "LIMITE_CREDITO_EXCEDIDO", "mensaje": "…", "detalles": { } } }
```

Los puertos de otros agentes deben lanzar errores con `codigo` y `status` cuando quieran que el mensaje llegue tal cual al usuario (p. ej. `EXISTENCIA_INSUFICIENTE`, 409). Cualquier otro error se responde como 500 sin filtrar detalles internos.

## 6. Decisiones pendientes de confirmar con el equipo

1. Quién autoriza crédito: se implementó solo Administrador. Si debe ser un permiso individual, cambiar `PERMISOS.AUTORIZAR_CREDITO` en `src/shared/permisos.js`.
2. Comisión de tarjeta (RN15 "por confirmar"): se registra en `pago_venta.comision` y no se suma al total cobrado.
3. Reembolso de devoluciones de ventas con crédito: primero reduce el saldo del cliente hasta el monto que se cargó a crédito; el resto se reembolsa en efectivo.
4. Esquema canónico y ubicación del folio (§0).
