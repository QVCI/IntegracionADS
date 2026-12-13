const ERRORES_REINTENTABLES = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

export async function conTransaccion(pool, fn, { reintentos = 2 } = {}) {
  for (let intento = 0; ; intento += 1) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const resultado = await fn(conn);
      await conn.commit();
      return resultado;
    } catch (err) {
      try { await conn.rollback(); } catch { }
      if (intento < reintentos && ERRORES_REINTENTABLES.has(err?.code)) continue;
      throw err;
    } finally {
      conn.release();
    }
  }
}
