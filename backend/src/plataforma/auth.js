import { randomBytes, createHash } from 'node:crypto';
import { verificar } from './password.js';

const sha = t => createHash('sha256').update(t).digest('hex');
const bearer = req => req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];

export function crearAuth(db) {
  return {
    async login({ username, password } = {}) {
      if (typeof username !== 'string' || typeof password !== 'string') return null;
      const [u] = await db.query("SELECT id,password_hash FROM usuario WHERE username=? AND estado='ACTIVO'", [username]);
      if (!u || !verificar(password, u.password_hash)) return null;
      const token = randomBytes(32).toString('hex');
      await db.query('INSERT INTO sesion VALUES (?,?,NOW() + INTERVAL 8 HOUR)', [sha(token), u.id]);
      return { token };
    },
    logout: req => db.query('DELETE FROM sesion WHERE token_hash=?', [sha(bearer(req))]),
    // Sin nombre de permiso solo exige sesión; 'admin' exige el rol
    requirePermiso: permiso => async (req, res, next) => {
      const token = bearer(req);
      const [u] = token ? await db.query(
        `SELECT u.id, u.sucursal_id, u.rol FROM sesion s JOIN usuario u ON u.id=s.usuario_id
         WHERE s.token_hash=? AND s.expira_en>NOW() AND u.estado='ACTIVO'`, [sha(token)]) : [];
      if (!u) return res.status(401).json({ error: 'Sesión no válida' });
      if (permiso && u.rol !== 'ADMINISTRADOR') {
        const [p] = await db.query('SELECT 1 FROM permiso_usuario WHERE usuario_id=? AND permiso=?', [u.id, permiso]);
        if (!p) return res.status(403).json({ error: 'No tienes permiso para esta acción' });
      }
      req.user = { id: u.id, sucursalId: u.sucursal_id, rol: u.rol };
      next();
    },
  };
}
