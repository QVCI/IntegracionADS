import express from 'express';
import { crearAuth } from './plataforma/auth.js';
import { plataformaRouter } from './plataforma/routes.js';

export function crearApp(db) {
  const app = express(), auth = crearAuth(db);
  app.use(express.json());
  app.use('/api', plataformaRouter(db, auth));
  return app;
}
