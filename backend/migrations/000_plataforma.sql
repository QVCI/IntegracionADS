-- PROPUESTA (no hay diccionario de datos). Se aplica antes de 001_caja.sql.
CREATE TABLE sucursal (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  activa BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE usuario (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  sucursal_id BIGINT NOT NULL,
  username VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  password_hash VARCHAR(200) NOT NULL,
  rol ENUM('ADMINISTRADOR','EMPLEADO') NOT NULL,
  estado ENUM('ACTIVO','BAJA') NOT NULL DEFAULT 'ACTIVO',
  FOREIGN KEY (sucursal_id) REFERENCES sucursal(id)
);
CREATE TABLE permiso_usuario (
  usuario_id BIGINT NOT NULL,
  permiso VARCHAR(60) NOT NULL,
  PRIMARY KEY (usuario_id, permiso),
  FOREIGN KEY (usuario_id) REFERENCES usuario(id)
);
CREATE TABLE sesion (
  token_hash CHAR(64) PRIMARY KEY,
  usuario_id BIGINT NOT NULL,
  expira_en DATETIME NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuario(id)
);
