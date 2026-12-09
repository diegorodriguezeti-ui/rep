import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Upload,
  Search,
  Save,
  X,
  Package,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Wallet,
  MapPin,
  Scale,
  Star,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  PART_BRANDS,
  CATEGORIES,
  compressImageToWebP,
  mapRepuesto,
  normalizePartNumber,
  mergeUniqueOptions,
  calcMarginPercent,
  matchesPartSearch,
} from '../../utils/parts';

const EMPTY_FORM = {
  part_number: '',
  nombre: '',
  categoria: 'Motor',
  marca_repuesto: 'CAT',
  cross_references: '',
  aplicacion_motores: '',
  notas_tecnicas: '',
  ubicacion_estante: '',
  stock_actual: 0,
  stock_minimo: 0,
  costo_usd: 0,
  precio_detal_usd: 0,
  imagen_url: '',
  visible_en_web: true,
  forzar_bajo_pedido: false,
  destacado: false,
};

const formatUSD = (val) =>
  `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function InventoryTab({ onInventoryChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyFeatured, setOnlyFeatured] = useState(false);

  // Modal CRUD
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Mini-modal seguro de Ajuste de Stock
  const [adjustItem, setAdjustItem] = useState(null);
  const [adjustType, setAdjustType] = useState('entrada'); // 'entrada' | 'ajuste'
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);

  useEffect(() => {
    loadInventory();
  }, []);

  async function loadInventory() {
    setLoading(true);
    const { data, error } = await supabase
      .from('inventario_rep')
      .select(
        'id, part_number, part_number_clean, cross_references, cross_references_clean, nombre, categoria, marca_repuesto, aplicacion_motores, stock_actual, stock_minimo, ubicacion_estante, costo_usd, precio_detal_usd, imagen_url, notas_tecnicas, visible_en_web, forzar_bajo_pedido, destacado'
      )
      .order('destacado', { ascending: false })
      .order('part_number', { ascending: true });

    if (!error && data) {
      const mapped = data.map(mapRepuesto);
      setItems(mapped);
      onInventoryChange?.(mapped);
    }
    setLoading(false);
  }

  // Sugerencias dinámicas para Categoría y Marca Repuesto
  const categorySuggestions = useMemo(
    () => mergeUniqueOptions(CATEGORIES, items.map((i) => i.categoria)),
    [items]
  );

  const brandSuggestions = useMemo(
    () => mergeUniqueOptions(PART_BRANDS, items.map((i) => i.marca_repuesto)),
    [items]
  );

  // Resumen financiero en vivo (Solo mercancía física disponible: stock_actual > 0 y !forzar_bajo_pedido)
  const kpis = useMemo(() => {
    let totalCost = 0;
    let totalRetail = 0;
    let lowStockCount = 0;

    for (const item of items) {
      const qty = Number(item.stock_actual || 0);
      const min = Number(item.stock_minimo || 0);
      if (qty > 0 && !item.forzar_bajo_pedido) {
        totalCost += qty * Number(item.costo_usd || 0);
        totalRetail += qty * Number(item.precio_detal_usd || 0);
      }
      if (qty <= min) {
        lowStockCount += 1;
      }
    }

    return {
      totalCost,
      totalRetail,
      grossProfit: totalRetail - totalCost,
      lowStockCount,
    };
  }, [items]);

  function openAdjustModal(item) {
    setAdjustItem(item);
    setAdjustType('entrada');
    setAdjustQty(1);
    setAdjustReason('');
  }

  async function handleConfirmAdjust(e) {
    e.preventDefault();
    if (!adjustItem || !adjustReason.trim() || Number(adjustQty) < 1) return;

    setAdjustSaving(true);
    const qty = Math.max(1, Math.floor(Number(adjustQty)));
    const current = Number(adjustItem.stock_actual || 0);
    const nextStock =
      adjustType === 'entrada' ? current + qty : Math.max(0, current - qty);

    try {
      const { error } = await supabase
        .from('inventario_rep')
        .update({ stock_actual: nextStock })
        .eq('id', adjustItem.id);

      if (error) throw error;

      await supabase.from('kardex_movimientos').insert([
        {
          repuesto_id: adjustItem.id,
          tipo: adjustType, // 'entrada' | 'ajuste'
          cantidad: qty,
          canal: adjustReason.trim(),
        },
      ]);

      setItems((prev) =>
        prev.map((row) =>
          row.id === adjustItem.id
            ? { ...row, stock_actual: nextStock, en_stock: nextStock > 0 }
            : row
        )
      );
      setAdjustItem(null);
    } catch (err) {
      alert(`Error ajustando stock: ${err.message}`);
    } finally {
      setAdjustSaving(false);
    }
  }

  async function toggleForzarBajoPedido(item) {
    if (Number(item.stock_actual || 0) <= 0) return;
    const nextVal = !Boolean(item.forzar_bajo_pedido);

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, forzar_bajo_pedido: nextVal } : row
      )
    );

    const { error } = await supabase
      .from('inventario_rep')
      .update({ forzar_bajo_pedido: nextVal })
      .eq('id', item.id);

    if (error) {
      // Revertir en caso de error
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, forzar_bajo_pedido: !nextVal } : row
        )
      );
    }
  }

  async function toggleDestacado(item) {
    const nextVal = !Boolean(item.destacado);

    setItems((prev) => {
      const updated = prev.map((row) =>
        row.id === item.id ? { ...row, destacado: nextVal } : row
      );
      updated.sort((a, b) => Number(b.destacado) - Number(a.destacado));
      return updated;
    });

    const { error } = await supabase
      .from('inventario_rep')
      .update({ destacado: nextVal })
      .eq('id', item.id);

    if (error) {
      setItems((prev) => {
        const reverted = prev.map((row) =>
          row.id === item.id ? { ...row, destacado: !nextVal } : row
        );
        reverted.sort((a, b) => Number(b.destacado) - Number(a.destacado));
        return reverted;
      });
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback('');
    try {
      const webpBlob = await compressImageToWebP(file, 1200, 0.82);
      const safeName = `${normalizePartNumber(form.part_number || 'repuesto')}-${Date.now()}.webp`;
      const { error: upError } = await supabase.storage
        .from('repuestos')
        .upload(safeName, webpBlob, { contentType: 'image/webp', upsert: true });

      if (upError) throw upError;

      const { data: pub } = supabase.storage.from('repuestos').getPublicUrl(safeName);
      setForm((prev) => ({ ...prev, imagen_url: pub.publicUrl }));
      setFeedback('Imagen comprimida a WebP y subida correctamente.');
    } catch (err) {
      setFeedback(`Error subiendo imagen: ${err.message}`);
    } finally {
      setUploading(false);
    }
  }

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback('');
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setForm({
      part_number: item.part_number,
      nombre: item.nombre,
      categoria: item.categoria || '',
      marca_repuesto: item.marca_repuesto || '',
      cross_references: Array.isArray(item.cross_references)
        ? item.cross_references.join(', ')
        : item.cross_references || '',
      aplicacion_motores: Array.isArray(item.aplicacion_motores)
        ? item.aplicacion_motores.join(', ')
        : item.aplicacion_motores || '',
      notas_tecnicas: item.notas_tecnicas || '',
      ubicacion_estante: item.ubicacion_estante || '',
      stock_actual: Number(item.stock_actual || 0),
      stock_minimo: Number(item.stock_minimo || 0),
      costo_usd: Number(item.costo_usd || 0),
      precio_detal_usd: Number(item.precio_detal_usd || 0),
      imagen_url: item.imagen_url === '/LOGO.png' ? '' : item.imagen_url,
      visible_en_web: item.visible_en_web ?? true,
      forzar_bajo_pedido: Boolean(item.forzar_bajo_pedido),
      destacado: Boolean(item.destacado),
    });
    setFeedback('');
    setModalOpen(true);
  }

  const toStringArray = (value) =>
    value
      ? String(value)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback('');

    const cleanCategory = form.categoria.trim().replace(/\s+/g, ' ') || 'Otros';
    const cleanBrand = form.marca_repuesto.trim().replace(/\s+/g, ' ');

    const payload = {
      part_number: form.part_number.trim().toUpperCase(),
      nombre: form.nombre.trim(),
      categoria: cleanCategory,
      marca_repuesto: cleanBrand,
      cross_references: toStringArray(form.cross_references),
      aplicacion_motores: toStringArray(form.aplicacion_motores),
      notas_tecnicas: form.notas_tecnicas.trim(),
      ubicacion_estante: form.ubicacion_estante.trim().toUpperCase(),
      stock_actual: Number(form.stock_actual || 0),
      stock_minimo: Number(form.stock_minimo || 0),
      costo_usd: Number(form.costo_usd || 0),
      precio_detal_usd: Number(form.precio_detal_usd || 0),
      imagen_url: form.imagen_url.trim() || null,
      visible_en_web: Boolean(form.visible_en_web),
      forzar_bajo_pedido: Boolean(form.forzar_bajo_pedido),
      destacado: Boolean(form.destacado),
    };

    try {
      if (editingId) {
        const { error } = await supabase.from('inventario_rep').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('inventario_rep').insert([payload]);
        if (error) throw error;
      }
      setModalOpen(false);
      await loadInventory();
    } catch (err) {
      setFeedback(`Error guardando: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`¿Eliminar el repuesto ${item.part_number}?`)) return;
    const { error } = await supabase.from('inventario_rep').delete().eq('id', item.id);
    if (!error) loadInventory();
  }

  const filtered = items.filter((item) => {
    if (onlyLowStock && Number(item.stock_actual || 0) > Number(item.stock_minimo || 0)) {
      return false;
    }
    if (onlyFeatured && !item.destacado) {
      return false;
    }
    if (!search.trim()) return true;
    const raw = search.trim().toLowerCase();
    return (
      matchesPartSearch(item, search) ||
      item.ubicacion_estante.toLowerCase().includes(raw) ||
      item.marca_repuesto.toLowerCase().includes(raw)
    );
  });

  const formMargin = calcMarginPercent(form.costo_usd, form.precio_detal_usd);

  const previewStock = adjustItem
    ? adjustType === 'entrada'
      ? Number(adjustItem.stock_actual || 0) + Math.max(0, Math.floor(Number(adjustQty || 0)))
      : Math.max(0, Number(adjustItem.stock_actual || 0) - Math.max(0, Math.floor(Number(adjustQty || 0))))
    : 0;

  return (
    <div className="space-y-6">
      {/* Tarjetas Financieras Estilo Wink */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Valor en Inventario (Costo)
            </p>
            <p className="text-2xl font-heading font-black text-[#1F2937]">
              {formatUSD(kpis.totalCost)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">Inversión total en almacén</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-[#1F2937]">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Valor a Precio de Venta
            </p>
            <p className="text-2xl font-heading font-black text-[#1F2937]">
              {formatUSD(kpis.totalRetail)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">Proyección venta al detal</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Utilidad Bruta Estimada
            </p>
            <p className="text-2xl font-heading font-black text-emerald-600">
              +{formatUSD(kpis.grossProfit)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              Margen global:{' '}
              {kpis.totalRetail > 0
                ? `${((kpis.grossProfit / kpis.totalRetail) * 100).toFixed(1)}%`
                : '0.0%'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyLowStock((prev) => !prev)}
          className={`text-left rounded-2xl border p-5 shadow-sm flex items-start justify-between transition ${
            onlyLowStock
              ? 'bg-red-50 border-[#E31E24] ring-2 ring-red-100'
              : 'bg-white border-gray-200 hover:border-red-300'
          }`}
        >
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Alerta Stock Bajo
            </p>
            <p className="text-2xl font-heading font-black text-[#E31E24]">
              {kpis.lowStockCount}
            </p>
            <p className="text-[11px] font-semibold text-[#E31E24] mt-1">
              {onlyLowStock ? 'Mostrando solo stock bajo (clic para ver todo)' : 'Clic para filtrar críticos'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-[#E31E24]">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Barra de Búsqueda y Nuevo Repuesto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por OEM, descripción, marca, categoría o estante..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 bg-white text-sm outline-none focus:border-[#E31E24]"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyFeatured((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${
              onlyFeatured
                ? 'bg-amber-50 border-amber-400 text-amber-800'
                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFeatured ? 'fill-amber-400 text-amber-500' : ''}`} />
            <span>Destacados</span>
          </button>

          {onlyLowStock && (
            <button
              type="button"
              onClick={() => setOnlyLowStock(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-[#E31E24]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Filtro: Stock Bajo ({filtered.length})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white text-sm font-bold shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Repuesto</span>
        </button>
      </div>

      {/* Tabla con Columnas de Valorización, Existencia Protegida y Estado Web */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
              <th className="py-3.5 px-4">N° Parte OEM / Estante</th>
              <th className="py-3.5 px-4">Descripción / Marca / Categoría</th>
              <th className="py-3.5 px-4 text-center">Existencia</th>
              <th className="py-3.5 px-4">Estado Web</th>
              <th className="py-3.5 px-4 text-right">Costo / Margen</th>
              <th className="py-3.5 px-4 text-right">Venta / Valor Stock</th>
              <th className="py-3.5 px-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-gray-500">
                  Cargando inventario...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-gray-500">
                  <Package className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                  No hay repuestos que coincidan con el filtro.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const stock = Number(item.stock_actual || 0);
                const isZero = stock === 0;
                const isLow = isZero || stock <= Number(item.stock_minimo || 0);
                const isForced = Boolean(item.forzar_bajo_pedido);
                const margin = calcMarginPercent(item.costo_usd, item.precio_detal_usd);
                const totalStockValue = stock * Number(item.precio_detal_usd || 0);

                return (
                  <tr key={item.id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.imagen_url}
                          alt={item.part_number}
                          className="w-11 h-11 rounded-lg object-cover border border-gray-200 bg-gray-50 shrink-0"
                        />
                        <div>
                          <div className="font-tech font-bold text-[#E31E24] text-xs">
                            {item.part_number}
                          </div>
                          <div className="inline-flex items-center gap-1 text-[11px] font-tech font-semibold text-gray-600 mt-0.5">
                            <MapPin className="w-3 h-3 text-gray-400" />
                            <span>{item.ubicacion_estante || 'SIN UBICACIÓN'}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#1F2937] line-clamp-1">{item.nombre}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {item.marca_repuesto && (
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-[#1F2937] text-[11px] font-tech font-bold">
                            {item.marca_repuesto}
                          </span>
                        )}
                        {item.categoria && (
                          <span className="px-2 py-0.5 rounded bg-red-50 text-[#E31E24] text-[11px] font-semibold">
                            {item.categoria}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Existencia Protegida + Botón Ajustar Stock */}
                    <td className="py-3 px-4">
                      <div className="flex flex-col items-center gap-1">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={`min-w-[2.4rem] text-center font-tech font-bold px-2.5 py-1 rounded-lg ${
                              isLow
                                ? 'bg-red-100 text-[#E31E24] border border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(item)}
                            className="p-1.5 rounded-lg border border-gray-300 hover:border-[#1F2937] hover:bg-gray-100 text-gray-700 transition"
                            title="Ajustar Stock"
                          >
                            <Scale className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {isLow && (
                          <span className="text-[10px] font-bold uppercase text-[#E31E24]">
                            {isZero ? 'Agotado' : `Bajo (Mín: ${item.stock_minimo})`}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Columna ESTADO WEB */}
                    <td className="py-3 px-4">
                      {isZero ? (
                        <div className="inline-flex items-center gap-2 opacity-75 cursor-not-allowed">
                          <span className="w-9 h-5 rounded-full bg-gray-200 relative inline-block shrink-0">
                            <span className="w-4 h-4 rounded-full bg-white shadow-xs absolute left-0.5 top-0.5" />
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold whitespace-nowrap">
                            Agotado (Bajo Pedido en Web)
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleForzarBajoPedido(item)}
                          className="inline-flex items-center gap-2 text-left group"
                          title="Alternar entre En Stock y Forzar Bajo Pedido en la web"
                        >
                          <span
                            className={`w-9 h-5 rounded-full relative inline-block shrink-0 transition-colors ${
                              isForced ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full bg-white shadow-xs absolute top-0.5 transition-transform ${
                                isForced ? 'translate-x-0.5' : 'translate-x-4'
                              }`}
                            />
                          </span>
                          <span
                            className={`text-[11px] font-bold whitespace-nowrap ${
                              isForced ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {isForced ? 'Bajo Pedido (Forzado)' : 'En Stock (Visible)'}
                          </span>
                        </button>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="font-tech font-semibold text-gray-600">
                        {formatUSD(item.costo_usd)}
                      </div>
                      <div
                        className={`text-[11px] font-tech font-bold ${
                          margin >= 25
                            ? 'text-emerald-600'
                            : margin > 0
                              ? 'text-amber-600'
                              : 'text-red-600'
                        }`}
                      >
                        Margen: {margin.toFixed(1)}%
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="font-tech font-bold text-[#1F2937]">
                        {formatUSD(item.precio_detal_usd)}
                      </div>
                      <div className="text-[11px] font-tech text-gray-500">
                        Stock: {formatUSD(totalStockValue)}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleDestacado(item)}
                          className={`p-1.5 rounded-lg transition ${
                            item.destacado
                              ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                              : 'text-gray-400 hover:text-amber-500 hover:bg-gray-100'
                          }`}
                          title={item.destacado ? 'Quitar de Destacados' : 'Marcar como Destacado en Tienda'}
                        >
                          <Star className={`w-4 h-4 ${item.destacado ? 'fill-amber-400' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg text-gray-600 hover:text-[#1F2937] hover:bg-gray-100"
                          title="Editar"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-[#E31E24] hover:bg-red-50"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mini-Modal Seguro de Ajuste de Stock */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 mb-4">
              <div>
                <h3 className="font-heading font-bold text-[#1F2937] text-base">
                  Ajustar Stock · {adjustItem.part_number}
                </h3>
                <p className="text-xs text-gray-500 line-clamp-1">{adjustItem.nombre}</p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdjust} className="space-y-4 text-sm">
              <div>
                <label className="block font-semibold mb-1.5">Tipo de Movimiento</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('entrada')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                      adjustType === 'entrada'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                        : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    Entrada (Reposición)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('ajuste')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                      adjustType === 'ajuste'
                        ? 'bg-red-50 border-[#E31E24] text-[#E31E24]'
                        : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    Salida / Ajuste Manual
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block font-semibold mb-1">Cantidad *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 font-tech font-bold"
                  />
                </div>
                <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs">
                  <div className="text-gray-500">Stock resultante:</div>
                  <div className="font-tech font-bold text-sm text-[#1F2937]">
                    {adjustItem.stock_actual} → {previewStock} uds.
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Motivo / Justificativo Obligatorio *
                </label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ej. Conteo físico en estante / Llegada de pedido"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setAdjustItem(null)}
                  className="px-4 py-2 rounded-xl border border-gray-300 font-semibold text-gray-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={adjustSaving || !adjustReason.trim() || Number(adjustQty) < 1}
                  className="px-5 py-2 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white font-bold disabled:opacity-50 transition"
                >
                  {adjustSaving ? 'Guardando...' : 'Confirmar Ajuste'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal CRUD */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 mb-5">
              <h3 className="text-lg font-heading font-bold text-[#1F2937]">
                {editingId ? `Editar Repuesto ${form.part_number}` : 'Registrar Nuevo Repuesto'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">N° de Parte OEM *</label>
                  <input
                    required
                    value={form.part_number}
                    onChange={(e) => setForm({ ...form, part_number: e.target.value })}
                    placeholder="Ej. 1R-0750"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Ubicación en Estante</label>
                  <input
                    value={form.ubicacion_estante}
                    onChange={(e) => setForm({ ...form, ubicacion_estante: e.target.value })}
                    placeholder="Ej. REPISA A-1"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Nombre / Descripción *</label>
                <input
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej. Filtro de Combustible Secundario CAT C15"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                />
              </div>

              {/* Categoría y Marca Repuesto Dinámicos con Datalist */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">
                    Categoría (elige o escribe una nueva)
                  </label>
                  <input
                    list="rep-categories-list"
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                    placeholder="Ej. Motor, Sellos, Sensores..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white"
                  />
                  <datalist id="rep-categories-list">
                    {categorySuggestions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    Marca Repuesto (elige o escribe una nueva)
                  </label>
                  <input
                    list="rep-brands-list"
                    value={form.marca_repuesto}
                    onChange={(e) => setForm({ ...form, marca_repuesto: e.target.value })}
                    placeholder="Ej. CAT, CTP, Kodiak, Boyd..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white"
                  />
                  <datalist id="rep-brands-list">
                    {brandSuggestions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Stock, Mínimo, Costo, Precio Venta y Margen en Tiempo Real */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block font-semibold mb-1">Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock_actual}
                    onChange={(e) => setForm({ ...form, stock_actual: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mínimo</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock_minimo}
                    onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Costo ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.costo_usd}
                    onChange={(e) => setForm({ ...form, costo_usd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Precio Venta ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.precio_detal_usd}
                    onChange={(e) => setForm({ ...form, precio_detal_usd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-center">
                  <div className="text-[10px] font-tech uppercase text-gray-500">Margen</div>
                  <div
                    className={`font-tech font-bold text-sm ${
                      formMargin >= 25
                        ? 'text-emerald-600'
                        : formMargin > 0
                          ? 'text-amber-600'
                          : 'text-red-600'
                    }`}
                  >
                    {formMargin.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Referencias Cruzadas</label>
                  <input
                    value={form.cross_references}
                    onChange={(e) => setForm({ ...form, cross_references: e.target.value })}
                    placeholder="FF5319, P551313, BF7587"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Aplicación de Motores</label>
                  <input
                    value={form.aplicacion_motores}
                    onChange={(e) => setForm({ ...form, aplicacion_motores: e.target.value })}
                    placeholder="Caterpillar C15, C18, 3406E"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Notas Técnicas</label>
                <textarea
                  rows={2}
                  value={form.notas_tecnicas}
                  onChange={(e) => setForm({ ...form, notas_tecnicas: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Foto del Repuesto (Comprimida a WebP)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 cursor-pointer font-semibold text-xs">
                    <Upload className="w-4 h-4 text-[#E31E24]" />
                    <span>{uploading ? 'Comprimiendo y subiendo...' : 'Subir Imagen WebP'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                  <input
                    value={form.imagen_url}
                    onChange={(e) => setForm({ ...form, imagen_url: e.target.value })}
                    placeholder="O pega URL pública de imagen..."
                    className="flex-1 px-3 py-2 rounded-xl border border-gray-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visible_en_web}
                    onChange={(e) => setForm({ ...form, visible_en_web: e.target.checked })}
                    className="rounded border-gray-300 text-[#E31E24]"
                  />
                  <span>Visible en catálogo público web (`catalogo_publico_web`)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.forzar_bajo_pedido}
                    onChange={(e) => setForm({ ...form, forzar_bajo_pedido: e.target.checked })}
                    className="rounded border-gray-300 text-amber-600"
                  />
                  <span>Forzar estado &quot;Bajo Pedido&quot; en web</span>
                </label>
              </div>

              {feedback && <p className="text-xs font-semibold text-[#E31E24]">{feedback}</p>}

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 font-semibold text-gray-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white font-bold"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Guardando...' : 'Guardar Repuesto'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
