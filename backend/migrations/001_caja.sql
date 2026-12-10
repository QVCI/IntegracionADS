-- PROPUESTA: validar contra el esquema canónico. Importes en centavos.
-- sucursal_id y usuario_id pertenecen al Agente 1.
CREATE TABLE caja (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  sucursal_id BIGINT NOT NULL,
  nombre VARCHAR(60) NOT NULL
);
CREATE TABLE turno (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  caja_id BIGINT NOT NULL,
  sucursal_id BIGINT NOT NULL,
  usuario_id BIGINT NOT NULL,
  fondo_inicial BIGINT NOT NULL CHECK (fondo_inicial >= 0),
  estado ENUM('ABIERTO','EN_CORTE','CERRADO') NOT NULL DEFAULT 'ABIERTO',
  abierto_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cerrado_en DATETIME NULL,
  caja_ocupada BIGINT AS (IF(estado='CERRADO', NULL, caja_id)) STORED,
  UNIQUE (caja_ocupada),
  FOREIGN KEY (caja_id) REFERENCES caja(id)
);
CREATE TABLE movimiento_efectivo (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  turno_id BIGINT NOT NULL,
  usuario_id BIGINT NOT NULL,
  tipo ENUM('ENTRADA','SALIDA') NOT NULL,
  importe BIGINT NOT NULL CHECK (importe > 0),
  motivo VARCHAR(255) NOT NULL,
  destinatario VARCHAR(120) NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (turno_id) REFERENCES turno(id)
);
CREATE TABLE corte_caja (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  turno_id BIGINT NOT NULL UNIQUE,
  usuario_id BIGINT NOT NULL,
  esperado BIGINT NOT NULL,
  contado BIGINT NOT NULL,
  diferencia BIGINT NOT NULL,
  resumen JSON NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (turno_id) REFERENCES turno(id)
);
