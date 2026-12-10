import { useEffect, useMemo, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { dinero } from '../utils/formato.js';
import { Mensaje } from './Mensaje.jsx';
import { PaymentMethodSelector } from './PaymentMethodSelector.jsx';
import { MixedPaymentForm } from './MixedPaymentForm.jsx';
import { CreditPaymentForm } from './CreditPaymentForm.jsx';

/**
 * Ventana Cobrar (F12). Arma la lista de pagos, previsualiza el cambio con el backend y confirma.
 * La venta solo se registra cuando el backend valida que los pagos cubren el total.
 */
export function PaymentModal({ ticket, formasPago, permiteCredito, onCobrado, onCerrar }) {
  const { api } = useApi();
  const efectivo = formasPago.find((f) => f.tipo === 'EFECTIVO');
  const credito = formasPago.find((f) => f.tipo === 'CREDITO');
  const [modo, setModo] = useState('simple');
  const [idForma, setIdForma] = useState(efectivo?.idFormaPago ?? formasPago[0]?.idFormaPago);
  const [monto, setMonto] = useState(String(ticket.total));
  const [referencia, setReferencia] = useState('');
  const [mixtos, setMixtos] = useState([{ idFormaPago: idForma, monto: '' }]);
  const [montoCredito, setMontoCredito] = useState(String(ticket.total));
  const [efectivoCredito, setEfectivoCredito] = useState('');
  const [vista, setVista] = useState(null);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const pagos = useMemo(() => {
    const ref = (r) => (r ? String(r).trim() : undefined);
    if (modo === 'simple') return [{ idFormaPago: idForma, monto: Number(monto), referencia: ref(referencia) }];
    if (modo === 'mixto') return mixtos.filter((p) => Number(p.monto) > 0).map((p) => ({ idFormaPago: Number(p.idFormaPago), monto: Number(p.monto), referencia: ref(p.referencia) }));
    const ps = [{ idFormaPago: credito?.idFormaPago, monto: Number(montoCredito) }];
    if (Number(efectivoCredito) > 0) ps.push({ idFormaPago: efectivo?.idFormaPago, monto: Number(efectivoCredito) });
    return ps.filter((p) => p.monto > 0);
  }, [modo, idForma, monto, referencia, mixtos, montoCredito, efectivoCredito, credito, efectivo]);

  useEffect(() => {
    if (!pagos.length || pagos.some((p) => !(p.monto > 0))) { setVista(null); return undefined; }
    const h = setTimeout(() => {
      api.validarCobro(ticket.idVenta, pagos).then((r) => { setVista(r); setError(null); }).catch((e) => { setVista(null); setError(e); });
    }, 250);
    return () => clearTimeout(h);
  }, [api, ticket.idVenta, pagos]);

  async function confirmar() {
    setEnviando(true);
    try {
      onCobrado(await api.cobrar(ticket.idVenta, { pagos }));
    } catch (e) { setError(e); } finally { setEnviando(false); }
  }

  const tipoSimple = formasPago.find((f) => f.idFormaPago === idForma)?.tipo;
  return (
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-label="Cobrar">
      <div className="modal">
        <h2>Cobrar <span className="total">{dinero(ticket.total)}</span></h2>
        <PaymentMethodSelector formasPago={formasPago} modo={modo} idForma={idForma} permiteCredito={permiteCredito && !!credito}
          onCambiar={(m, id) => { setModo(m); if (id) setIdForma(id); setError(null); }} />
        {modo === 'simple' && (
          <div className="fila">
            <label className="campo">{tipoSimple === 'EFECTIVO' ? 'Pagó con' : 'Monto'}
              <input type="number" min="0" step="0.01" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
            </label>
            {['TARJETA', 'TRANSFERENCIA'].includes(tipoSimple) && (
              <label className="campo">Referencia / aprobación *
                <input value={referencia} onChange={(e) => setReferencia(e.target.value)} className={referencia ? '' : 'requerido'} />
              </label>
            )}
          </div>
        )}
        {modo === 'mixto' && <MixedPaymentForm formasPago={formasPago.filter((f) => f.tipo !== 'CREDITO')} pagos={mixtos} onCambiar={setMixtos} />}
        {modo === 'credito' && (
          <CreditPaymentForm ticket={ticket} montoCredito={montoCredito} onMontoCredito={setMontoCredito} efectivo={efectivoCredito} onEfectivo={setEfectivoCredito} />
        )}
        {vista && <p className="cambio">Cambio: <strong>{dinero(vista.cambio)}</strong></p>}
        <Mensaje error={error} />
        <div className="acciones">
          <button type="button" className="secundario" onClick={onCerrar}>Cancelar (Esc)</button>
          <button type="button" disabled={!vista || enviando} onClick={confirmar}>{enviando ? 'Cobrando…' : 'Cobrar'}</button>
        </div>
      </div>
    </div>
  );
}
