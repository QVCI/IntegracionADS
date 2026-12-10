export function crearDb(pool) {
  const usar = c => async (sql, params) => (await c.execute(sql, params))[0];
  return {
    query: usar(pool),
    async tx(fn) {
      const c = await pool.getConnection();
      try {
        await c.beginTransaction();
        const out = await fn(usar(c));
        await c.commit();
        return out;
      } catch (e) { await c.rollback(); throw e; }
      finally { c.release(); }
    },
  };
}
