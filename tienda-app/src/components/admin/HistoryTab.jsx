import { useEffect, useState } from 'react';
import { Download, ArrowRightCircle, RefreshCw, FileText, ArrowLeftRight } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatCorrelativo } from '../../utils/parts';
import { generateRepDocumentPDF } from '../../utils/pdfGenerator';

export default function HistoryTab({ refreshSignal }) {
  const [view, setView] = useState('documentos'); // 'documentos' | 'kardex'
  const [docs, setDocs] = useState([]);
  const [movs, setMovs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [convertingId, setConvertingId] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    loadData();
  }, [refreshSignal, view]);

  async function loadData() {
    setLoading(true);
    if (view === 'documentos') {
      const { data, error } = await supabase
        .from('documentos_rep')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!error && data) setDocs(data);
    } else {
      const { data, error } = await supabase
        .from('kardex_movimientos')
        .select('*, inventario_rep(part_number, nombre)')
        .order('created_at', { ascending: false })
        .limit(150);
      if (!error && data) setMovs(data);
    }
    setLoading(false);
  }

  function handleDownloadPDF(docRow) {
    generateRepDocumentPDF({
      tipo: docRow.tipo_documento || docRow.tipo,
      numeroDocumento: formatCorrelativo(docRow),
      fecha: docRow.created_at,
      cliente: {
        nombre: docRow.cliente_nombre,
        rif: docRow.cliente_rif,
        telefono: docRow.cliente_telefono,
        motor_serial: docRow.motor_serial,
      },
      items: docRow.items || [],
      notas: docRow.notas || '',
    });
  }

  async function handleConvertToSale(docRow) {
    const corr = formatCorrelativo(docRow);
    if (
      !window.confirm(
        `¿Convertir la cotización #${corr} en VENTA y descontar stock?`
      )
    ) {
      return;
    }
    setConvertingId(docRow.id);
    setFeedback('');
    try {
      const { data, error } = await supabase.rpc('procesar_documento_rep', {
        p_tipo: 'VENTA',
        p_cliente_nombre: docRow.cliente_nombre,
        p_cliente_rif: docRow.cliente_rif || null,
        p_cliente_telefono: docRow.cliente_telefono || null,
        p_motor_serial: docRow.motor_serial || null,
        p_notas: `Convertida desde cotización #${corr}`,
        p_items: docRow.items || [],
      });

      if (error) throw error;

      const rawDoc = Array.isArray(data) ? data[0] : data;
      const numeroDocumento = formatCorrelativo(rawDoc);

      generateRepDocumentPDF({
        tipo: 'VENTA',
        numeroDocumento,
        fecha: new Date(),
        cliente: {
          nombre: docRow.cliente_nombre,
          rif: docRow.cliente_rif,
          telefono: docRow.cliente_telefono,
          motor_serial: docRow.motor_serial,
        },
        items: docRow.items || [],
        notas: `Convertida desde cotización #${corr}`,
      });

      setFeedback(`Cotización #${corr} convertida en Venta #${numeroDocumento} y stock descontado.`);
      await loadData();
    } catch (err) {
      setFeedback(`Error convirtiendo cotización: ${err.message}`);
    } finally {
      setConvertingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setView('documentos')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              view === 'documentos' ? 'bg-[#1F2937] text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Documentos (`documentos_rep`)</span>
          </button>
          <button
            type="button"
            onClick={() => setView('kardex')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              view === 'kardex' ? 'bg-[#1F2937] text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Kardex (`kardex_movimientos`)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold hover:bg-gray-50 bg-white"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualizar</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-gray-100 border border-gray-200 text-xs font-semibold text-[#1F2937]">
          {feedback}
        </div>
      )}

      {view === 'documentos' ? (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                <th className="py-3 px-4">N° Correlativo</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Cliente / RIF</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-500">
                    Cargando documentos...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    Aún no hay cotizaciones ni ventas registradas.
                  </td>
                </tr>
              ) : (
                docs.map((docRow) => {
                  const isVenta = (docRow.tipo_documento || docRow.tipo) === 'VENTA';
                  const corr = formatCorrelativo(docRow);
                  return (
                    <tr key={docRow.id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 font-tech font-bold text-[#1F2937]">
                        #{corr}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            isVenta
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {isVenta ? 'VENTA' : 'COTIZACIÓN'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1F2937]">{docRow.cliente_nombre}</div>
                        <div className="text-xs text-gray-500">{docRow.cliente_rif || 'Sin RIF'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {new Date(docRow.created_at).toLocaleDateString('es-VE')}
                      </td>
                      <td className="py-3 px-4 text-right font-tech font-bold">
                        ${Number(docRow.total_usd ?? docRow.total ?? 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadPDF(docRow)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          {!isVenta && (
                            <button
                              type="button"
                              disabled={convertingId === docRow.id}
                              onClick={() => handleConvertToSale(docRow)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E31E24] hover:bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-60"
                            >
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                              <span>
                                {convertingId === docRow.id
                                  ? 'Convirtiendo...'
                                  : 'Convertir Cotización en Venta'}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">N° Parte / Repuesto</th>
                <th className="py-3 px-4">Tipo Movimiento</th>
                <th className="py-3 px-4 text-center">Cantidad</th>
                <th className="py-3 px-4">Motivo / Referencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-500">
                    Cargando movimientos de kardex...
                  </td>
                </tr>
              ) : movs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-400">
                    No hay movimientos registrados en `kardex_movimientos`.
                  </td>
                </tr>
              ) : (
                movs.map((m) => {
                  const partNumber = m.inventario_rep?.part_number || m.part_number || '—';
                  const partName = m.inventario_rep?.nombre || '';

                  return (
                    <tr key={m.id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 text-xs text-gray-600">
                        {m.created_at ? new Date(m.created_at).toLocaleString('es-VE') : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-tech font-bold text-[#E31E24] text-xs">
                          {partNumber}
                        </div>
                        {partName && (
                          <div className="text-xs font-medium text-[#1F2937] line-clamp-1">
                            {partName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-bold uppercase text-[#1F2937]">
                        {m.tipo || m.tipo_movimiento || 'MOVIMIENTO'}
                      </td>
                      <td className="py-3 px-4 text-center font-tech font-bold">
                        {m.cantidad ?? m.delta ?? 0}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-700 font-medium">
                        {m.canal || m.motivo || m.referencia || m.notas || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
