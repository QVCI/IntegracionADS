import { useMemo, useState } from 'react';
import { ApiContext } from './hooks/useApi.js';
import { crearClienteApi } from './api/clienteApi.js';
import { PuntoVentaPage } from './pages/PuntoVentaPage.jsx';
import { SalesHistoryPage } from './pages/SalesHistoryPage.jsx';
import { CustomerAccountPage } from './pages/CustomerAccountPage.jsx';

/**
 * Raíz del módulo. En el sistema integrado, `usuario` y `getToken` vienen de la sesión del Agente 1
 * y las páginas se registran en su enrutador. Aquí se incluye un selector simple para desarrollo.
 */
export function ModuloVentas({ usuario, getToken, baseUrl = '/api' }) {
  const api = useMemo(() => crearClienteApi({ baseUrl, getToken }), [baseUrl, getToken]);
  const [pagina, setPagina] = useState('pos');
  const contexto = useMemo(() => ({ api, usuario }), [api, usuario]);
  return (
    <ApiContext.Provider value={contexto}>
      <nav className="nav">
        <strong>AbarroTec</strong>
        <button type="button" className={pagina === 'pos' ? 'activo' : ''} onClick={() => setPagina('pos')}>Ventas</button>
        <button type="button" className={pagina === 'historial' ? 'activo' : ''} onClick={() => setPagina('historial')}>Historial</button>
        <button type="button" className={pagina === 'clientes' ? 'activo' : ''} onClick={() => setPagina('clientes')}>Clientes y créditos</button>
        <span className="usuario">{usuario.nombre}</span>
      </nav>
      <main>
        {pagina === 'pos' && <PuntoVentaPage />}
        {pagina === 'historial' && <SalesHistoryPage />}
        {pagina === 'clientes' && <CustomerAccountPage />}
      </main>
    </ApiContext.Provider>
  );
}

/** Solo desarrollo: sesión simulada con el token del stub del backend (Bearer dev:<id>). */
export default function AppDesarrollo() {
  const usuario = { idUsuario: 2, nombre: 'Cajero de prueba', rol: 'CAJERO',
    permisos: ['cobrar', 'cobrar_credito', 'eliminar_articulos', 'clientes', 'historial_ventas', 'cancelar_devolver', 'mayoreo', 'producto_comun'] };
  const getToken = useMemo(() => () => `dev:${usuario.idUsuario}`, [usuario.idUsuario]);
  return <ModuloVentas usuario={usuario} getToken={getToken} />;
}
