import { Router } from 'express';
import { hashear } from './password.js';

const ROLES = ['ADMINISTRADOR', 'EMPLEADO'];
const texto = v => typeof v === 'string' && v.trim() !== '';

// RN24: devuelve qué campos faltan para marcarlos en la interfaz
function validar(b, conPassword) {
  const campos = ['username', 'nombre'].filter(c => !texto(b[c]));
  if (!ROLES.includes(b.rol)) campos.push('rol');
  if (!Number.isInteger(b.sucursalId)) campos.push('sucursalId');
  if ((conPassword || b.password !== undefined) && !(texto(b.password) && b.password.length >= 8)) campos.push('password');
  if (!Array.isArray(b.permisos ?? []) || !(b.permisos ?? []).every(texto)) campos.push('permisos');
  return campos;
}

export function plataformaRouter(db, auth) {
  const r = Router(), admin = auth.requirePermiso('admin');
  const permisos = async (q, id, lista = []) => {
    await q('DELETE FROM permiso_usuario WHERE usuario_id=?', [id]);
    for (const p of new Set(lista)) await q('INSERT INTO permiso_usuario VALUES (?,?)', [id, p]);
  };

  r.post('/auth/login', async (req, res) => {
    const s = await auth.login(req.body);
    s ? res.json(s) : res.status(401).json({ error: 'Credenciales inválidas' });
  });
  r.post('/auth/logout', auth.requirePermiso(), async (req, res) => { await auth.logout(req); res.sendStatus(204); });

  r.get('/usuarios', admin, async (req, res) =>
    res.json(await db.query(`SELECT u.id,u.sucursal_id,u.username,u.nombre,u.rol,u.estado,
      (SELECT JSON_ARRAYAGG(p.permiso) FROM permiso_usuario p WHERE p.usuario_id=u.id) AS permisos FROM usuario u`)));
  r.post('/usuarios', admin, async (req, res) => {
    const b = req.body ?? {}, campos = validar(b, true);
    if (campos.length) return res.status(400).json({ campos });
    const id = await db.tx(async q => {
      const x = await q('INSERT INTO usuario (sucursal_id,username,nombre,password_hash,rol) VALUES (?,?,?,?,?)',
        [b.sucursalId, b.username, b.nombre, hashear(b.password), b.rol]);
      await permisos(q, x.insertId, b.permisos);
      return x.insertId;
    });
    res.status(201).json({ id });
  });
  r.put('/usuarios/:id', admin, async (req, res) => {
    const b = req.body ?? {}, id = Number(req.params.id), campos = validar(b, false);
    if (campos.length) return res.status(400).json({ campos });
    if (id === req.user.id && b.rol !== 'ADMINISTRADOR') return res.status(409).json({ error: 'No puedes quitarte el rol' });
    const existe = await db.tx(async q => {
      const x = await q('UPDATE usuario SET sucursal_id=?,username=?,nombre=?,rol=?,password_hash=COALESCE(?,password_hash) WHERE id=?',
        [b.sucursalId, b.username, b.nombre, b.rol, b.password ? hashear(b.password) : null, id]);
      if (x.affectedRows) await permisos(q, id, b.permisos);
      return x.affectedRows > 0;
    });
    res.sendStatus(existe ? 204 : 404);
  });
  r.delete('/usuarios/:id', admin, async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) return res.status(409).json({ error: 'No puedes darte de baja' });
    const x = await db.query("UPDATE usuario SET estado='BAJA' WHERE id=?", [id]);
    res.sendStatus(x.affectedRows ? 204 : 404);
  });
  r.use((e, req, res, next) =>
    e.code === 'ER_DUP_ENTRY' ? res.status(409).json({ error: 'El usuario ya existe' }) : next(e));
  return r;
}
