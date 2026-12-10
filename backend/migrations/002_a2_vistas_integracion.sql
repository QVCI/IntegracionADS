-- AbarroTec · Agente 2 · Migración 002: vistas de solo lectura para el agente 4
-- (corte de caja, facturación y reportes). Los tickets PENDIENTE nunca aparecen.

CREATE OR REPLACE VIEW vw_a2_ventas_cobradas AS
SELECT v.id_venta, v.id_sucursal, v.folio, v.id_caja, v.id_turno,
       v.id_usuario_cobro AS id_usuario, v.id_cliente,
       v.tipo_precio, v.estado, v.es_credito,
       v.subtotal, v.impuestos, v.total, v.ganancia, v.monto_credito, v.cambio,
       v.fecha_hora_cobro, v.notas,
       v.motivo_cancelacion, v.id_usuario_cancelacion, v.fecha_cancelacion
FROM venta v
WHERE v.estado IN ('COMPLETADA','CANCELADA');

CREATE OR REPLACE VIEW vw_a2_detalle_ventas_cobradas AS
SELECT d.id_detalle_venta, d.id_venta, v.id_sucursal, v.folio, v.id_turno, v.estado AS estado_venta,
       d.id_producto, d.codigo_barras, d.descripcion, d.id_departamento, d.es_producto_comun,
       d.cantidad, d.cantidad_devuelta, d.precio_unitario, d.costo_unitario, d.tasa_iva, d.importe,
       ROUND(d.importe / (1 + d.tasa_iva / 100), 2) AS base_gravable,
       d.importe - ROUND(d.importe / (1 + d.tasa_iva / 100), 2) AS iva
FROM detalle_venta d
JOIN venta v ON v.id_venta = d.id_venta
WHERE v.estado IN ('COMPLETADA','CANCELADA');

CREATE OR REPLACE VIEW vw_a2_pagos_venta AS
SELECT p.id_pago_venta, p.id_venta, v.folio, v.id_sucursal, v.id_caja, p.id_turno,
       v.estado AS estado_venta, p.id_forma_pago, p.forma_pago_nombre, p.tipo,
       p.monto, p.monto_recibido, p.cambio, p.comision, p.referencia, p.fecha_hora
FROM pago_venta p
JOIN venta v ON v.id_venta = p.id_venta
WHERE v.estado IN ('COMPLETADA','CANCELADA');

CREATE OR REPLACE VIEW vw_a2_devoluciones AS
SELECT d.id_devolucion, d.tipo, d.id_venta, v.folio, d.id_sucursal, d.id_turno,
       v.id_turno AS id_turno_venta, d.id_usuario, d.fecha_hora, d.motivo,
       d.monto, d.costo_devuelto, d.monto - d.costo_devuelto AS utilidad_devuelta,
       d.monto_reembolso_efectivo, d.monto_ajuste_credito
FROM devolucion d
JOIN venta v ON v.id_venta = d.id_venta;

CREATE OR REPLACE VIEW vw_a2_abonos AS
SELECT a.id_abono, a.id_cliente, a.id_sucursal, a.id_turno, a.id_usuario, a.id_caja,
       a.id_forma_pago, a.forma_pago_nombre, a.tipo_forma_pago,
       a.monto, a.monto_recibido, a.cambio, a.referencia,
       a.saldo_anterior, a.saldo_nuevo, a.fecha_abono
FROM abono a;

-- Movimientos del módulo de ventas por turno. efecto_efectivo: + entra a caja, − sale de caja.
CREATE OR REPLACE VIEW vw_a2_movimientos_turno AS
SELECT p.id_turno, 'PAGO_VENTA' AS tipo_movimiento, p.id_venta AS id_referencia, v.folio,
       p.tipo AS tipo_forma_pago, p.forma_pago_nombre, p.monto,
       CASE WHEN p.tipo = 'EFECTIVO' THEN p.monto ELSE 0 END AS efecto_efectivo,
       p.fecha_hora
FROM pago_venta p JOIN venta v ON v.id_venta = p.id_venta
WHERE v.estado IN ('COMPLETADA','CANCELADA')
UNION ALL
SELECT a.id_turno, 'ABONO', a.id_abono, NULL, a.tipo_forma_pago, a.forma_pago_nombre, a.monto,
       CASE WHEN a.tipo_forma_pago = 'EFECTIVO' THEN a.monto ELSE 0 END,
       a.fecha_abono
FROM abono a
UNION ALL
SELECT d.id_turno, d.tipo, d.id_devolucion, v.folio, 'EFECTIVO', 'EFECTIVO', d.monto,
       -d.monto_reembolso_efectivo, d.fecha_hora
FROM devolucion d JOIN venta v ON v.id_venta = d.id_venta;
