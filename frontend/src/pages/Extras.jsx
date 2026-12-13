import { useEffect, useState } from 'react';

export async function abrirArchivo(ruta, descargar) {
  const r = await fetch(`/api${ruta}`, { headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` } });
  const url = URL.createObjectURL(await r.blob());
  if (descargar) { const a = document.createElement('a'); a.href = url; a.download = descargar; a.click(); } else window.open(url);
}

export async function http(ruta, cuerpo, metodo = cuerpo ? 'POST' : 'GET') {
  const token = sessionStorage.getItem('token');
  const r = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: cuerpo && JSON.stringify(cuerpo),
  }).catch(() => { throw new Error('No se pudo conectar con el servidor'); });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.mensaje ?? d.error ?? `Revisa los datos: ${d.campos?.join(', ') ?? r.status}`);
  return d;
}

function Formulario({ campos, boton, onEnviar }) {
  const [msg, setMsg] = useState('');
  const enviar = async e => {
    e.preventDefault();
    const form = e.target;
    const datos = Object.fromEntries(campos.map(([n, , t]) =>
      [n, t === 'number' ? Number(form[n].value) : form[n].value]));
    try { await onEnviar(datos); setMsg('Listo'); form.reset(); } catch (err) { setMsg(err.message); }
  };
  return (
    <form onSubmit={enviar}>
      {campos.map(([n, etiqueta, t = 'text']) =>
        <label key={n}>{etiqueta} <input name={n} type={t} step="any" required /> </label>)}
      <button>{boton}</button> <span>{msg}</span>
    </form>
  );
}

function useDatos(ruta, version = 0) {
  const [datos, setDatos] = useState([]);
  const cargar = () => http(ruta).then(setDatos).catch(() => setDatos([]));
  useEffect(() => { cargar(); }, [ruta, version]);
  return [datos, cargar];
}

const Tabla = ({ filas }) => filas.length ? (
  <table>
    <thead><tr>{Object.keys(filas[0]).map(k => <th key={k}>{k}</th>)}</tr></thead>
    <tbody>{filas.map((f, i) => <tr key={i}>{Object.values(f).map((v, j) => <td key={j}>{String(v ?? '')}</td>)}</tr>)}</tbody>
  </table>
) : <p>Sin registros</p>;

const centavos = v => Math.round(v * 100);

export function CajaPage({ admin }) {
  const [cajas, cargar] = useDatos('/cajas');
  const [corte, setCorte] = useState(null);
  return <>
    <h2>Caja</h2>
    {admin && <Formulario boton="Crear caja" campos={[['nombre', 'Nombre']]}
      onEnviar={async d => { await http('/cajas', d); cargar(); }} />}
    {cajas.map(c => <section key={c.id}>
      <h3>{c.nombre} {c.turnoId ? `(turno ${c.turnoId})` : '(cerrada)'}</h3>
      {!c.turnoId ? <Formulario boton="Abrir turno" campos={[['fondo', 'Fondo $', 'number']]}
        onEnviar={async d => { await http('/caja/turnos', { cajaId: c.id, fondoInicial: centavos(d.fondo) }); cargar(); }} />
      : <>
        {['ENTRADA', 'SALIDA'].map(tipo => <Formulario key={tipo} boton={`Registrar ${tipo.toLowerCase()}`}
          campos={[['importe', 'Importe $', 'number'], ['motivo', 'Motivo']]}
          onEnviar={d => http(`/caja/turnos/${c.turnoId}/movimientos`, { tipo, motivo: d.motivo, importe: centavos(d.importe) })} />)}
        <Formulario boton="Hacer corte" campos={[['contado', 'Contado $', 'number']]}
          onEnviar={async d => { setCorte(await http(`/caja/turnos/${c.turnoId}/corte`, { contado: centavos(d.contado) })); cargar(); }} />
      </>}
    </section>)}
    {corte && <p>Esperado ${corte.esperado / 100} · Contado ${corte.contado / 100} · Diferencia ${corte.diferencia / 100}</p>}
  </>;
}

export function ProductosPage() {
  const [filas, cargar] = useDatos('/productos');
  return <>
    <h2>Productos</h2>
    <Formulario boton="Agregar" campos={[['codigoBarras', 'Código'], ['descripcion', 'Descripción'],
      ['precioCosto', 'Costo', 'number'], ['precioVenta', 'Precio', 'number'],
      ['existenciaInicial', 'Existencia inicial', 'number'], ['stockMinimo', 'Stock mínimo', 'number']]}
      onEnviar={async d => { await http('/productos', d); cargar(); }} />
    <Tabla filas={filas} />
    <Formulario boton="Dar de baja" campos={[['id', 'ID producto', 'number']]}
      onEnviar={async ({ id }) => { await http(`/productos/${id}`, null, 'DELETE'); cargar(); }} />
  </>;
}

export function UsuariosPage({ sucursalId }) {
  const [filas, cargar] = useDatos('/usuarios');
  return <>
    <h2>Usuarios</h2>
    <Formulario boton="Crear empleado" campos={[['username', 'Usuario'], ['nombre', 'Nombre'], ['password', 'Contraseña', 'password']]}
      onEnviar={async d => {
        await http('/usuarios', { ...d, rol: 'EMPLEADO', sucursalId,
          permisos: ['cobrar', 'caja.abrir', 'caja.movimiento', 'caja.corte'] });
        cargar();
      }} />
    <Tabla filas={filas} />
  </>;
}

export function ReportesPage() {
  const [filas] = useDatos('/reportes/ventas');
  const [top] = useDatos('/reportes/top-productos');
  const [pagos] = useDatos('/reportes/formas-pago');
  const [valor] = useDatos('/reportes/inventario-valorizado');
  const [pred, setPred] = useState('');
  return <>
    <h2>Predicción de ventas</h2>
    <Formulario boton="Predecir" campos={[['fecha', 'Fecha', 'date']]} onEnviar={async ({ fecha }) => {
      setPred('');
      const p = await http(`/ia/prediccion?fecha=${fecha}`);
      setPred(`${p.fecha}: $${p.ventaEstimada} (${p.diasEntrenamiento} días de historial; error medio ±$${p.errorMedioAbsoluto})`);
    }} />
    <p>{pred}</p>
    <h2>Ventas por día</h2>
    <Tabla filas={filas} />
    <h2>Productos más vendidos (30 días)</h2>
    <Tabla filas={top} />
    <h2>Ventas por forma de pago (30 días)</h2>
    <Tabla filas={pagos} />
    <h2>Inventario valorizado</h2>
    <Tabla filas={valor} />
  </>;
}

export function AsociarProducto({ version = 0 }) {
  const [proveedores] = useDatos('/proveedores', version);
  const [productos] = useDatos('/productos', version);
  const lista = Array.isArray(proveedores) ? proveedores : proveedores.proveedores ?? [];
  const [msg, setMsg] = useState('');
  const enviar = async e => {
    e.preventDefault();
    const f = e.target, cuerpo = { idProducto: Number(f.idProducto.value), esPrincipal: f.esPrincipal.checked };
    if (f.costo.value !== '') cuerpo.ultimoCosto = Number(f.costo.value);
    try { await http(`/proveedores/${f.idProveedor.value}/productos`, cuerpo); setMsg('Producto asociado'); f.reset(); }
    catch (err) { setMsg(err.message); }
  };
  return <>
    <h3>Asociar producto a proveedor</h3>
    <p>Indica qué productos le compras a cada proveedor. Solo así aparecen en sus órdenes de compra.</p>
    <form onSubmit={enviar} noValidate={false}>
      <label>Proveedor <select name="idProveedor" required defaultValue="">
        <option value="" disabled>Elige un proveedor</option>
        {lista.map(p => <option key={p.idProveedor} value={p.idProveedor}>{p.razonSocial}</option>)}
      </select></label>{' '}
      <label>Producto <select name="idProducto" required defaultValue="">
        <option value="" disabled>Elige un producto</option>
        {productos.map(p => <option key={p.id} value={p.id}>{p.descripcion}</option>)}
      </select></label>{' '}
      <label>Costo con este proveedor (opcional) <input name="costo" type="number" min="0" step="any" placeholder="Usa el costo del producto" /></label>{' '}
      <label><input name="esPrincipal" type="checkbox" /> Proveedor principal</label>{' '}
      <button>Asociar</button> <span>{msg}</span>
    </form>
  </>;
}

export function ComprasIaPage() {
  const [filas, cargar] = useDatos('/ia/recomendaciones');
  const [msg, setMsg] = useState('');
  const accion = (id, a) => http(`/ia/recomendaciones/${id}/${a}`, {}).then(cargar).then(() => setMsg('')).catch(e => setMsg(e.message));
  return <>
    <h2>Recomendaciones de compra (IA)</h2>
    <button onClick={() => http('/ia/recomendaciones/generar', {}).then(cargar).catch(e => setMsg(e.message))}>Generar</button> <span>{msg}</span>
    {filas.map(r => <p key={r.id}>
      <strong>{r.descripcion}</strong>: comprar {r.cantidad_sugerida}. {r.justificacion}{' '}
      <button onClick={() => accion(r.id, 'confirmar')}>Crear orden</button>{' '}
      <button onClick={() => accion(r.id, 'descartar')}>Descartar</button>
    </p>)}
  </>;
}

export function FacturacionPage() {
  const [filas, cargar] = useDatos('/facturas');
  return <>
    <h2>Facturación (simulada)</h2>
    <Formulario boton="Facturar" campos={[['folio', 'Folio de la venta'], ['rfc', 'RFC'], ['nombre', 'Nombre o razón social'],
      ['regimenFiscal', 'Régimen fiscal (ej. 612)'], ['usoCfdi', 'Uso CFDI (ej. G03)'], ['codigoPostal', 'C.P. fiscal']]}
      onEnviar={async ({ folio, ...receptor }) => { await http('/facturas', { folio, receptor }); cargar(); }} />
    {filas.map(f => <p key={f.id}>
      {f.serie}-{f.folio} · {f.nombre_receptor} · ${f.total} · venta {f.id_venta}{' '}
      <button onClick={() => abrirArchivo(`/facturas/${f.id}/html`)}>Ver</button>{' '}
      <button onClick={() => abrirArchivo(`/facturas/${f.id}/xml`, `${f.uuid}.xml`)}>XML</button>
    </p>)}
  </>;
}

const AJUSTES = [['productoComunHabilitado', 'Permitir producto común (sin catálogo)'], ['ofrecerCredito', 'Ofrecer venta a crédito'],
  ['permitirExistenciaNegativa', 'Permitir vender sin existencia'], ['bloquearCobroMenor', 'Bloquear cobro menor al total'],
  ['comprasHabilitadas', 'Compras habilitadas']];

export function ConfiguracionPage() {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState('');
  const cargar = () => http('/configuracion').then(setC).catch(e => setMsg(e.message));
  useEffect(() => { cargar(); }, []);
  if (!c) return <p>{msg || 'Cargando…'}</p>;
  const guardar = async (ruta, cuerpo) => {
    try { await http(ruta, cuerpo, 'PUT'); setMsg('Guardado'); await cargar(); } catch (e) { setMsg(e.message); }
  };
  return <>
    <h2>Configuración del negocio</h2>
    {AJUSTES.map(([k, etiqueta]) => <p key={k}><label>
      <input type="checkbox" checked={c[k]} onChange={e => guardar('/configuracion', { [k]: e.target.checked })} /> {etiqueta}</label></p>)}
    <h3>Formas de pago</h3>
    {c.formasPago.map(f => <p key={f.id}><label>
      <input type="checkbox" checked={f.habilitada} onChange={e => guardar(`/formas-pago/${f.id}`, { habilitada: e.target.checked })} /> {f.nombre}</label></p>)}
    <p>{msg}</p>
  </>;
}
