import { useEffect, useState } from 'react';
import { InventoryFilters } from '../components/InventoryFilters.jsx';
import { InventoryTable } from '../components/InventoryTable.jsx';
import { StockAdjustmentModal } from '../components/StockAdjustmentModal.jsx';

export function InventoryPage({ api, onNavigateKardex }) {
  const [items, setItems] = useState([]);
  const [filtros, setFiltros] = useState({ q: '', soloBajoStock: false });
  const [seleccionado, setSeleccionado] = useState(null);

  const cargar = () => api.obtenerInventario(filtros).then((r) => setItems(r.inventario));

  useEffect(() => { cargar(); }, [filtros]);

  return (
    <section>
      <h2>Control de Inventario por Sucursal</h2>
      <InventoryFilters filtros={filtros} onChange={setFiltros} />
      <InventoryTable items={items} onAjustar={setSeleccionado} onVerKardex={onNavigateKardex} />
      <StockAdjustmentModal
        item={seleccionado}
        onClose={() => setSeleccionado(null)}
        onSubmit={async (payload) => {
          await api.registrarAjuste(payload);
          await cargar();
        }}
      />
    </section>
  );
}
