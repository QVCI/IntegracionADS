export function InventoryFilters({ filtros, onChange }) {
  return (
    <div className="a3-filters" style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
      <input
        type="search"
        placeholder="Buscar por código de barras o descripción..."
        value={filtros.q}
        onChange={(e) => onChange({ ...filtros, q: e.target.value })}
      />
      <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <input
          type="checkbox"
          checked={filtros.soloBajoStock}
          onChange={(e) => onChange({ ...filtros, soloBajoStock: e.target.checked })}
        />
        Solo bajo stock (RN21)
      </label>
    </div>
  );
}
