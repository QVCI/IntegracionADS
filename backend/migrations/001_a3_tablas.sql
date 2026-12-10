-- ============================================================================
-- AbarroTec · Agente 3: Inventario, Proveedores y Compras
-- Motor: MySQL 8.0.46 (InnoDB, utf8mb4)
-- ============================================================================

CREATE TABLE IF NOT EXISTS proveedor (
  id_proveedor BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rfc VARCHAR(13) NULL,
  razon_social VARCHAR(180) NOT NULL,
  nombre_comercial VARCHAR(150) NULL,
  contacto_nombre VARCHAR(120) NULL,
  telefono VARCHAR(30) NULL,
  correo VARCHAR(150) NULL,
  direccion VARCHAR(255) NULL,
  dias_credito INT UNSIGNED NOT NULL DEFAULT 0,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_proveedor_rfc (rfc),
  INDEX idx_proveedor_activo (activo, razon_social)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS producto_proveedor (
  id_producto_proveedor BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_producto BIGINT UNSIGNED NOT NULL,
  id_proveedor BIGINT UNSIGNED NOT NULL,
  codigo_proveedor VARCHAR(64) NULL,
  ultimo_costo DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  tiempo_entrega_dias INT UNSIGNED NOT NULL DEFAULT 1,
  es_principal TINYINT(1) NOT NULL DEFAULT 0,
  fecha_ultima_compra DATETIME NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_prod_prov (id_producto, id_proveedor),
  INDEX idx_prov_productos (id_proveedor, activo),
  CONSTRAINT fk_pp_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor),
  CONSTRAINT chk_pp_costo CHECK (ultimo_costo >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS almacen (
  id_almacen BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  codigo VARCHAR(20) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  es_principal TINYINT(1) NOT NULL DEFAULT 1,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_almacen_sucursal_codigo (id_sucursal, codigo),
  INDEX idx_almacen_sucursal (id_sucursal, es_principal, activo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventario_stock (
  id_inventario_stock BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  id_almacen BIGINT UNSIGNED NOT NULL,
  id_producto BIGINT UNSIGNED NOT NULL,
  existencia DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  stock_minimo DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  stock_maximo DECIMAL(14,4) NULL,
  costo_promedio DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  ultimo_costo DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_stock_ubicacion_prod (id_sucursal, id_almacen, id_producto),
  INDEX idx_stock_producto (id_producto, id_sucursal),
  CONSTRAINT fk_stock_almacen FOREIGN KEY (id_almacen) REFERENCES almacen(id_almacen),
  CONSTRAINT chk_stock_no_negativo CHECK (existencia >= 0),
  CONSTRAINT chk_stock_minimo CHECK (stock_minimo >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lote_inventario (
  id_lote BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_inventario_stock BIGINT UNSIGNED NOT NULL,
  codigo_lote VARCHAR(64) NOT NULL,
  fecha_caducidad DATE NULL,
  cantidad_inicial DECIMAL(14,4) NOT NULL,
  cantidad_disponible DECIMAL(14,4) NOT NULL,
  costo_unitario DECIMAL(12,4) NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lote_caducidad (id_inventario_stock, fecha_caducidad),
  CONSTRAINT fk_lote_stock FOREIGN KEY (id_inventario_stock) REFERENCES inventario_stock(id_inventario_stock),
  CONSTRAINT chk_lote_disp CHECK (cantidad_disponible >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS movimiento_inventario (
  id_movimiento BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  id_almacen BIGINT UNSIGNED NOT NULL,
  id_producto BIGINT UNSIGNED NOT NULL,
  id_lote BIGINT UNSIGNED NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  tipo_movimiento ENUM(
    'ENTRADA_COMPRA',
    'ENTRADA_AJUSTE',
    'ENTRADA_DEVOLUCION',
    'ENTRADA_TRASPASO',
    'SALIDA_VENTA',
    'SALIDA_AJUSTE',
    'SALIDA_MERMA',
    'SALIDA_TRASPASO'
  ) NOT NULL,
  naturaleza ENUM('ENTRADA', 'SALIDA') NOT NULL,
  cantidad DECIMAL(14,4) NOT NULL,
  existencia_anterior DECIMAL(14,4) NOT NULL,
  existencia_nueva DECIMAL(14,4) NOT NULL,
  costo_unitario DECIMAL(12,4) NOT NULL DEFAULT 0.0000,
  costo_total DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  referencia_tipo VARCHAR(40) NULL,
  referencia_id BIGINT UNSIGNED NULL,
  folio_referencia VARCHAR(50) NULL,
  motivo VARCHAR(255) NOT NULL,
  fecha_movimiento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_kardex_prod_sucursal (id_sucursal, id_producto, fecha_movimiento, id_movimiento),
  INDEX idx_mov_referencia (referencia_tipo, referencia_id),
  CONSTRAINT fk_mov_almacen FOREIGN KEY (id_almacen) REFERENCES almacen(id_almacen),
  CONSTRAINT fk_mov_lote FOREIGN KEY (id_lote) REFERENCES lote_inventario(id_lote),
  CONSTRAINT chk_mov_cantidad CHECK (cantidad > 0),
  CONSTRAINT chk_mov_existencia_nueva CHECK (existencia_nueva >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ajuste_merma_inventario (
  id_ajuste BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  id_almacen BIGINT UNSIGNED NOT NULL,
  id_producto BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  id_movimiento BIGINT UNSIGNED NOT NULL,
  tipo ENUM('INCREMENTO', 'DECREMENTO', 'MERMA') NOT NULL,
  cantidad DECIMAL(14,4) NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ajuste_almacen FOREIGN KEY (id_almacen) REFERENCES almacen(id_almacen),
  CONSTRAINT fk_ajuste_mov FOREIGN KEY (id_movimiento) REFERENCES movimiento_inventario(id_movimiento),
  CONSTRAINT chk_ajuste_cant CHECK (cantidad > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS traspaso_almacen (
  id_traspaso BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(30) NOT NULL UNIQUE,
  id_sucursal_origen BIGINT UNSIGNED NOT NULL,
  id_almacen_origen BIGINT UNSIGNED NOT NULL,
  id_sucursal_destino BIGINT UNSIGNED NOT NULL,
  id_almacen_destino BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  estado ENUM('PENDIENTE', 'COMPLETADO', 'CANCELADO') NOT NULL DEFAULT 'COMPLETADO',
  motivo VARCHAR(255) NOT NULL,
  fecha_traspaso DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_trasp_alm_orig FOREIGN KEY (id_almacen_origen) REFERENCES almacen(id_almacen),
  CONSTRAINT fk_trasp_alm_dest FOREIGN KEY (id_almacen_destino) REFERENCES almacen(id_almacen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conteo_fisico (
  id_conteo BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  id_almacen BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  estado ENUM('ABIERTO', 'APLICADO', 'CANCELADO') NOT NULL DEFAULT 'ABIERTO',
  observaciones VARCHAR(255) NULL,
  fecha_inicio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_cierre DATETIME NULL,
  CONSTRAINT fk_conteo_almacen FOREIGN KEY (id_almacen) REFERENCES almacen(id_almacen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orden_compra (
  id_orden_compra BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  folio VARCHAR(30) NOT NULL UNIQUE,
  id_sucursal BIGINT UNSIGNED NOT NULL,
  id_almacen_destino BIGINT UNSIGNED NOT NULL,
  id_proveedor BIGINT UNSIGNED NOT NULL,
  id_usuario_crea BIGINT UNSIGNED NOT NULL,
  id_usuario_recibe BIGINT UNSIGNED NULL,
  id_recomendacion_ia BIGINT UNSIGNED NULL,
  estado ENUM('BORRADOR', 'PENDIENTE', 'ENVIADA', 'RECIBIDA', 'CANCELADA') NOT NULL DEFAULT 'PENDIENTE',
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  impuestos DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  notas VARCHAR(500) NULL,
  motivo_cancelacion VARCHAR(255) NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_envio DATETIME NULL,
  fecha_entrega_estimada DATE NULL,
  fecha_recepcion DATETIME NULL,
  INDEX idx_oc_sucursal_estado (id_sucursal, estado, fecha_creacion),
  INDEX idx_oc_proveedor (id_proveedor, estado),
  CONSTRAINT fk_oc_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor),
  CONSTRAINT fk_oc_almacen FOREIGN KEY (id_almacen_destino) REFERENCES almacen(id_almacen),
  CONSTRAINT chk_oc_totales CHECK (subtotal >= 0 AND impuestos >= 0 AND total >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS detalle_orden_compra (
  id_detalle_oc BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_orden_compra BIGINT UNSIGNED NOT NULL,
  id_producto BIGINT UNSIGNED NOT NULL,
  codigo_proveedor VARCHAR(64) NULL,
  cantidad_solicitada DECIMAL(14,4) NOT NULL,
  cantidad_recibida DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  costo_unitario DECIMAL(12,4) NOT NULL,
  tasa_iva DECIMAL(5,4) NOT NULL DEFAULT 0.1600,
  subtotal DECIMAL(14,2) NOT NULL,
  impuesto DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(14,2) NOT NULL,
  UNIQUE KEY uk_oc_producto (id_orden_compra, id_producto),
  CONSTRAINT fk_det_oc FOREIGN KEY (id_orden_compra) REFERENCES orden_compra(id_orden_compra) ON DELETE CASCADE,
  CONSTRAINT chk_det_oc_cant CHECK (cantidad_solicitada > 0 AND cantidad_recibida >= 0),
  CONSTRAINT chk_det_oc_costo CHECK (costo_unitario >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pago_compra (
  id_pago_compra BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id_orden_compra BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  metodo_pago ENUM('EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'CHEQUE', 'CREDITO') NOT NULL,
  monto DECIMAL(14,2) NOT NULL,
  referencia VARCHAR(100) NULL,
  fecha_pago DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pago_oc FOREIGN KEY (id_orden_compra) REFERENCES orden_compra(id_orden_compra),
  CONSTRAINT chk_pago_oc_monto CHECK (monto > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
