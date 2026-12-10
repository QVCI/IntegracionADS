-- AbarroTec · Agente 2 · Migración 003 (OPCIONAL)
-- Llaves foráneas hacia tablas de otros agentes. Aplicar SOLO cuando el esquema canónico
-- de los agentes 1, 3 y 4 exista con estos nombres; coordinar antes de ejecutar.
--   usuario(id_usuario), sucursal(id_sucursal), caja(id_caja)  → agente 1
--   producto(id_producto), departamento(id_departamento)       → agente 1 (catálogo)
--   forma_pago(id_forma_pago)                                  → agente 1 (configuración)
--   turno(id_turno)                                            → agente 4 (nombre por confirmar)

ALTER TABLE cliente
  ADD CONSTRAINT fk_cliente_usuario_registro FOREIGN KEY (id_usuario_registro) REFERENCES usuario(id_usuario);

ALTER TABLE venta
  ADD CONSTRAINT fk_venta_sucursal  FOREIGN KEY (id_sucursal)  REFERENCES sucursal(id_sucursal),
  ADD CONSTRAINT fk_venta_caja      FOREIGN KEY (id_caja)      REFERENCES caja(id_caja),
  ADD CONSTRAINT fk_venta_usuario   FOREIGN KEY (id_usuario)   REFERENCES usuario(id_usuario),
  ADD CONSTRAINT fk_venta_usuario_cobro FOREIGN KEY (id_usuario_cobro) REFERENCES usuario(id_usuario),
  ADD CONSTRAINT fk_venta_usuario_cancela FOREIGN KEY (id_usuario_cancelacion) REFERENCES usuario(id_usuario),
  ADD CONSTRAINT fk_venta_turno     FOREIGN KEY (id_turno)     REFERENCES turno(id_turno);

ALTER TABLE detalle_venta
  ADD CONSTRAINT fk_dv_producto     FOREIGN KEY (id_producto)     REFERENCES producto(id_producto),
  ADD CONSTRAINT fk_dv_departamento FOREIGN KEY (id_departamento) REFERENCES departamento(id_departamento);

ALTER TABLE pago_venta
  ADD CONSTRAINT fk_pv_forma_pago FOREIGN KEY (id_forma_pago) REFERENCES forma_pago(id_forma_pago),
  ADD CONSTRAINT fk_pv_turno      FOREIGN KEY (id_turno)      REFERENCES turno(id_turno);

ALTER TABLE abono
  ADD CONSTRAINT fk_abono_forma_pago FOREIGN KEY (id_forma_pago) REFERENCES forma_pago(id_forma_pago),
  ADD CONSTRAINT fk_abono_usuario    FOREIGN KEY (id_usuario)    REFERENCES usuario(id_usuario),
  ADD CONSTRAINT fk_abono_sucursal   FOREIGN KEY (id_sucursal)   REFERENCES sucursal(id_sucursal),
  ADD CONSTRAINT fk_abono_turno      FOREIGN KEY (id_turno)      REFERENCES turno(id_turno);

ALTER TABLE devolucion
  ADD CONSTRAINT fk_dev_usuario  FOREIGN KEY (id_usuario)  REFERENCES usuario(id_usuario),
  ADD CONSTRAINT fk_dev_sucursal FOREIGN KEY (id_sucursal) REFERENCES sucursal(id_sucursal),
  ADD CONSTRAINT fk_dev_turno    FOREIGN KEY (id_turno)    REFERENCES turno(id_turno);

ALTER TABLE folio_venta_sucursal
  ADD CONSTRAINT fk_folio_sucursal FOREIGN KEY (id_sucursal) REFERENCES sucursal(id_sucursal);
