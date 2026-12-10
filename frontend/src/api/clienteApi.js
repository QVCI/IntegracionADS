/**
 * Cliente HTTP del módulo de Ventas. `getToken` lo aporta la sesión del Agente 1.
 * Los errores llegan como ApiError con el `codigo` del backend (docs/API en README §5).
 */
export class ApiError extends Error {
  constructor({ codigo, mensaje, detalles }, status) {
    super(mensaje); this.codigo = codigo; this.detalles = detalles; this.status = status;
  }
}

export function crearClienteApi({ baseUrl = '/api', getToken }) {
  async function pedir(metodo, ruta, cuerpo) {
    const resp = await fetch(`${baseUrl}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const datos = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new ApiError(datos.error ?? { codigo: 'ERROR_RED', mensaje: 'No se pudo contactar al servidor' }, resp.status);
    return datos;
  }
  const qs = (o) => {
    const p = new URLSearchParams(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== '' && v !== null));
    return p.toString() ? `?${p}` : '';
  };

  return {
    // Punto de venta
    listarTickets: () => pedir('GET', '/ventas/tickets').then((r) => r.tickets),
    crearTicket: (nombreTicket) => pedir('POST', '/ventas/tickets', nombreTicket ? { nombreTicket } : {}),
    actualizarTicket: (id, cambios) => pedir('PATCH', `/ventas/tickets/${id}`, cambios),
    descartarTicket: (id) => pedir('DELETE', `/ventas/tickets/${id}`).then((r) => r.tickets),
    agregarArticulo: (id, articulo) => pedir('POST', `/ventas/tickets/${id}/articulos`, articulo),
    modificarCantidad: (id, idDetalle, cantidad) => pedir('PATCH', `/ventas/tickets/${id}/articulos/${idDetalle}`, { cantidad }),
    eliminarArticulo: (id, idDetalle) => pedir('DELETE', `/ventas/tickets/${id}/articulos/${idDetalle}`),
    buscarProductos: (q) => pedir('GET', `/ventas/productos${qs({ q })}`).then((r) => r.productos),
    formasPago: () => pedir('GET', '/ventas/formas-pago').then((r) => r.formasPago),
    // Cobro
    validarCobro: (id, pagos) => pedir('POST', `/ventas/tickets/${id}/cobro/validacion`, { pagos }),
    cobrar: (id, datos) => pedir('POST', `/ventas/tickets/${id}/cobro`, datos),
    // Historial y devoluciones
    listarVentas: (filtros) => pedir('GET', `/ventas${qs(filtros)}`),
    obtenerVenta: (id) => pedir('GET', `/ventas/${id}`),
    cancelarVenta: (id, motivo) => pedir('POST', `/ventas/${id}/cancelacion`, { motivo }),
    devolver: (id, motivo, articulos) => pedir('POST', `/ventas/${id}/devoluciones`, { motivo, articulos }),
    // Clientes y crédito
    listarClientes: (filtros) => pedir('GET', `/clientes${qs(filtros)}`).then((r) => r.clientes),
    obtenerCliente: (id) => pedir('GET', `/clientes/${id}`),
    registrarCliente: (datos) => pedir('POST', '/clientes', datos),
    actualizarCliente: (id, datos) => pedir('PUT', `/clientes/${id}`, datos),
    autorizarCredito: (id, datos) => pedir('PUT', `/creditos/clientes/${id}/autorizacion`, datos),
    disponibilidadCredito: (id, monto) => pedir('POST', `/creditos/clientes/${id}/disponibilidad`, { monto }),
    estadoCuenta: (id, rango) => pedir('GET', `/creditos/clientes/${id}/estado-cuenta${qs(rango)}`),
    registrarAbono: (datos) => pedir('POST', '/abonos', datos),
    listarAbonos: (filtros) => pedir('GET', `/abonos${qs(filtros)}`).then((r) => r.abonos),
  };
}
