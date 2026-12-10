/**
 * Folio consecutivo único por sucursal (RN6). Debe llamarse dentro de la transacción de cobro.
 * Una sola sentencia toma el bloqueo exclusivo del renglón (sin pasar por un bloqueo compartido,
 * que provocaría interbloqueos entre cajas) y lo mantiene hasta commit/rollback: dos cajas de la
 * misma sucursal no pueden obtener el mismo folio y un cobro revertido no deja huecos.
 */
export const folioRepository = {
  async siguiente(conn, idSucursal) {
    await conn.execute(
      `INSERT INTO folio_venta_sucursal (id_sucursal, ultimo_folio) VALUES (?, LAST_INSERT_ID(1))
       ON DUPLICATE KEY UPDATE ultimo_folio = LAST_INSERT_ID(ultimo_folio + 1)`,
      [idSucursal],
    );
    const [[fila]] = await conn.query('SELECT LAST_INSERT_ID() AS folio');
    return Number(fila.folio);
  },
};
