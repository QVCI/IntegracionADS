CREATE TABLE configuracion (
  id TINYINT PRIMARY KEY, producto_comun_habilitado BOOLEAN NOT NULL DEFAULT TRUE, ofrecer_credito BOOLEAN NOT NULL DEFAULT TRUE,
  permitir_existencia_negativa BOOLEAN NOT NULL DEFAULT FALSE, bloquear_cobro_menor BOOLEAN NOT NULL DEFAULT TRUE,
  compras_habilitadas BOOLEAN NOT NULL DEFAULT TRUE);
INSERT INTO configuracion (id) VALUES (1);
