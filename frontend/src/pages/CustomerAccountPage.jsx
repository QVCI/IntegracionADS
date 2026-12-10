import { useCallback, useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';
import { Mensaje } from '../components/Mensaje.jsx';
import { PaymentHistory } from '../components/PaymentHistory.jsx';
import { CustomerForm } from '../components/CustomerForm.jsx';

/** Ficha del cliente: estado de cuenta, saldo, crédito disponible y registro de abonos (CU8). */
export function CustomerAccountPage({ idCliente: idInicial }) {
  const { api } = useApi();
  const [q, setQ] = useState('');
  const [clientes, setClientes] = useState([]);
  const [idCliente, setIdCliente] = useState(idInicial ?? null);
  const [cuenta, setCuenta] = useState(null);
  const [formas, setFormas] = useState([]);
  const [abono, setAbono] = useState({ monto: '', montoRecibido: '', idFormaPago: '', referencia: '' });
  const [nuevo, setNuevo] = useState(false);
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);

  const cargar = useCallback(async (id) => { if (id) setCuenta(await api.estadoCuenta(id)); }, [api]);
  useEffect(() => { cargar(idCliente).catch(setError); }, [cargar, idCliente]);
  useEffect(() => {
    api.formasPago().then((f) => { const fs = f.filter((x) => x.tipo !== 'CREDITO'); setFormas(fs); setAbono((a) => ({ ...a, idFormaPago: fs[0]?.idFormaPago ?? '' })); }).catch(setError);
  }, [api]);

  async function abonar(e) {
    e.preventDefault();
    try {
      const r = await api.registrarAbono({
        idCliente, idFormaPago: Number(abono.idFormaPago), monto: Number(abono.monto),
        montoRecibido: abono.montoRecibido ? Number(abono.montoRecibido) : undefined, referencia: abono.referencia || undefined,
      });
      setExito(`Abono registrado. Saldo anterior ${dinero(r.saldoAnterior)}, nuevo saldo ${dinero(r.saldoNuevo)}${r.cambio ? `, cambio ${dinero(r.cambio)}` : ''}`);
      setError(null); setAbono({ ...abono, monto: '', montoRecibido: '', referencia: '' }); await cargar(idCliente);
    } catch (err) { setError(err); setExito(null); }
  }

  const c = cuenta?.cliente;
  return (
    <section className="cuenta-cliente">
      <div className="fila">
        <form className="fila crece" onSubmit={async (e) => { e.preventDefault(); setClientes(await api.listarClientes({ q })); }}>
          <label className="campo crece">Buscar cliente<input value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <button type="submit" className="secundario">Buscar</button>
        </form>
        <button type="button" onClick={() => { setNuevo(true); setIdCliente(null); setCuenta(null); }}>+ Nuevo cliente</button>
      </div>
      {clientes.length > 0 && (
        <ul className="lista">{clientes.map((x) => (
          <li key={x.idCliente}><button type="button" className="enlace" onClick={() => { setNuevo(false); setIdCliente(x.idCliente); setClientes([]); }}>
            {x.nombreCompleto} · saldo {dinero(x.saldoActual)}</button></li>))}
        </ul>
      )}
      {nuevo && <CustomerForm onGuardado={(x) => { setNuevo(false); setIdCliente(x.idCliente); }} />}
      <Mensaje error={error} exito={exito} onCerrar={() => { setError(null); setExito(null); }} />
      {c && (
        <>
          <h2>{c.nombreCompleto}</h2>
          <div className="tarjetas">
            <div><small>Saldo</small><strong>{dinero(c.saldoActual)}</strong></div>
            <div><small>Límite</small><strong>{c.tieneCreditoAutorizado ? dinero(c.limiteCredito) : 'Sin crédito'}</strong></div>
            <div><small>Disponible</small><strong>{dinero(c.creditoDisponible)}</strong></div>
          </div>
          {c.saldoActual > 0 && (
            <form className="fila" onSubmit={abonar}>
              <label className="campo">Abono<input type="number" min="0.01" step="0.01" max={c.saldoActual} value={abono.monto} onChange={(e) => setAbono({ ...abono, monto: e.target.value })} className={abono.monto ? '' : 'requerido'} /></label>
              <label className="campo">Forma de pago
                <select value={abono.idFormaPago} onChange={(e) => setAbono({ ...abono, idFormaPago: e.target.value })}>
                  {formas.map((f) => <option key={f.idFormaPago} value={f.idFormaPago}>{f.nombre}</option>)}
                </select>
              </label>
              <label className="campo">Pagó con<input type="number" min="0" step="0.01" value={abono.montoRecibido} onChange={(e) => setAbono({ ...abono, montoRecibido: e.target.value })} /></label>
              <label className="campo">Referencia<input value={abono.referencia} onChange={(e) => setAbono({ ...abono, referencia: e.target.value })} /></label>
              <button type="submit">Registrar abono</button>
            </form>
          )}
          <PaymentHistory movimientos={cuenta.movimientos} />
          <details><summary>Editar datos del cliente</summary><CustomerForm key={c.idCliente} cliente={c} onGuardado={() => cargar(c.idCliente)} /></details>
        </>
      )}
    </section>
  );
}
