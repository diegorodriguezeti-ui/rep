import { useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  TrendingUp,
  RefreshCw,
  Receipt,
  PackageCheck,
  Download,
  Ban,
  ArrowRightCircle,
  Clock,
  Award,
  Calendar,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatCorrelativo } from '../../utils/parts';
import { generateRepDocumentPDF } from '../../utils/pdfGenerator';
import SalesTrendChart from './SalesTrendChart';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const formatUSD = (val) =>
  `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getMonthKey(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(key) {
  const [year, month] = key.split('-');
  const idx = Number(month) - 1;
  return `${MONTH_NAMES[idx] || month} ${year}`;
}

export default function SalesFinanceTab({ refreshSignal, onDocumentChanged }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    loadDocuments();
  }, [refreshSignal]);

  async function loadDocuments() {
    setLoading(true);
    const { data, error } = await supabase
      .from('documentos_rep')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setDocs(data);
    }
    setLoading(false);
  }

  // Opciones de período (meses presentes + mes actual)
  const periodOptions = useMemo(() => {
    const keys = new Set();
    const now = new Date();
    keys.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);

    for (const d of docs) {
      const k = getMonthKey(d.created_at);
      if (k) keys.add(k);
    }

    return Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ key, label: formatMonthLabel(key) }));
  }, [docs]);

  // Ventas aprobadas del período seleccionado
  const approvedSales = useMemo(() => {
    return docs.filter((d) => {
      const tipo = (d.tipo_documento || d.tipo || '').toUpperCase();
      const estado = (d.estado || '').toLowerCase();
      if (tipo !== 'VENTA' || estado !== 'aprobada') return false;
      if (selectedPeriod === 'ALL') return true;
      return getMonthKey(d.created_at) === selectedPeriod;
    });
  }, [docs, selectedPeriod]);

  // Cotizaciones pendientes de cierre (todas las pendientes activas)
  const pendingQuotes = useMemo(() => {
    return docs.filter((d) => {
      const tipo = (d.tipo_documento || d.tipo || '').toUpperCase();
      const estado = (d.estado || '').toLowerCase();
      return tipo === 'COTIZACION' && estado === 'pendiente';
    });
  }, [docs]);

  const pendingQuotesTotal = useMemo(
    () => pendingQuotes.reduce((sum, q) => sum + Number(q.total_usd ?? q.total ?? 0), 0),
    [pendingQuotes]
  );

  // Tarjetas Financieras del Período
  const metrics = useMemo(() => {
    let totalSold = 0;
    let totalCost = 0;
    let netProfit = 0;

    for (const sale of approvedSales) {
      const total = Number(sale.total_usd ?? sale.total ?? 0);
      const cost = Number(sale.costo_total_usd ?? 0);
      const profit =
        sale.ganancia_usd !== undefined && sale.ganancia_usd !== null
          ? Number(sale.ganancia_usd)
          : total - cost;

      totalSold += total;
      totalCost += cost;
      netProfit += profit;
    }

    const count = approvedSales.length;
    const profitMargin = totalSold > 0 ? (netProfit / totalSold) * 100 : 0;
    const avgTicket = count > 0 ? totalSold / count : 0;

    return { totalSold, totalCost, netProfit, profitMargin, avgTicket, count };
  }, [approvedSales]);

  // Top Repuestos Más Vendidos del Período
  const topParts = useMemo(() => {
    const map = new Map();

    for (const sale of approvedSales) {
      const saleTotal = Number(sale.total_usd ?? sale.total ?? 0);
      const saleCost = Number(sale.costo_total_usd ?? 0);
      const saleProfit =
        sale.ganancia_usd !== undefined && sale.ganancia_usd !== null
          ? Number(sale.ganancia_usd)
          : saleTotal - saleCost;

      const items = Array.isArray(sale.items) ? sale.items : [];
      for (const item of items) {
        const key = item.part_number || item.repuesto_id || 'SIN-OEM';
        const qty = Number(item.cantidad || 1);
        const unitPrice = Number(item.precio_unitario ?? item.precio_detal_usd ?? 0);
        const lineRevenue = qty * unitPrice;

        let lineProfit = 0;
        if (item.ganancia_usd !== undefined && item.ganancia_usd !== null) {
          lineProfit = Number(item.ganancia_usd);
        } else if (item.costo_unitario !== undefined || item.costo_usd !== undefined) {
          const unitCost = Number(item.costo_unitario ?? item.costo_usd ?? 0);
          lineProfit = lineRevenue - qty * unitCost;
        } else if (saleTotal > 0) {
          lineProfit = (lineRevenue / saleTotal) * saleProfit;
        }

        const prev = map.get(key) || {
          part_number: key,
          nombre: item.nombre || 'Repuesto',
          unidades: 0,
          ingresos: 0,
          ganancia: 0,
        };

        prev.unidades += qty;
        prev.ingresos += lineRevenue;
        prev.ganancia += lineProfit;
        map.set(key, prev);
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.unidades - a.unidades || b.ganancia - a.ganancia)
      .slice(0, 10);
  }, [approvedSales]);

  function handleDownloadPDF(docRow) {
    generateRepDocumentPDF({
      tipo: docRow.tipo_documento || docRow.tipo || 'VENTA',
      numeroDocumento: formatCorrelativo(docRow),
      fecha: docRow.created_at,
      cliente: {
        nombre: docRow.cliente_nombre,
        rif: docRow.cliente_rif,
        telefono: docRow.cliente_telefono,
        motor_serial: docRow.motor_serial,
      },
      items: Array.isArray(docRow.items) ? docRow.items : [],
      notas: docRow.notas || '',
    });
  }

  async function handleVoidSale(sale) {
    const docNum = formatCorrelativo(sale);
    if (
      !window.confirm(
        `¿Anular la nota de venta #${docNum}? Se devolverán las unidades vendidas al inventario.`
      )
    ) {
      return;
    }

    setBusyId(sale.id);
    setFeedback('');

    try {
      // 1. Marcar documento como anulado
      const { error: updErr } = await supabase
        .from('documentos_rep')
        .update({ estado: 'anulada' })
        .eq('id', sale.id);

      if (updErr) throw updErr;

      // 2. Devolver stock a inventario_rep por cada ítem
      const items = Array.isArray(sale.items) ? sale.items : [];
      for (const item of items) {
        const qty = Number(item.cantidad || 0);
        if (!item.repuesto_id || qty <= 0) continue;

        const { data: invRow } = await supabase
          .from('inventario_rep')
          .select('id, stock_actual')
          .eq('id', item.repuesto_id)
          .single();

        if (invRow) {
          const restored = Number(invRow.stock_actual || 0) + qty;
          await supabase
            .from('inventario_rep')
            .update({ stock_actual: restored })
            .eq('id', invRow.id);
        }
      }

      setFeedback(`Nota de venta #${docNum} anulada y stock restaurado en inventario.`);
      await loadDocuments();
      onDocumentChanged?.();
    } catch (err) {
      setFeedback(`Error anulando venta: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConvertQuote(quote) {
    const docNum = formatCorrelativo(quote);
    if (!window.confirm(`¿Convertir la cotización #${docNum} en Venta real y descontar stock?`)) {
      return;
    }

    setBusyId(quote.id);
    setFeedback('');

    try {
      const { data, error } = await supabase.rpc('procesar_documento_rep', {
        p_tipo: 'VENTA',
        p_cliente_nombre: quote.cliente_nombre,
        p_cliente_rif: quote.cliente_rif || null,
        p_cliente_telefono: quote.cliente_telefono || null,
        p_motor_serial: quote.motor_serial || null,
        p_notas: `Convertida desde cotización #${docNum}`,
        p_items: quote.items || [],
      });

      if (error) throw error;

      // Marcar cotización como convertida/aprobada para que salga de pendientes
      await supabase
        .from('documentos_rep')
        .update({ estado: 'convertida' })
        .eq('id', quote.id);

      const rawDoc = Array.isArray(data) ? data[0] : data;
      const newNum = formatCorrelativo(rawDoc);
      generateRepDocumentPDF({
        tipo: 'VENTA',
        numeroDocumento: newNum,
        fecha: new Date(),
        cliente: {
          nombre: quote.cliente_nombre,
          rif: quote.cliente_rif,
          telefono: quote.cliente_telefono,
          motor_serial: quote.motor_serial,
        },
        items: quote.items || [],
        notas: `Convertida desde cotización #${docNum}`,
      });

      setFeedback(`Cotización #${docNum} convertida en Venta #${newNum} y PDF descargado.`);
      await loadDocuments();
      onDocumentChanged?.();
    } catch (err) {
      setFeedback(`Error convirtiendo cotización: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Filtro de Período */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-5 h-5 text-[#E31E24]" />
          <div>
            <h2 className="font-heading font-bold text-[#1F2937] text-base">
              Resumen de Ventas & Finanzas
            </h2>
            <p className="text-xs text-gray-500">
              Ventas aprobadas en `documentos_rep` (`tipo_documento = &apos;VENTA&apos;`, `estado = &apos;aprobada&apos;`)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm font-bold text-[#1F2937] outline-none focus:border-[#E31E24]"
          >
            {periodOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
            <option value="ALL">Todo el historial</option>
          </select>

          <button
            type="button"
            onClick={loadDocuments}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-gray-100 border border-gray-200 text-xs font-semibold text-[#1F2937]">
          {feedback}
        </div>
      )}

      {/* 4 Tarjetas Financieras del Período */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Total Vendido (Ingresos Brutos)
            </p>
            <p className="text-2xl font-heading font-black text-[#1F2937]">
              {formatUSD(metrics.totalSold)}
            </p>
            <p className="text-[11px] font-semibold text-gray-500 mt-1">
              {metrics.count} {metrics.count === 1 ? 'nota de venta emitida' : 'notas de venta emitidas'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Costo Mercancía (Reposición)
            </p>
            <p className="text-2xl font-heading font-black text-[#1F2937]">
              {formatUSD(metrics.totalCost)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">Capital a apartar para reponer stock</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-[#1F2937]">
            <PackageCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Ganancia Neta Real
            </p>
            <p className="text-2xl font-heading font-black text-emerald-600">
              +{formatUSD(metrics.netProfit)}
            </p>
            <p className="text-[11px] font-bold text-emerald-700 mt-1">
              Rentabilidad real: {metrics.profitMargin.toFixed(1)}%
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex items-start justify-between">
          <div>
            <p className="text-xs font-tech font-bold uppercase text-gray-500 mb-1">
              Ticket Promedio por Venta
            </p>
            <p className="text-2xl font-heading font-black text-[#1F2937]">
              {formatUSD(metrics.avgTicket)}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">Promedio por nota aprobada</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-[#E31E24]">
            <Receipt className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Gráfica Desplegable de Tendencia y Picos de Ventas */}
      <SalesTrendChart docs={docs} selectedPeriod={selectedPeriod} />

      {/* Tabla de Ventas del Mes */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="font-heading font-bold text-[#1F2937]">
            Ventas del Período ({approvedSales.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">N° Nota</th>
                <th className="py-3 px-4">Cliente / Empresa</th>
                <th className="py-3 px-4">Serial Motor</th>
                <th className="py-3 px-4 text-right">Cobrado</th>
                <th className="py-3 px-4 text-right">Costo</th>
                <th className="py-3 px-4 text-right">Ganancia</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    Cargando ventas...
                  </td>
                </tr>
              ) : approvedSales.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-gray-400">
                    No hay ventas aprobadas en este período.
                  </td>
                </tr>
              ) : (
                approvedSales.map((sale) => {
                  const total = Number(sale.total_usd ?? sale.total ?? 0);
                  const cost = Number(sale.costo_total_usd ?? 0);
                  const profit =
                    sale.ganancia_usd !== undefined && sale.ganancia_usd !== null
                      ? Number(sale.ganancia_usd)
                      : total - cost;
                  const noteNum = formatCorrelativo(sale);

                  return (
                    <tr key={sale.id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {new Date(sale.created_at).toLocaleDateString('es-VE')}
                      </td>
                      <td className="py-3 px-4 font-tech font-bold text-[#1F2937]">
                        #{noteNum}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1F2937]">
                        {sale.cliente_nombre || 'Cliente'}
                      </td>
                      <td className="py-3 px-4 text-xs font-tech text-gray-600">
                        {sale.motor_serial || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-tech font-bold text-[#1F2937]">
                        {formatUSD(total)}
                      </td>
                      <td className="py-3 px-4 text-right font-tech text-gray-500">
                        {formatUSD(cost)}
                      </td>
                      <td className="py-3 px-4 text-right font-tech font-bold text-emerald-600">
                        +{formatUSD(profit)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadPDF(sale)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-xs font-semibold"
                            title="Re-descargar PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === sale.id}
                            onClick={() => handleVoidSale(sale)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-[#E31E24] hover:bg-red-50 text-xs font-semibold disabled:opacity-60"
                            title="Anular venta y devolver stock"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Anular</span>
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
      </div>

      {/* Grid Inferior: Top Repuestos & Cotizaciones Pendientes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Repuestos Más Vendidos del Mes */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center gap-2">
            <Award className="w-5 h-5 text-[#E31E24]" />
            <h3 className="font-heading font-bold text-[#1F2937]">
              Top Repuestos Más Vendidos del Período
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                  <th className="py-2.5 px-4">OEM / Repuesto</th>
                  <th className="py-2.5 px-4 text-center">Unidades</th>
                  <th className="py-2.5 px-4 text-right">Ganancia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {topParts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-gray-400 text-xs">
                      Sin repuestos vendidos en este período.
                    </td>
                  </tr>
                ) : (
                  topParts.map((part) => (
                    <tr key={part.part_number} className="hover:bg-gray-50/70">
                      <td className="py-2.5 px-4">
                        <div className="font-tech font-bold text-xs text-[#E31E24]">
                          {part.part_number}
                        </div>
                        <div className="text-xs font-semibold text-[#1F2937] line-clamp-1">
                          {part.nombre}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-center font-tech font-bold text-[#1F2937]">
                        {part.unidades}
                      </td>
                      <td className="py-2.5 px-4 text-right font-tech font-bold text-emerald-600">
                        +{formatUSD(part.ganancia)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cotizaciones Pendientes de Cierre */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <h3 className="font-heading font-bold text-[#1F2937]">
                Cotizaciones Pendientes de Cierre ({pendingQuotes.length})
              </h3>
            </div>
            <div className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-tech font-bold text-xs">
              En la calle: {formatUSD(pendingQuotesTotal)}
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                  <th className="py-2.5 px-4">N° / Cliente</th>
                  <th className="py-2.5 px-4 text-right">Monto</th>
                  <th className="py-2.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pendingQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-gray-400 text-xs">
                      No hay cotizaciones pendientes de cierre.
                    </td>
                  </tr>
                ) : (
                  pendingQuotes.map((q) => {
                    const num = formatCorrelativo(q);
                    return (
                      <tr key={q.id} className="hover:bg-gray-50/70">
                        <td className="py-2.5 px-4">
                          <div className="font-tech font-bold text-xs text-[#1F2937]">#{num}</div>
                          <div className="text-xs font-semibold text-gray-700 line-clamp-1">
                            {q.cliente_nombre}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-tech font-bold text-[#1F2937]">
                          {formatUSD(q.total_usd ?? q.total ?? 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => handleConvertQuote(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E31E24] hover:bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-60"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            <span>Convertir en Venta</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
