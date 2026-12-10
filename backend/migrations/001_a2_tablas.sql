-- AbarroTec · Agente 2 · Ventas, Clientes y Créditos
-- Migración 001: tablas propias del módulo (MySQL 8.0, InnoDB, utf8mb4).
-- No crea ni altera tablas de otros agentes (usuario, sucursal, producto, forma_pago, turno, inventario).
-- Las FK hacia esas tablas están en 003_a2_fk_compartidas.sql (opcional).

CREATE TABLE IF NOT EXISTS cliente (
  id_cliente                  INT AUTO_INCREMENT PRIMARY KEY,
  nombres                     VARCHAR(100) NOT NULL,
  apellidos                   VARCHAR(100) NULL,
  telefono                    VARCHAR(20)  NULL,
  correo_electronico          VARCHAR(150) NULL,
  domicilio1                  VARCHAR(150) NULL,
  domicilio2                  VARCHAR(150) NULL,
  colonia                     VARCHAR(80)  NULL,
  municipio                   VARCHAR(80)  NULL,
  estado_geografico           VARCHAR(60)  NULL,
  codigo_postal               CHAR(5)      NULL,
  notas                       VARCHAR(255) NULL,
  tiene_credito_autorizado    BOOLEAN NOT NULL DEFAULT FALSE,
  limite_credito              DECIMAL(10,2) NOT NULL DEFAULT 0,
  saldo_actual                DECIMAL(10,2) NOT NULL DEFAULT 0,
  fecha_ultimo_pago           DATETIME NULL,
  id_usuario_registro         INT NOT NULL,
  fecha_registro              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  activo                      BOOLEAN NOT NULL DEFAULT TRUE,
  INDEX idx_cliente_nombre (nombres, apellidos),
  INDEX idx_cliente_telefono (telefono),
  CONSTRAINT chk_cliente_cp     CHECK (codigo_postal IS NULL OR codigo_postal REGEXP '^[0-9]{5}$'),
  CONSTRAINT chk_cliente_limite CHECK (limite_credito >= 0),
  CONSTRAINT chk_cliente_saldo  CHECK (saldo_actual >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Autorizaciones, revocaciones y cambios de límite (trazabilidad RNF18).
CREATE TABLE IF NOT EXISTS historial_credito_cliente (
  id_historial        INT AUTO_INCREMENT PRIMARY KEY,
  id_cliente          INT NOT NULL,
  id_usuario          INT NOT NULL,
  fecha_hora          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  autorizado_anterior BOOLEAN NOT NULL,
  autorizado_nuevo    BOOLEAN NOT NULL,
  limite_anterior     DECIMAL(10,2) NOT NULL,
  limite_nuevo        DECIMAL(10,2) NOT NULL,
  motivo              VARCHAR(255) NULL,
  CONSTRAINT fk_hcc_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
  INDEX idx_hcc_cliente (id_cliente, fecha_hora)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Ticket (estado PENDIENTE) y venta cobrada (COMPLETADA/CANCELADA) comparten tabla:
-- el ticket se convierte en venta al cobrarse y solo entonces recibe folio (RN6).
CREATE TABLE IF NOT EXISTS venta (
  id_venta               INT AUTO_INCREMENT PRIMARY KEY,
  id_sucursal            INT NOT NULL,
  id_caja                INT NULL,
  id_usuario             INT NOT NULL,                 -- quien abrió el ticket
  id_usuario_cobro       INT NULL,                     -- quien cobró (RNF18)
  id_turno               INT NULL,                     -- turno del cobro (RN13)
  id_cliente             INT NULL,                     -- NULL = venta de mostrador (RN8)
  folio                  INT NULL,                     -- consecutivo por sucursal al cobrar (RN6)
  nombre_ticket          VARCHAR(60) NULL,             -- ticket pendiente con nombre (F6)
  tipo_precio            ENUM('MENUDEO','MAYOREO') NOT NULL DEFAULT 'MENUDEO',
  estado                 ENUM('PENDIENTE','COMPLETADA','CANCELADA') NOT NULL DEFAULT 'PENDIENTE',
  es_credito             BOOLEAN NOT NULL DEFAULT FALSE,
  subtotal               DECIMAL(12,2) NOT NULL DEFAULT 0,
  impuestos              DECIMAL(12,2) NOT NULL DEFAULT 0,
  total                  DECIMAL(12,2) NOT NULL DEFAULT 0,
  ganancia               DECIMAL(12,2) NOT NULL DEFAULT 0,
  monto_credito          DECIMAL(12,2) NOT NULL DEFAULT 0,
  cambio                 DECIMAL(12,2) NOT NULL DEFAULT 0,
  notas                  VARCHAR(255) NULL,
  fecha_hora             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_hora_cobro       DATETIME NULL,
  motivo_cancelacion     VARCHAR(255) NULL,
  id_usuario_cancelacion INT NULL,
  fecha_cancelacion      DATETIME NULL,
  version                INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_venta_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
  UNIQUE KEY uq_venta_sucursal_folio (id_sucursal, folio),
  INDEX idx_venta_tickets (estado, id_sucursal, id_usuario),
  INDEX idx_venta_cobro (estado, fecha_hora_cobro),
  INDEX idx_venta_turno (id_turno),
  CONSTRAINT chk_venta_montos   CHECK (subtotal >= 0 AND impuestos >= 0 AND total >= 0 AND cambio >= 0
                                       AND monto_credito >= 0 AND monto_credito <= total),
  CONSTRAINT chk_venta_cobrada  CHECK (estado = 'PENDIENTE'
                                       OR (folio IS NOT NULL AND fecha_hora_cobro IS NOT NULL
                                           AND id_turno IS NOT NULL AND id_usuario_cobro IS NOT NULL)),
  CONSTRAINT chk_venta_pendiente CHECK (estado <> 'PENDIENTE' OR folio IS NULL),
  CONSTRAINT chk_venta_cancelada CHECK (estado <> 'CANCELADA'
                                       OR (motivo_cancelacion IS NOT NULL AND id_usuario_cancelacion IS NOT NULL
                                           AND fecha_cancelacion IS NOT NULL)),
  CONSTRAINT chk_venta_credito  CHECK (es_credito = FALSE OR id_cliente IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS detalle_venta (
  id_detalle_venta   INT AUTO_INCREMENT PRIMARY KEY,
  id_venta           INT NOT NULL,
  id_producto        INT NULL,                -- NULL = Producto Común (RN4)
  codigo_barras      VARCHAR(50) NULL,
  descripcion        VARCHAR(200) NOT NULL,
  id_departamento    INT NULL,
  usa_inventario     BOOLEAN NOT NULL DEFAULT TRUE,
  es_producto_comun  BOOLEAN NOT NULL DEFAULT FALSE,
  cantidad           DECIMAL(10,3) NOT NULL,
  precio_unitario    DECIMAL(10,2) NOT NULL,  -- precio aplicado (menudeo o mayoreo)
  costo_unitario     DECIMAL(10,2) NOT NULL DEFAULT 0,
  tasa_iva           DECIMAL(5,2)  NOT NULL DEFAULT 16.00,
  importe            DECIMAL(12,2) NOT NULL,  -- cantidad × precio_unitario
  cantidad_devuelta  DECIMAL(10,3) NOT NULL DEFAULT 0,
  fecha_hora         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dv_venta FOREIGN KEY (id_venta) REFERENCES venta(id_venta) ON DELETE CASCADE,
  INDEX idx_dv_venta (id_venta),
  INDEX idx_dv_producto (id_producto),
  CONSTRAINT chk_dv_cantidad CHECK (cantidad > 0),
  CONSTRAINT chk_dv_devuelta CHECK (cantidad_devuelta >= 0 AND cantidad_devuelta <= cantidad),
  CONSTRAINT chk_dv_montos   CHECK (precio_unitario >= 0 AND costo_unitario >= 0 AND importe >= 0),
  CONSTRAINT chk_dv_iva      CHECK (tasa_iva BETWEEN 0 AND 100),
  CONSTRAINT chk_dv_comun    CHECK (es_producto_comun = FALSE OR (id_producto IS NULL AND usa_inventario = FALSE)),
  CONSTRAINT chk_dv_producto CHECK (es_producto_comun = TRUE OR id_producto IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cada componente de un pago (pago mixto = varios renglones, RN12).
CREATE TABLE IF NOT EXISTS pago_venta (
  id_pago_venta     INT AUTO_INCREMENT PRIMARY KEY,
  id_venta          INT NOT NULL,
  id_forma_pago     INT NOT NULL,
  forma_pago_nombre VARCHAR(40) NOT NULL,     -- copia histórica del nombre
  tipo              ENUM('EFECTIVO','TARJETA','TRANSFERENCIA','CREDITO','OTRO') NOT NULL,
  monto             DECIMAL(12,2) NOT NULL,   -- aplicado a la venta
  monto_recibido    DECIMAL(12,2) NOT NULL,   -- entregado por el cliente
  cambio            DECIMAL(12,2) NOT NULL DEFAULT 0,
  comision          DECIMAL(10,2) NOT NULL DEFAULT 0,
  referencia        VARCHAR(50) NULL,         -- aprobación de terminal / transferencia
  id_turno          INT NOT NULL,
  fecha_hora        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pv_venta FOREIGN KEY (id_venta) REFERENCES venta(id_venta),
  INDEX idx_pv_venta (id_venta),
  INDEX idx_pv_turno (id_turno, tipo),
  CONSTRAINT chk_pv_monto  CHECK (monto > 0 AND comision >= 0 AND cambio >= 0),
  CONSTRAINT chk_pv_cambio CHECK (monto_recibido = monto + cambio),
  CONSTRAINT chk_pv_cambio_efectivo CHECK (cambio = 0 OR tipo = 'EFECTIVO')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS abono (
  id_abono          INT AUTO_INCREMENT PRIMARY KEY,
  id_cliente        INT NOT NULL,
  id_sucursal       INT NOT NULL,
  id_turno          INT NOT NULL,
  id_usuario        INT NOT NULL,
  id_caja           INT NULL,
  id_forma_pago     INT NOT NULL,
  forma_pago_nombre VARCHAR(40) NOT NULL,
  tipo_forma_pago   ENUM('EFECTIVO','TARJETA','TRANSFERENCIA','CREDITO','OTRO') NOT NULL,
  monto             DECIMAL(10,2) NOT NULL,
  monto_recibido    DECIMAL(10,2) NOT NULL,
  cambio            DECIMAL(10,2) NOT NULL DEFAULT 0,
  referencia        VARCHAR(50) NULL,
  saldo_anterior    DECIMAL(10,2) NOT NULL,
  saldo_nuevo       DECIMAL(10,2) NOT NULL,
  fecha_abono       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_abono_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
  INDEX idx_abono_cliente_fecha (id_cliente, fecha_abono),
  INDEX idx_abono_turno (id_turno),
  CONSTRAINT chk_abono_monto  CHECK (monto > 0),
  CONSTRAINT chk_abono_recibido CHECK (monto_recibido = monto + cambio AND cambio >= 0),
  CONSTRAINT chk_abono_saldos CHECK (saldo_anterior >= 0 AND saldo_nuevo >= 0
                                     AND saldo_nuevo = saldo_anterior - monto),
  CONSTRAINT chk_abono_tipo   CHECK (tipo_forma_pago <> 'CREDITO')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cancelaciones y devoluciones (CU6, RN13). Una cancelación es una devolución total con tipo CANCELACION.
CREATE TABLE IF NOT EXISTS devolucion (
  id_devolucion            INT AUTO_INCREMENT PRIMARY KEY,
  id_venta                 INT NOT NULL,
  tipo                     ENUM('DEVOLUCION','CANCELACION') NOT NULL,
  id_sucursal              INT NOT NULL,
  id_turno                 INT NOT NULL,        -- turno en que se registró (ajusta ese corte)
  id_usuario               INT NOT NULL,
  fecha_hora               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  motivo                   VARCHAR(255) NOT NULL,
  monto                    DECIMAL(12,2) NOT NULL,
  costo_devuelto           DECIMAL(12,2) NOT NULL DEFAULT 0,
  monto_reembolso_efectivo DECIMAL(12,2) NOT NULL DEFAULT 0,
  monto_ajuste_credito     DECIMAL(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_dev_venta FOREIGN KEY (id_venta) REFERENCES venta(id_venta),
  INDEX idx_dev_turno (id_turno),
  INDEX idx_dev_fecha (fecha_hora),
  CONSTRAINT chk_dev_motivo CHECK (CHAR_LENGTH(TRIM(motivo)) > 0),
  CONSTRAINT chk_dev_montos CHECK (monto >= 0 AND costo_devuelto >= 0 AND monto_reembolso_efectivo >= 0
                                   AND monto_ajuste_credito >= 0
                                   AND monto = monto_reembolso_efectivo + monto_ajuste_credito)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS detalle_devolucion (
  id_detalle_devolucion INT AUTO_INCREMENT PRIMARY KEY,
  id_devolucion         INT NOT NULL,
  id_detalle_venta      INT NOT NULL,
  id_producto           INT NULL,
  cantidad              DECIMAL(10,3) NOT NULL,
  precio_unitario       DECIMAL(10,2) NOT NULL,
  costo_unitario        DECIMAL(10,2) NOT NULL DEFAULT 0,
  importe               DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_dd_devolucion FOREIGN KEY (id_devolucion) REFERENCES devolucion(id_devolucion),
  CONSTRAINT fk_dd_detalle FOREIGN KEY (id_detalle_venta) REFERENCES detalle_venta(id_detalle_venta),
  CONSTRAINT chk_dd_cantidad CHECK (cantidad > 0 AND importe >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Libro de movimientos de crédito: base del estado de cuenta (CU8, RF14).
CREATE TABLE IF NOT EXISTS movimiento_credito (
  id_movimiento_credito INT AUTO_INCREMENT PRIMARY KEY,
  id_cliente            INT NOT NULL,
  tipo                  ENUM('CARGO_VENTA','ABONO','CANCELACION_VENTA','DEVOLUCION') NOT NULL,
  cargo                 DECIMAL(12,2) NOT NULL DEFAULT 0,
  abono                 DECIMAL(12,2) NOT NULL DEFAULT 0,
  saldo_anterior        DECIMAL(12,2) NOT NULL,
  saldo_nuevo           DECIMAL(12,2) NOT NULL,
  id_venta              INT NULL,
  id_abono              INT NULL,
  id_devolucion         INT NULL,
  id_usuario            INT NOT NULL,
  id_turno              INT NULL,
  fecha_hora            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mc_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
  CONSTRAINT fk_mc_venta FOREIGN KEY (id_venta) REFERENCES venta(id_venta),
  CONSTRAINT fk_mc_abono FOREIGN KEY (id_abono) REFERENCES abono(id_abono),
  CONSTRAINT fk_mc_devolucion FOREIGN KEY (id_devolucion) REFERENCES devolucion(id_devolucion),
  INDEX idx_mc_cliente (id_cliente, fecha_hora),
  CONSTRAINT chk_mc_montos CHECK (cargo >= 0 AND abono >= 0 AND (cargo = 0 OR abono = 0)
                                  AND saldo_nuevo = saldo_anterior + cargo - abono AND saldo_nuevo >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Folio consecutivo por sucursal (RN6). Se bloquea con FOR UPDATE dentro de la transacción de cobro.
CREATE TABLE IF NOT EXISTS folio_venta_sucursal (
  id_sucursal  INT PRIMARY KEY,
  ultimo_folio INT NOT NULL DEFAULT 0,
  CONSTRAINT chk_folio CHECK (ultimo_folio >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
