export class ErrorNegocio extends Error {
  constructor(mensaje, status = 400) { super(mensaje); this.status = status; }
}
const exigir = (ok, msg, status) => { if (!ok) throw new ErrorNegocio(msg, status); };
const centavos = (v, min = 0) => Number.isSafeInteger(v) && v >= min;

export function arqueo(fondo, movimientos, ventas, contado) {
  const suma = tipo => movimientos.filter(m => m.tipo === tipo).reduce((s, m) => s + Number(m.importe), 0);
  const entradas = suma('ENTRADA'), salidas = suma('SALIDA');
  const esperado = Number(fondo) + (ventas.pagos.EFECTIVO ?? 0) + ventas.abonosEfectivo
    - ventas.devolucionesEfectivo + entradas - salidas;
  return { entradas, salidas, esperado, contado, diferencia: contado - esperado };
}

// db: { query(sql, params), tx(fn) } · ventas: contrato del Agente 2
export function crearCajaService({ db, ventas }) {
  async function turnoDe(q, id, user, lock = '') {
    const [t] = await q('SELECT * FROM turno WHERE id=? AND sucursal_id=? ' + lock, [id, user.sucursalId]);
    exigir(t, 'Turno no encontrado', 404);
    return t;
  }
  return {
    async abrir(user, { cajaId, fondoInicial }) {
      exigir(centavos(fondoInicial), 'Fondo inicial inválido');
      const [caja] = await db.query('SELECT id FROM caja WHERE id=? AND sucursal_id=?', [cajaId, user.sucursalId]);
      exigir(caja, 'Caja no encontrada', 404);
      try {
        const r = await db.query('INSERT INTO turno (caja_id,sucursal_id,usuario_id,fondo_inicial) VALUES (?,?,?,?)',
          [cajaId, user.sucursalId, user.id, fondoInicial]);
        return { id: r.insertId };
      } catch (e) {
        exigir(e.code !== 'ER_DUP_ENTRY', 'La caja ya tiene un turno abierto', 409);
        throw e;
      }
    },
    registrarMovimiento(user, turnoId, { tipo, importe, motivo, pagoProveedor, destinatario }) {
      exigir(['ENTRADA', 'SALIDA'].includes(tipo), 'Tipo inválido');
      exigir(centavos(importe, 1), 'El importe debe ser mayor a cero');
      exigir(motivo?.trim(), 'El motivo es obligatorio');
      exigir(!pagoProveedor || destinatario?.trim(), 'Indica a quién se paga');
      return db.tx(async q => {
        const t = await turnoDe(q, turnoId, user, 'FOR UPDATE');
        exigir(t.estado === 'ABIERTO', 'El turno no está abierto', 409);
        const r = await q('INSERT INTO movimiento_efectivo (turno_id,usuario_id,tipo,importe,motivo,destinatario) VALUES (?,?,?,?,?,?)',
          [turnoId, user.id, tipo, importe, motivo.trim(), destinatario?.trim() ?? null]);
        return { id: r.insertId };
      });
    },
    async movimientos(user, turnoId) {
      await turnoDe(db.query, turnoId, user);
      return db.query('SELECT * FROM movimiento_efectivo WHERE turno_id=? ORDER BY id', [turnoId]);
    },
    async cerrar(user, turnoId, { contado }) {
      exigir(centavos(contado), 'Efectivo contado inválido');
      const turno = await db.tx(async q => {
        const t = await turnoDe(q, turnoId, user, 'FOR UPDATE');
        exigir(t.estado === 'ABIERTO', 'El turno no está abierto', 409);
        await q("UPDATE turno SET estado='EN_CORTE' WHERE id=?", [turnoId]);
        return t;
      });
      try {
        const v = await ventas.resumenTurno(turnoId);
        exigir(v.operacionesPendientes === 0, 'Hay operaciones pendientes en el turno', 409);
        return await db.tx(async q => {
          const movs = await q('SELECT tipo,importe FROM movimiento_efectivo WHERE turno_id=?', [turnoId]);
          const corte = { ...arqueo(turno.fondo_inicial, movs, v, contado),
            ventasTotal: v.ventasTotal, ganancia: v.ventasTotal - v.costoTotal, ventas: v };
          await q('INSERT INTO corte_caja (turno_id,usuario_id,esperado,contado,diferencia,resumen) VALUES (?,?,?,?,?,?)',
            [turnoId, user.id, corte.esperado, contado, corte.diferencia, JSON.stringify(corte)]);
          await q("UPDATE turno SET estado='CERRADO', cerrado_en=NOW() WHERE id=?", [turnoId]);
          return corte;
        });
      } catch (e) {
        await db.query("UPDATE turno SET estado='ABIERTO' WHERE id=?", [turnoId]);
        throw e;
      }
    },
  };
}
