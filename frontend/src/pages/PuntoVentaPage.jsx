import { useCallback, useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';
import { Mensaje } from '../components/Mensaje.jsx';
import { TicketTabs } from '../components/TicketTabs.jsx';
import { ProductSearch } from '../components/ProductSearch.jsx';
import { TicketTable } from '../components/TicketTable.jsx';
import { CustomerSelector } from '../components/CustomerSelector.jsx';
import { PaymentModal } from '../components/PaymentModal.jsx';

const tiene = (usuario, p) => usuario.rol === 'ADMINISTRADOR' || usuario.permisos.includes(p);

/** Pantalla principal de Ventas (CU4 + CU5). F12 abre el cobro. */
export function PuntoVentaPage() {
  const { api, usuario } = useApi();
  const [tickets, setTickets] = useState([]);
  const [activoId, setActivoId] = useState(null);
  const [formasPago, setFormasPago] = useState([]);
  const [cobrando, setCobrando] = useState(false);
  const [error, setError] = useState(null);
  const [ultimaVenta, setUltimaVenta] = useState(null);

  const activo = tickets.find((t) => t.idVenta === activoId) ?? tickets[0];

  const cargar = useCallback(async (seleccionar) => {
    const ts = await api.listarTickets();
    setTickets(ts);
    setActivoId((prev) => seleccionar ?? (ts.some((t) => t.idVenta === prev) ? prev : ts[0]?.idVenta));
  }, [api]);

  useEffect(() => { cargar().catch(setError); api.formasPago().then(setFormasPago).catch(setError); }, [api, cargar]);

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'F12' && activo?.articulos.length && tiene(usuario, 'cobrar')) { e.preventDefault(); setCobrando(true); }
      if (e.key === 'Escape') setCobrando(false);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [activo, usuario]);

  /** Reemplaza el ticket actualizado que devuelve el backend. Devuelve true si tuvo éxito. */
  const ejecutar = async (fn) => {
    try {
      const t = await fn();
      if (t?.idVenta) setTickets((ts) => ts.map((x) => (x.idVenta === t.idVenta ? t : x)));
      setError(null);
      return true;
    } catch (e) { setError(e); return false; }
  };

  if (!activo) return <Mensaje error={error} />;
  return (
    <section className="punto-venta">
      <TicketTabs
        tickets={tickets} activoId={activo.idVenta} onSeleccionar={setActivoId}
        onNuevo={() => ejecutar(async () => { const t = await api.crearTicket(); await cargar(t.idVenta); })}
        onRenombrar={(id, nombreTicket) => ejecutar(() => api.actualizarTicket(id, { nombreTicket }))}
        onDescartar={(id) => window.confirm('¿Descartar este ticket?') && ejecutar(async () => { setTickets(await api.descartarTicket(id)); setActivoId(null); })}
      />
      <ProductSearch
        permiteProductoComun={tiene(usuario, 'producto_comun')}
        onAgregar={(articulo) => ejecutar(() => api.agregarArticulo(activo.idVenta, articulo))}
      />
      <Mensaje error={error} exito={ultimaVenta && `Venta folio ${ultimaVenta.venta.folio} cobrada. Cambio: ${dinero(ultimaVenta.cambio)}`}
        onCerrar={() => { setError(null); setUltimaVenta(null); }} />
      <TicketTable
        ticket={activo} puedeEliminar={tiene(usuario, 'eliminar_articulos')}
        onCambiarCantidad={(idDetalle, c) => ejecutar(() => api.modificarCantidad(activo.idVenta, idDetalle, c))}
        onEliminar={(idDetalle) => ejecutar(() => api.eliminarArticulo(activo.idVenta, idDetalle))}
      />
      <div className="barra-inferior">
        <CustomerSelector ticket={activo} onAsignar={(idCliente) => ejecutar(() => api.actualizarTicket(activo.idVenta, { idCliente }))} />
        {tiene(usuario, 'mayoreo') && (
          <label className="campo-check">
            <input type="checkbox" checked={activo.tipoPrecio === 'MAYOREO'}
              onChange={(e) => ejecutar(() => api.actualizarTicket(activo.idVenta, { tipoPrecio: e.target.checked ? 'MAYOREO' : 'MENUDEO' }))} />
            Precio de mayoreo
          </label>
        )}
        <button type="button" className="cobrar" disabled={!activo.articulos.length || !tiene(usuario, 'cobrar')} onClick={() => setCobrando(true)}>
          F12 · Cobrar {dinero(activo.total)}
        </button>
      </div>
      {cobrando && (
        <PaymentModal
          ticket={activo} formasPago={formasPago} permiteCredito={tiene(usuario, 'cobrar_credito')}
          onCerrar={() => setCobrando(false)}
          onCobrado={async (r) => { setCobrando(false); setUltimaVenta(r); await cargar(r.ticketSiguiente?.idVenta); }}
        />
      )}
    </section>
  );
}
