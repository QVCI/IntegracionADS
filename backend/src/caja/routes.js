import { Router } from 'express';

// requirePermiso(nombre) lo provee el Agente 1 y deja req.user = { id, sucursalId }
export function cajaRouter(service, requirePermiso) {
  const r = Router();
  r.post('/turnos', requirePermiso('caja.abrir'), async (req, res) =>
    res.status(201).json(await service.abrir(req.user, req.body)));
  r.post('/turnos/:id/movimientos', requirePermiso('caja.movimiento'), async (req, res) =>
    res.status(201).json(await service.registrarMovimiento(req.user, Number(req.params.id), req.body)));
  r.get('/turnos/:id/movimientos', requirePermiso('caja.movimiento'), async (req, res) =>
    res.json(await service.movimientos(req.user, Number(req.params.id))));
  r.post('/turnos/:id/corte', requirePermiso('caja.corte'), async (req, res) =>
    res.json(await service.cerrar(req.user, Number(req.params.id), req.body)));
  r.use((err, req, res, next) =>
    err.status ? res.status(err.status).json({ error: err.message }) : next(err));
  return r;
}
