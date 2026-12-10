-- SOLO DESARROLLO/PRUEBAS: versión mínima de tablas de los agentes 1, 3 y 4 para ejecutar el
-- módulo de Ventas de forma aislada. En el sistema integrado las aportan esos agentes.
CREATE TABLE sucursal (id_sucursal INT PRIMARY KEY, nombre VARCHAR(100) NOT NULL);
CREATE TABLE caja (id_caja INT PRIMARY KEY, nombre_caja VARCHAR(50) NOT NULL);
CREATE TABLE usuario (
  id_usuario INT PRIMARY KEY, nombre VARCHAR(100) NOT NULL,
  rol ENUM('ADMINISTRADOR','CAJERO') NOT NULL, id_sucursal INT NOT NULL, id_caja INT NULL,
  permisos VARCHAR(500) NOT NULL DEFAULT '', activo BOOLEAN NOT NULL DEFAULT TRUE);
CREATE TABLE departamento (id_departamento INT PRIMARY KEY, nombre VARCHAR(80) NOT NULL);
CREATE TABLE producto (
  id_producto INT PRIMARY KEY, codigo_barras VARCHAR(50) NOT NULL UNIQUE, descripcion VARCHAR(150) NOT NULL,
  tipo_venta ENUM('UNIDAD','GRANEL','PAQUETE') NOT NULL DEFAULT 'UNIDAD',
  precio_costo DECIMAL(10,2) NOT NULL, precio_venta DECIMAL(10,2) NOT NULL, precio_mayoreo DECIMAL(10,2) NOT NULL DEFAULT 0,
  tasa_iva DECIMAL(5,2) NOT NULL DEFAULT 16, id_departamento INT NULL, usa_inventario BOOLEAN NOT NULL DEFAULT TRUE,
  activo BOOLEAN NOT NULL DEFAULT TRUE);
CREATE TABLE forma_pago (
  id_forma_pago INT PRIMARY KEY, nombre VARCHAR(40) NOT NULL UNIQUE, habilitada BOOLEAN NOT NULL DEFAULT TRUE,
  comision_pct DECIMAL(5,2) NOT NULL DEFAULT 0);
CREATE TABLE turno (
  id_turno INT AUTO_INCREMENT PRIMARY KEY, id_usuario INT NOT NULL, id_caja INT NULL, id_sucursal INT NOT NULL,
  estado ENUM('ABIERTO','CERRADO') NOT NULL DEFAULT 'ABIERTO', fecha_apertura DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE stub_existencia (
  id_producto INT NOT NULL, id_sucursal INT NOT NULL, existencia DECIMAL(10,3) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_producto, id_sucursal));
CREATE TABLE stub_movimiento_inventario (
  id INT AUTO_INCREMENT PRIMARY KEY, id_producto INT NOT NULL, id_sucursal INT NOT NULL,
  tipo VARCHAR(20) NOT NULL, cantidad DECIMAL(10,3) NOT NULL, id_venta INT NULL, id_devolucion INT NULL,
  id_usuario INT NOT NULL, fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
