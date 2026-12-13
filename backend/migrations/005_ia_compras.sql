CREATE TABLE recomendacion_compra (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, id_sucursal BIGINT NOT NULL, id_producto BIGINT NOT NULL, id_proveedor BIGINT NULL,
  cantidad_sugerida DECIMAL(14,2) NOT NULL, costo_unitario DECIMAL(12,4) NOT NULL DEFAULT 0, justificacion VARCHAR(300) NOT NULL,
  estado ENUM('PENDIENTE','CONFIRMADA','DESCARTADA') NOT NULL DEFAULT 'PENDIENTE', id_orden_compra BIGINT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (id_sucursal, estado));
