export function crearApiA3(getToken, baseUrl = '/api') {
  async function request(path, options = {}) {
    const token = await getToken?.();
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.mensaje || 'Error en la operación');
    }
    return data;
  }

  return {
    obtenerInventario: (params) => request(`/inventario?${new URLSearchParams(params)}`),
    obtenerBajoStock: (params) => request(`/inventario/bajo-stock?${new URLSearchParams(params)}`),
    registrarAjuste: (body) => request('/inventario/ajustes', { method: 'POST', body: JSON.stringify(body) }),
    obtenerMovimientos: (params) => request(`/inventario/movimientos?${new URLSearchParams(params)}`),
    obtenerKardex: (idProducto, params) => request(`/inventario/kardex/${idProducto}?${new URLSearchParams(params)}`),
    listarProveedores: (params) => request(`/proveedores?${new URLSearchParams(params)}`),
    obtenerProveedor: (id) => request(`/proveedores/${id}`),
    crearProveedor: (body) => request('/proveedores', { method: 'POST', body: JSON.stringify(body) }),
    actualizarProveedor: (id, body) => request(`/proveedores/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    darDeBajaProveedor: (id) => request(`/proveedores/${id}`, { method: 'DELETE' }),
    asociarProductoProveedor: (id, body) =>
      request(`/proveedores/${id}/productos`, { method: 'POST', body: JSON.stringify(body) }),
    listarOrdenes: (params) => request(`/compras/ordenes?${new URLSearchParams(params)}`),
    obtenerOrden: (id) => request(`/compras/ordenes/${id}`),
    crearOrden: (body) => request('/compras/ordenes', { method: 'POST', body: JSON.stringify(body) }),
    enviarOrden: (id) => request(`/compras/ordenes/${id}/enviar`, { method: 'POST' }),
    cancelarOrden: (id, motivo) =>
      request(`/compras/ordenes/${id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo }) }),
    listarPendientesRecepcion: (params) =>
      request(`/compras/recepciones/pendientes?${new URLSearchParams(params)}`),
    recibirMercancia: (idOrdenCompra, body) =>
      request(`/compras/recepciones/${idOrdenCompra}`, { method: 'POST', body: JSON.stringify(body) }),
  };
}
