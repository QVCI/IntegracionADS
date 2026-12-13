import { Component, useEffect, useMemo, useState } from 'react';
import { ApiContext } from './hooks/useApi.js';
import { crearClienteApi } from './api/clienteApi.js';
import { crearApiA3 } from './api/clienteHttp.js';
import { PuntoVentaPage } from './pages/PuntoVentaPage.jsx';
import { SalesHistoryPage } from './pages/SalesHistoryPage.jsx';
import { CustomerAccountPage } from './pages/CustomerAccountPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { KardexPage } from './pages/KardexPage.jsx';
import { LowStockProductsPage } from './pages/LowStockProductsPage.jsx';
import { SupplierPage } from './pages/SupplierPage.jsx';
import { PurchaseOrderPage } from './pages/PurchaseOrderPage.jsx';
import { GoodsReceiptPage } from './pages/GoodsReceiptPage.jsx';
import { http, CajaPage, ProductosPage, UsuariosPage, ReportesPage, AsociarProducto, ComprasIaPage, FacturacionPage, ConfiguracionPage } from './pages/Extras.jsx';

const getToken = () => sessionStorage.getItem('token');

class Limite extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidUpdate(prev) { if (prev.pagina !== this.props.pagina && this.state.error) this.setState({ error: null }); }
  render() {
    return this.state.error
      ? <p style={{ color: 'crimson' }}>Ocurrió un error en esta pantalla: {String(this.state.error.message ?? this.state.error)}</p>
      : this.props.children;
  }
}

function ProveedoresModulo({ api }) {
  const [version, setVersion] = useState(0);
  return <><SupplierPage api={api} onCambio={() => setVersion((v) => v + 1)} /><AsociarProducto version={version} /></>;
}

export function ModuloVentas({ usuario, salir }) {
  const [pagina, setPagina] = useState('Ventas');
  const [producto, setProducto] = useState(null);
  const contexto = useMemo(() => ({ api: crearClienteApi({ getToken }), usuario }), [usuario]);
  const api = useMemo(() => crearApiA3(getToken), []);
  const admin = usuario.rol === 'ADMINISTRADOR';
  const paginas = {
    Ventas: <PuntoVentaPage />,
    Caja: <CajaPage admin={admin} />,
    Facturación: <FacturacionPage />,
    Historial: <SalesHistoryPage />,
    Clientes: <CustomerAccountPage />,
    ...(admin && {
      Inventario: <InventoryPage api={api} onNavigateKardex={p => { setProducto(p?.idProducto ?? p); setPagina('Kardex'); }} />,
      Kardex: <KardexPage api={api} idProducto={producto} />,
      'Bajo stock': <LowStockProductsPage api={api} onCrearOrden={() => setPagina('Compras')} />,
      Productos: <ProductosPage />,
      Proveedores: <ProveedoresModulo api={api} />,
      Compras: <PurchaseOrderPage api={api} />,
      Recepción: <GoodsReceiptPage api={api} />,
      'Compras IA': <ComprasIaPage />,
      Reportes: <ReportesPage />,
      Configuración: <ConfiguracionPage />,
      Usuarios: <UsuariosPage sucursalId={usuario.idSucursal} />,
    }),
  };
  return (
    <ApiContext.Provider value={contexto}>
      <nav className="nav" style={{ flexWrap: 'wrap' }}>
        <strong>AbarroTec</strong>
        {Object.keys(paginas).map(n =>
          <button key={n} type="button" className={pagina === n ? 'activo' : ''} onClick={() => setPagina(n)}>{n}</button>)}
        <span className="usuario">{usuario.nombre}</span>
        <button type="button" onClick={salir}>Salir</button>
      </nav>
      <main><Limite pagina={pagina}>{paginas[pagina]}</Limite></main>
    </ApiContext.Provider>
  );
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [error, setError] = useState('');
  const cargar = () => http('/auth/me').then(setUsuario);
  useEffect(() => { if (getToken()) cargar().catch(() => sessionStorage.clear()); }, []);

  if (usuario) return <ModuloVentas usuario={usuario} salir={async () => {
    await http('/auth/logout', {}).catch(() => {});
    sessionStorage.clear();
    setUsuario(null);
  }} />;

  const entrar = async e => {
    e.preventDefault();
    const { username, password } = e.target;
    try {
      const { token } = await http('/auth/login', { username: username.value, password: password.value });
      sessionStorage.setItem('token', token);
      await cargar();
    } catch (err) { setError(err.message); }
  };
  return (
    <main>
      <h1>AbarroTec</h1>
      <form onSubmit={entrar}>
        <input name="username" placeholder="Usuario" required /> <input name="password" type="password" placeholder="Contraseña" required />{' '}
        <button>Entrar</button>
        <p>{error}</p>
      </form>
    </main>
  );
}
