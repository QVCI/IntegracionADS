// Punto de entrada para que la app integrada importe el módulo y sus piezas.
export { ModuloVentas } from './App.jsx';
export { crearClienteApi, ApiError } from './api/clienteApi.js';
export { ApiContext, useApi } from './hooks/useApi.js';
export { PuntoVentaPage } from './pages/PuntoVentaPage.jsx';
export { SalesHistoryPage } from './pages/SalesHistoryPage.jsx';
export { CustomerAccountPage } from './pages/CustomerAccountPage.jsx';
export { CustomerForm } from './components/CustomerForm.jsx';
export { PaymentModal } from './components/PaymentModal.jsx';
