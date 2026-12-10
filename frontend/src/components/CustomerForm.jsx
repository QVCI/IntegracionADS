import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { Mensaje } from './Mensaje.jsx';

const CAMPOS = [
  ['nombres', 'Nombre(s) *'], ['apellidos', 'Apellidos'], ['telefono', 'Teléfono'], ['correoElectronico', 'Correo'],
  ['domicilio1', 'Calle y número'], ['domicilio2', 'Complemento'], ['colonia', 'Colonia'], ['municipio', 'Municipio'],
  ['estadoGeografico', 'Estado'], ['codigoPostal', 'C.P.'], ['notas', 'Notas'],
];

/** Alta y modificación de cliente (CU7). La autorización de crédito solo se muestra al Administrador. */
export function CustomerForm({ cliente, onGuardado }) {
  const { api, usuario } = useApi();
  const [datos, setDatos] = useState(() => Object.fromEntries(CAMPOS.map(([k]) => [k, cliente?.[k] ?? ''])));
  const [credito, setCredito] = useState({ autorizado: cliente?.tieneCreditoAutorizado ?? false, limiteCredito: cliente?.limiteCredito ?? 0, motivo: '' });
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const camposConError = new Set(error?.detalles?.campos?.map((c) => c.campo) ?? []);

  async function guardar(e) {
    e.preventDefault();
    try {
      let c = cliente?.idCliente ? await api.actualizarCliente(cliente.idCliente, datos) : await api.registrarCliente(datos);
      if (usuario.rol === 'ADMINISTRADOR' && (credito.autorizado !== c.tieneCreditoAutorizado || Number(credito.limiteCredito) !== c.limiteCredito)) {
        c = await api.autorizarCredito(c.idCliente, { autorizado: credito.autorizado, limiteCredito: Number(credito.limiteCredito), motivo: credito.motivo || undefined });
      }
      setError(null); setExito('Cliente guardado'); onGuardado?.(c);
    } catch (err) { setError(err); setExito(null); }
  }

  return (
    <form className="customer-form" onSubmit={guardar} noValidate>
      <div className="rejilla">
        {CAMPOS.map(([k, etiqueta]) => (
          <label key={k} className="campo">{etiqueta}
            <input value={datos[k]} onChange={(e) => setDatos({ ...datos, [k]: e.target.value })}
              className={camposConError.has(k) || (k === 'nombres' && !datos.nombres.trim()) ? 'requerido' : ''} />
          </label>
        ))}
      </div>
      {usuario.rol === 'ADMINISTRADOR' && (
        <fieldset>
          <legend>Crédito</legend>
          <label className="campo-check"><input type="checkbox" checked={credito.autorizado} onChange={(e) => setCredito({ ...credito, autorizado: e.target.checked })} /> Crédito autorizado</label>
          <label className="campo">Límite<input type="number" min="0" step="0.01" value={credito.limiteCredito} onChange={(e) => setCredito({ ...credito, limiteCredito: e.target.value })} /></label>
          <label className="campo">Motivo del cambio<input value={credito.motivo} onChange={(e) => setCredito({ ...credito, motivo: e.target.value })} /></label>
        </fieldset>
      )}
      <Mensaje error={error} exito={exito} />
      <button type="submit">Guardar</button>
    </form>
  );
}
