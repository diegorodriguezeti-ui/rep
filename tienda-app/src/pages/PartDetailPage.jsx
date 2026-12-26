import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageCircle,
  Share2,
  Copy,
  Check,
  Cpu,
  FileText,
  Layers,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  mapRepuesto,
  normalizePartNumber,
  buildWhatsAppUrl,
  shouldShowPublicPrice,
  formatPublicPriceValue,
} from '../utils/parts';

export default function PartDetailPage() {
  const { part_number } = useParams();
  const decodedPart = decodeURIComponent(part_number || '');

  const [part, setPart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchPart();
  }, [decodedPart]);

  // Inyección dinámica de título, canonical y JSON-LD (Product con Offer si aplica, ItemPage si no)
  useEffect(() => {
    if (!part) return;
    document.title = `${part.part_number} - ${part.nombre} | REP Maracaibo`;

    const canonicalUrl = `https://www.reppartsve.com/repuesto/${encodeURIComponent(part.part_number)}`;
    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const mostrarPrecioYProduct = shouldShowPublicPrice(part);
    const priceStr = mostrarPrecioYProduct
      ? formatPublicPriceValue(part.precio_publico_usd)
      : null;

    const description = [part.nombre, part.aplicacion_motores, part.notas_tecnicas]
      .filter(Boolean)
      .join('. ');

    const jsonLd = mostrarPrecioYProduct
      ? {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: `${part.part_number} - ${part.nombre}`,
          sku: part.part_number,
          mpn: part.part_number,
          brand: {
            '@type': 'Brand',
            name: part.marca_repuesto || 'REP / OEM',
          },
          category: part.categoria || 'Repuestos Diésel',
          description,
          image: part.imagen_url,
          url: canonicalUrl,
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            price: priceStr,
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: {
              '@type': 'Organization',
              name: 'REP - Rodriguez Equipment Parts',
            },
          },
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'ItemPage',
          name: `${part.part_number} - ${part.nombre}`,
          description,
          url: canonicalUrl,
          primaryImageOfPage: {
            '@type': 'ImageObject',
            url: part.imagen_url,
          },
          about: {
            '@type': 'Thing',
            name: `${part.part_number} - ${part.nombre}`,
            description,
          },
        };

    // Reutilizar el nodo inyectado por middleware.js para evitar JSON-LD duplicado
    const scriptId = 'rep-product-jsonld';
    document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
      if (el.id !== scriptId) el.remove();
    });
    let scriptEl = document.getElementById(scriptId);
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(jsonLd);

    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [part]);

  async function fetchPart() {
    if (!isSupabaseConfigured) {
      setError('Supabase no configurado.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const cleanTarget = normalizePartNumber(decodedPart);
      const { data, error: sbError } = await supabase
        .from('catalogo_publico_web')
        .select(
          'id, part_number, part_number_clean, cross_references, cross_references_clean, nombre, categoria, marca_repuesto, aplicacion_motores, imagen_url, notas_tecnicas, disponibilidad, precio_publico_usd'
        )
        .or(`part_number.ilike.${decodedPart},part_number_clean.eq.${cleanTarget}`)
        .limit(1);

      if (sbError) throw sbError;

      if (data && data.length > 0) {
        setPart(mapRepuesto(data[0]));
      } else {
        setError(`No se encontró el repuesto "${decodedPart}" en el catálogo.`);
      }
    } catch (err) {
      setError(err.message || 'Error consultando la ficha técnica.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  }

  const shareWhatsAppUrl = part
    ? `https://wa.me/?text=${encodeURIComponent(
        `Mira esta ficha técnica en REP Store:\n🔧 ${part.part_number} - ${part.nombre}\n🔗 ${window.location.href}`
      )}`
    : '#';

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 animate-pulse grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="h-80 bg-gray-200 rounded-xl" />
          <div className="space-y-4">
            <div className="h-6 bg-gray-200 rounded w-1/3" />
            <div className="h-8 bg-gray-200 rounded w-3/4" />
            <div className="h-24 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !part) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <div className="bg-white rounded-2xl border border-gray-200 p-10 shadow-sm">
          <h1 className="text-2xl font-heading font-black text-[#1F2937] mb-2">Repuesto no encontrado</h1>
          <p className="text-sm text-gray-600 mb-6">{error}</p>
          <Link
            to="/tienda"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#E31E24] text-white text-sm font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al Catálogo
          </Link>
        </div>
      </div>
    );
  }

  const mostrarPrecioYProduct = shouldShowPublicPrice(part);
  const priceStr = mostrarPrecioYProduct
    ? formatPublicPriceValue(part.precio_publico_usd)
    : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="mb-6">
        <Link
          to="/tienda"
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#E31E24] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al Catálogo REP Store
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Foto Ampliada */}
        <div className="bg-gray-50 p-6 sm:p-8 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-gray-200">
          <img
            src={part.imagen_url}
            alt={`${part.part_number} - ${part.nombre}`}
            className="w-full max-h-[460px] object-contain rounded-xl"
          />
        </div>

        {/* Especificaciones Técnicas */}
        <div className="p-6 sm:p-8 flex flex-col">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {mostrarPrecioYProduct ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                En Stock · Despacho Inmediato Maracaibo
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                <Clock className="w-4 h-4" />
                Bajo Pedido / Consultar
              </span>
            )}
            {part.marca_repuesto && (
              <span className="px-3 py-1 rounded-full bg-gray-100 text-[#1F2937] text-xs font-tech font-bold uppercase">
                Marca: {part.marca_repuesto}
              </span>
            )}
          </div>

          <div className="text-sm font-tech font-bold text-[#E31E24] uppercase tracking-wider mb-1">
            N° de Parte OEM: {part.part_number}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black font-heading text-[#1F2937] leading-tight mb-4">
            {part.nombre}
          </h1>

          {mostrarPrecioYProduct && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-baseline justify-between">
              <span className="text-xs font-tech font-bold uppercase text-emerald-800">
                Precio de Venta
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black font-heading text-[#1F2937]">
                  ${priceStr}
                </span>
                <span className="text-xs font-tech font-bold text-gray-600 uppercase">USD</span>
              </div>
            </div>
          )}

          <div className="space-y-4 text-sm flex-1">
            {part.cross_references && (
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <div className="flex items-center gap-2 font-bold text-[#1F2937] mb-1">
                  <Layers className="w-4 h-4 text-[#E31E24]" />
                  <span>Referencias Cruzadas Equivalentes</span>
                </div>
                <p className="font-tech text-gray-700">{part.cross_references}</p>
              </div>
            )}

            {part.aplicacion_motores && (
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <div className="flex items-center gap-2 font-bold text-[#1F2937] mb-1">
                  <Cpu className="w-4 h-4 text-[#E31E24]" />
                  <span>Aplicaciones de Motor</span>
                </div>
                <p className="text-gray-700">{part.aplicacion_motores}</p>
              </div>
            )}

            {part.notas_tecnicas && (
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <div className="flex items-center gap-2 font-bold text-[#1F2937] mb-1">
                  <FileText className="w-4 h-4 text-[#E31E24]" />
                  <span>Notas Técnicas</span>
                </div>
                <p className="text-gray-700 whitespace-pre-line">{part.notas_tecnicas}</p>
              </div>
            )}
          </div>

          {/* Botones de Acción */}
          <div className="mt-8 pt-6 border-t border-gray-200 space-y-3">
            <a
              href={buildWhatsAppUrl(part)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white font-heading font-bold text-base shadow-lg shadow-red-600/20 transition"
            >
              <MessageCircle className="w-5 h-5" />
              <span>Cotizar este Repuesto por WhatsApp</span>
            </a>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-sm font-semibold text-gray-700 transition"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Enlace copiado' : 'Copiar Link Ficha'}</span>
              </button>

              <a
                href={shareWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-sm font-semibold text-gray-700 transition"
              >
                <Share2 className="w-4 h-4" />
                <span>Compartir por WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
