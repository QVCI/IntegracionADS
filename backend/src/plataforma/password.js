import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

export function hashear(password) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(password, sal, 64).toString('hex')}`;
}
export function verificar(password, guardado) {
  const [sal, hash] = guardado.split(':');
  return timingSafeEqual(scryptSync(password, Buffer.from(sal, 'hex'), 64), Buffer.from(hash, 'hex'));
}
