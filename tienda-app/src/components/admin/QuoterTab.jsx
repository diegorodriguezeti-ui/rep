import { useEffect, useState } from 'react';
import { Search, Plus, Trash2, FileText, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { mapRepuesto, normalizePartNumber, formatCorrelativo } from '../../utils/parts';
import { generateRepDocumentPDF } from '../../utils/pdfGenerator';

export default function QuoterTab({ onDocumentProcessed }) {
  const [inventory, setInventory] = useState([]);
  const [search, setSearch] = useState('');

  const [cliente, setCliente] = useState({
    nombre: '',
    rif: '',
    telefono: '',
    motor_serial: '',
  });
  const [notas, setNotas] = useState('');
  const [cart, setCart] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    loadInventory();
  }, []);

  async function loadInventory() {
    const { data } = await supabase
      .from('inventario_rep')
      .select('id, part_number, part_number_clean, nombre, stock_actual, precio_detal_usd')
      .order('part_number', { ascending: true });
    if (data) setInventory(data.map(mapRepuesto));
  }

  const searchResults = search.trim()
    ? inventory
        .filter((item) => {
          const q = normalizePartNumber(search);
          return (
            (item.part_number_clean || normalizePartNumber(item.part_number)).includes(q) ||
            item.nombre.toLowerCase().includes(search.toLowerCase())
          );
        })
        .slice(0, 6)
    : [];

  function addToCart(item) {
    const defaultPrice = Number(item.precio_detal_usd || 0);

    setCart((prev) => {
      const existing = prev.find((c) => c.repuesto_id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.repuesto_id === item.id ? { ...c, cantidad: c.cantidad + 1 } : c
        );
      }
      return [
        ...prev,
        {
          repuesto_id: item.id,
          part_number: item.part_number,
          nombre: item.nombre,
          stock_actual: item.stock_actual,
          cantidad: 1,
          precio_unitario: defaultPrice,
        },
      ];
    });
    setSearch('');
  }

  function updateCartItem(id, field, value) {
    setCart((prev) =>
      prev.map((item) => (item.repuesto_id === id ? { ...item, [field]: value } : item))
    );
  }

  function removeCartItem(id) {
    setCart((prev) => prev.filter((item) => item.repuesto_id !== id));
  }

  const total = cart.reduce(
    (sum, item) => sum + Number(item.cantidad || 1) * Number(item.precio_unitario || 0),
    0
  );

  async function processDocument(tipo) {
    if (!cliente.nombre.trim()) {
      setMessage({ type: 'error', text: 'Ingresa el nombre del cliente o empresa.' });
      return;
    }
    if (cart.length === 0) {
      setMessage({ type: 'error', text: 'Agrega al menos un repuesto al documento.' });
      return;
    }

    setProcessing(true);
    setMessage({ type: '', text: '' });

    try {
      const itemsPayload = cart.map((c) => ({
        repuesto_id: c.repuesto_id,
        part_number: c.part_number,
        nombre: c.nombre,
        cantidad: Number(c.cantidad || 1),
        precio_unitario: Number(c.precio_unitario || 0),
      }));

      const { data, error } = await supabase.rpc('procesar_documento_rep', {
        p_tipo: tipo, // 'COTIZACION' | 'VENTA'
        p_cliente_nombre: cliente.nombre.trim(),
        p_cliente_rif: cliente.rif.trim() || null,
        p_cliente_telefono: cliente.telefono.trim() || null,
        p_motor_serial: cliente.motor_serial.trim() || null,
        p_notas: notas.trim() || null,
        p_items: itemsPayload,
      });

      if (error) throw error;

      const rawDoc = Array.isArray(data) ? data[0] : data;
      const numeroDocumento = formatCorrelativo(rawDoc);

      generateRepDocumentPDF({
        tipo,
        numeroDocumento,
        fecha: new Date(),
        cliente,
        items: itemsPayload,
        notas,
      });

      setMessage({
        type: 'success',
        text:
          tipo === 'VENTA'
            ? `Venta #${numeroDocumento} registrada, stock descontado y PDF descargado.`
            : `Cotización #${numeroDocumento} generada y PDF descargado (sin descuento de stock).`,
      });

      if (tipo === 'VENTA') {
        await loadInventory();
      }
      onDocumentProcessed?.();
    } catch (err) {
      setMessage({
        type: 'error',
        text: `Error procesando ${tipo}: ${err.message}`,
      });
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Columna Izquierda: Buscador y Datos Cliente */}
      <div className="lg:col-span-1 space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
          <h3 className="font-heading font-bold text-[#1F2937]">1. Datos del Cliente / Equipo</h3>
          <div className="space-y-3 text-sm">
            <div>
              <label className="block font-semibold mb-1">Cliente / Empresa *</label>
              <input
                value={cliente.nombre}
                onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })}
                placeholder="Ej. Constructora Zulia C.A."
                className="w-full px-3 py-2 rounded-xl border border-gray-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">RIF / C.I.</label>
                <input
                  value={cliente.rif}
                  onChange={(e) => setCliente({ ...cliente, rif: e.target.value })}
                  placeholder="J-12345678-9"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Teléfono</label>
                <input
                  value={cliente.telefono}
                  onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })}
                  placeholder="0414-0000000"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Serial / Modelo de Motor</label>
              <input
                value={cliente.motor_serial}
                onChange={(e) => setCliente({ ...cliente, motor_serial: e.target.value })}
                placeholder="Ej. CAT C15 - BXS12345"
                className="w-full px-3 py-2 rounded-xl border border-gray-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Observaciones</label>
              <textarea
                rows={2}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Condiciones de entrega, envío, etc."
                className="w-full px-3 py-2 rounded-xl border border-gray-300"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-[#1F2937]">2. Agregar Piezas</h3>
            <span className="text-[11px] font-tech font-bold uppercase text-gray-400">
              Precio Venta Detal
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar OEM o nombre..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-300 text-sm"
            />
          </div>

          {searchResults.length > 0 && (
            <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-60 overflow-y-auto">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addToCart(item)}
                  className="w-full text-left p-2.5 hover:bg-gray-50 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-tech font-bold text-[#E31E24]">{item.part_number}</div>
                    <div className="font-semibold text-[#1F2937] line-clamp-1">{item.nombre}</div>
                    <div className="text-gray-500">
                      Stock: {item.stock_actual} · Detal: ${Number(item.precio_detal_usd || 0).toFixed(2)}
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-[#E31E24] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Columna Derecha: Detalle del Documento y Botones */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 shadow-sm flex flex-col">
        <h3 className="font-heading font-bold text-lg text-[#1F2937] mb-4">
          3. Detalle del Documento
        </h3>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-xs font-tech uppercase text-gray-500">
                <th className="py-2.5 pr-3">N° Parte / Descripción</th>
                <th className="py-2.5 px-2 w-20 text-center">Cant.</th>
                <th className="py-2.5 px-2 w-28 text-right">Precio ($)</th>
                <th className="py-2.5 px-2 w-28 text-right">Subtotal</th>
                <th className="py-2.5 pl-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cart.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-400">
                    Busca y selecciona piezas a la izquierda para armar la cotización o venta.
                  </td>
                </tr>
              ) : (
                cart.map((item) => (
                  <tr key={item.repuesto_id}>
                    <td className="py-3 pr-3">
                      <div className="font-tech font-bold text-xs text-[#E31E24]">
                        {item.part_number}
                      </div>
                      <div className="font-medium text-[#1F2937]">{item.nombre}</div>
                      <div className="text-[11px] text-gray-400">
                        Stock disponible: {item.stock_actual}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <input
                        type="number"
                        min="1"
                        value={item.cantidad}
                        onChange={(e) =>
                          updateCartItem(item.repuesto_id, 'cantidad', Math.max(1, Number(e.target.value)))
                        }
                        className="w-full px-2 py-1 rounded-lg border border-gray-300 text-center font-tech"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.precio_unitario}
                        onChange={(e) =>
                          updateCartItem(item.repuesto_id, 'precio_unitario', Number(e.target.value))
                        }
                        className="w-full px-2 py-1 rounded-lg border border-gray-300 text-right font-tech"
                      />
                    </td>
                    <td className="py-3 px-2 text-right font-tech font-bold">
                      ${(Number(item.cantidad) * Number(item.precio_unitario)).toFixed(2)}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeCartItem(item.repuesto_id)}
                        className="p-1 text-gray-400 hover:text-[#E31E24]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 pt-5 border-t border-gray-200 space-y-4">
          <div className="flex items-center justify-between text-lg font-heading font-black">
            <span>TOTAL DOCUMENTO:</span>
            <span className="text-[#E31E24] font-tech text-2xl">${total.toFixed(2)}</span>
          </div>

          {message.text && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                message.type === 'error'
                  ? 'bg-red-50 text-red-800 border border-red-200'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {message.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {/* DOS BOTONES DIFERENCIADOS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={processing}
              onClick={() => processDocument('COTIZACION')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#1F2937] hover:bg-gray-800 text-white font-bold text-sm shadow-sm transition disabled:opacity-60"
            >
              <FileText className="w-4 h-4" />
              <span>Generar Cotización PDF</span>
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={() => processDocument('VENTA')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white font-bold text-sm shadow-sm transition disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Registrar Venta y Descargar PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
