import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, TrendingUp } from 'lucide-react';

const SHORT_DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const formatUSD = (val) =>
  `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function SalesTrendChart({ docs = [], selectedPeriod = 'ALL' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [scale, setScale] = useState('mensual'); // 'semanal' | 'mensual' | 'anual'
  const [activeIndex, setActiveIndex] = useState(null);

  // Filtrar todas las ventas aprobadas
  const allApprovedSales = useMemo(
    () =>
      docs.filter((d) => {
        const tipo = (d.tipo_documento || d.tipo || '').toUpperCase();
        const estado = (d.estado || '').toLowerCase();
        return tipo === 'VENTA' && estado === 'aprobada';
      }),
    [docs]
  );

  // Determinar año y mes base según selectedPeriod
  const { targetYear, targetMonth } = useMemo(() => {
    const now = new Date();
    if (selectedPeriod && selectedPeriod !== 'ALL' && /^\d{4}-\d{2}$/.test(selectedPeriod)) {
      const [y, m] = selectedPeriod.split('-').map(Number);
      return { targetYear: y, targetMonth: m - 1 };
    }
    return { targetYear: now.getFullYear(), targetMonth: now.getMonth() };
  }, [selectedPeriod]);

  // Agrupar datos según la escala seleccionada
  const points = useMemo(() => {
    if (scale === 'semanal') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const buckets = [];

      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const dayShort = SHORT_DAYS[d.getDay()];
        const dateShort = `${String(d.getDate()).padStart(2, '0')}/${String(
          d.getMonth() + 1
        ).padStart(2, '0')}`;

        buckets.push({
          key,
          xLabel: `${dayShort} ${dateShort}`,
          tooltipTitle: `${dayShort} ${dateShort}/${d.getFullYear()}`,
          total: 0,
          count: 0,
        });
      }

      const map = new Map(buckets.map((b) => [b.key, b]));
      for (const sale of allApprovedSales) {
        const d = new Date(sale.created_at);
        if (Number.isNaN(d.getTime())) continue;
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const bucket = map.get(key);
        if (bucket) {
          bucket.total += Number(sale.total_usd ?? sale.total ?? 0);
          bucket.count += 1;
        }
      }
      return buckets;
    }

    if (scale === 'mensual') {
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const buckets = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const dayStr = String(day).padStart(2, '0');
        const monthStr = String(targetMonth + 1).padStart(2, '0');
        buckets.push({
          key: day,
          xLabel: dayStr,
          tooltipTitle: `${dayStr}/${monthStr}/${targetYear}`,
          total: 0,
          count: 0,
        });
      }

      for (const sale of allApprovedSales) {
        const d = new Date(sale.created_at);
        if (Number.isNaN(d.getTime())) continue;
        if (d.getFullYear() === targetYear && d.getMonth() === targetMonth) {
          const idx = d.getDate() - 1;
          if (buckets[idx]) {
            buckets[idx].total += Number(sale.total_usd ?? sale.total ?? 0);
            buckets[idx].count += 1;
          }
        }
      }
      return buckets;
    }

    // Anual (12 meses del año seleccionado)
    const buckets = SHORT_MONTHS.map((m, idx) => ({
      key: idx,
      xLabel: m,
      tooltipTitle: `${m} ${targetYear}`,
      total: 0,
      count: 0,
    }));

    for (const sale of allApprovedSales) {
      const d = new Date(sale.created_at);
      if (Number.isNaN(d.getTime())) continue;
      if (d.getFullYear() === targetYear) {
        const idx = d.getMonth();
        if (buckets[idx]) {
          buckets[idx].total += Number(sale.total_usd ?? sale.total ?? 0);
          buckets[idx].count += 1;
        }
      }
    }
    return buckets;
  }, [allApprovedSales, scale, targetYear, targetMonth]);

  // Geometría SVG
  const SVG_W = 860;
  const SVG_H = 260;
  const PAD_L = 54;
  const PAD_R = 24;
  const PAD_T = 36;
  const PAD_B = 34;
  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;

  const { coords, maxVal, peakIndex, linePath, areaPath } = useMemo(() => {
    const rawMax = Math.max(...points.map((p) => p.total), 0);
    const safeMax = rawMax > 0 ? rawMax * 1.15 : 100;
    const peakIdx =
      rawMax > 0 ? points.findIndex((p) => p.total === rawMax) : -1;

    const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;
    const computed = points.map((p, idx) => {
      const x = PAD_L + idx * stepX;
      const y = PAD_T + plotH - (p.total / safeMax) * plotH;
      return { ...p, x, y, idx };
    });

    const lPath = computed
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const aPath =
      computed.length > 0
        ? `${lPath} L ${computed[computed.length - 1].x.toFixed(1)} ${(PAD_T + plotH).toFixed(
            1
          )} L ${computed[0].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} Z`
        : '';

    return {
      coords: computed,
      maxVal: rawMax,
      peakIndex: peakIdx,
      linePath: lPath,
      areaPath: aPath,
    };
  }, [points, plotW, plotH]);

  const activePoint = activeIndex !== null ? coords[activeIndex] : null;
  const peakPoint = peakIndex >= 0 ? coords[peakIndex] : null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Barra superior compacta del acordeón */}
      <div className="px-5 py-3.5 flex items-center justify-between gap-4 bg-white">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-5 h-5 text-[#E31E24]" />
          <span className="font-heading font-bold text-[#1F2937] text-sm sm:text-base">
            📈 Tendencia y Picos de Ventas
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-xs font-bold text-[#1F2937] transition"
        >
          <span>{isOpen ? 'Ocultar Gráfica' : 'Ver Gráfica'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Panel Desplegable */}
      <div
        className={`transition-all duration-300 ease-in-out overflow-hidden ${
          isOpen ? 'max-h-[540px] opacity-100 border-t border-gray-200' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="p-5 space-y-4">
          {/* Selector de Escala Temporal */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-gray-100 p-1">
              {[
                { id: 'semanal', label: 'Semanal' },
                { id: 'mensual', label: 'Mensual' },
                { id: 'anual', label: 'Anual' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setScale(pill.id);
                    setActiveIndex(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    scale === pill.id
                      ? 'bg-[#E31E24] text-white shadow-xs'
                      : 'text-gray-600 hover:text-[#1F2937]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {peakPoint && (
              <div className="text-xs font-tech font-bold text-[#E31E24] bg-red-50 border border-red-200 px-3 py-1 rounded-full">
                Pico Máximo: {formatUSD(peakPoint.total)} ({peakPoint.tooltipTitle})
              </div>
            )}
          </div>

          {/* Gráfica SVG Nativa */}
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="w-full h-56 sm:h-64 overflow-visible select-none"
              onMouseLeave={() => setActiveIndex(null)}
            >
              <defs>
                <linearGradient id="repSalesAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E31E24" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#E31E24" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Líneas horizontales guía */}
              {[0, 0.5, 1].map((ratio) => {
                const y = PAD_T + plotH * (1 - ratio);
                const val = (maxVal > 0 ? maxVal * 1.15 : 100) * ratio;
                return (
                  <g key={ratio}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={SVG_W - PAD_R}
                      y2={y}
                      stroke="#E5E7EB"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={PAD_L - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-gray-400 text-[10px] font-mono"
                    >
                      ${Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {/* Área y Línea */}
              {areaPath && <path d={areaPath} fill="url(#repSalesAreaGradient)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#E31E24"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Etiquetas eje X */}
              {coords.map((pt, idx) => {
                const showLabel =
                  scale !== 'mensual' || idx === 0 || idx === coords.length - 1 || (idx + 1) % 3 === 0;
                if (!showLabel) return null;
                return (
                  <text
                    key={`lbl-${pt.key}`}
                    x={pt.x}
                    y={SVG_H - 10}
                    textAnchor="middle"
                    className="fill-gray-500 text-[10px] font-mono"
                  >
                    {pt.xLabel}
                  </text>
                );
              })}

              {/* Puntos interactivos */}
              {coords.map((pt) => {
                const isPeak = pt.idx === peakIndex;
                const isActive = pt.idx === activeIndex;
                return (
                  <g key={`pt-${pt.key}`}>
                    {/* Área táctil invisible más amplia */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={14}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIndex(pt.idx)}
                      onClick={() => setActiveIndex(pt.idx)}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isPeak ? 6 : isActive ? 5.5 : 3.5}
                      fill={isPeak || isActive ? '#E31E24' : '#FFFFFF'}
                      stroke="#E31E24"
                      strokeWidth={isPeak ? 3 : 2}
                      className="pointer-events-none transition-all"
                    />
                  </g>
                );
              })}

              {/* Etiqueta flotante fija del Pico Máximo */}
              {peakPoint && (
                <g transform={`translate(${peakPoint.x}, ${Math.max(peakPoint.y - 14, 16)})`}>
                  <rect
                    x={-54}
                    y={-18}
                    width={108}
                    height={20}
                    rx={6}
                    fill="#1F2937"
                  />
                  <text
                    x={0}
                    y={-5}
                    textAnchor="middle"
                    className="fill-white text-[10px] font-bold font-mono"
                  >
                    Pico: {formatUSD(peakPoint.total)}
                  </text>
                </g>
              )}
            </svg>

            {/* Tooltip interactivo al pasar cursor o tocar */}
            {activePoint && (
              <div
                className="pointer-events-none absolute top-2 right-2 bg-[#1F2937] text-white rounded-xl px-3.5 py-2 shadow-lg text-xs border border-gray-700"
              >
                <div className="font-tech font-bold text-gray-300">{activePoint.tooltipTitle}</div>
                <div className="font-heading font-black text-sm text-white">
                  {formatUSD(activePoint.total)}
                </div>
                <div className="text-[11px] text-red-300 font-semibold">
                  {activePoint.count} {activePoint.count === 1 ? 'nota emitida' : 'notas emitidas'}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
