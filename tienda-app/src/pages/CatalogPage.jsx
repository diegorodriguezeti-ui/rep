import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Filter,
  MessageCircle,
  ExternalLink,
  CheckCircle2,
  Clock,
  Wrench,
  X,
  AlertCircle,
  Star,
  ChevronDown,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ENGINE_BRANDS,
  PART_BRANDS,
  CATEGORIES,
  mapRepuesto,
  buildWhatsAppUrl,
  mergeUniqueOptions,
  matchesPartSearch,
  shouldShowPublicPrice,
  formatPublicPriceValue,
} from '../utils/parts';

const PAGE_SIZE = 12;

export default function CatalogPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [engineBrand, setEngineBrand] = useState('');
  const [category, setCategory] = useState('');
  const [partBrand, setPartBrand] = useState('');
  const [availability, setAvailability] = useState('all'); // 'all' | 'en_stock' | 'bajo_pedido'
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    document.title = 'Catálogo Técnico de Repuestos | REP Store';
    fetchCatalog();
  }, []);

  // Reiniciar paginación a 12 cuando cambia cualquier filtro o búsqueda
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, engineBrand, category, partBrand, availability]);

  async function fetchCatalog() {
    if (!isSupabaseConfigured) {
      setError('Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para cargar el catálogo.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { data, error: sbError } = await supabase
        .from('catalogo_publico_web')
        .select(
          'id, part_number, part_number_clean, cross_references, cross_references_clean, nombre, categoria, marca_repuesto, aplicacion_motores, imagen_url, notas_tecnicas, disponibilidad, destacado, precio_publico_usd'
        )
        .order('destacado', { ascending: false })
        .order('part_number', { ascending: true });

      if (sbError) throw sbError;
      const mapped = (data || []).map(mapRepuesto).filter(Boolean);
      // Garantizar destacados primero incluso si el orden del servidor varía
      mapped.sort((a, b) => Number(b.destacado) - Number(a.destacado));
      setItems(mapped);
    } catch (err) {
      setError(err.message || 'Error cargando el catálogo público.');
    } finally {
      setLoading(false);
    }
  }

  const categoryOptions = useMemo(
    () => mergeUniqueOptions(CATEGORIES, items.map((i) => i.categoria)),
    [items]
  );

  const partBrandOptions = useMemo(
    () => mergeUniqueOptions(PART_BRANDS, items.map((i) => i.marca_repuesto)),
    [items]
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (
        engineBrand &&
        !item.aplicacion_motores.toLowerCase().includes(engineBrand.toLowerCase())
      ) {
        return false;
      }
      if (category && item.categoria.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (partBrand && !item.marca_repuesto.toLowerCase().includes(partBrand.toLowerCase())) {
        return false;
      }
      if (availability === 'en_stock') {
        const matchStock =
          item.disponibilidad === 'en_stock' ||
          (item.disponibilidad !== 'bajo_pedido' && item.en_stock);
        if (!matchStock) return false;
      }
      if (availability === 'bajo_pedido') {
        const matchOrder =
          item.disponibilidad === 'bajo_pedido' ||
          (item.disponibilidad !== 'en_stock' && !item.en_stock);
        if (!matchOrder) return false;
      }

      return matchesPartSearch(item, query);
    });
  }, [items, query, engineBrand, category, partBrand, availability]);

  const displayedItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const remainingCount = Math.max(0, filteredItems.length - displayedItems.length);

  const hasActiveFilters = Boolean(
    query || engineBrand || category || partBrand || availability !== 'all'
  );

  function clearFilters() {
    setQuery('');
    setEngineBrand('');
    setCategory('');
    setPartBrand('');
    setAvailability('all');
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Banner Técnico con Fondo Motor Caterpillar C15 Acert */}
      <div className="rounded-2xl p-6 sm:p-10 text-white mb-8 relative overflow-hidden shadow-lg bg-slate-950">
        <img
          src="/banner-c15.jfif"
          alt="Motor Diésel Caterpillar C15 Acert"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-900/85 to-slate-900/70" />

        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E31E24]/20 border border-[#E31E24]/50 text-xs font-tech uppercase tracking-wider text-red-300 mb-3 backdrop-blur-xs">
            <Wrench className="w-3.5 h-3.5 text-[#E31E24]" />
            REPUESTOS REP STORE
          </div>
          <h1 className="text-2xl sm:text-4xl font-black font-heading tracking-tight mb-2">
            Repuestos Diésel OEM & Aftermarket Premium
          </h1>
          <p className="text-gray-200 text-sm sm:text-base">
            Busca al instante por N° de Parte OEM (ej. <span className="font-tech text-white">1R-0750</span> o{' '}
            <span className="font-tech text-white">1R0750</span>), referencias cruzadas o aplicación de motor.
          </p>
        </div>
      </div>

      {/* Buscador y Filtros */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-6 shadow-sm mb-8 space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por N° de Parte OEM (ej. 1R0750, 1R-0750), referencia cruzada o nombre..."
            className="w-full pl-12 pr-10 py-3.5 rounded-xl border border-gray-300 focus:border-[#E31E24] focus:ring-2 focus:ring-red-100 outline-none text-sm sm:text-base transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <select
            value={engineBrand}
            onChange={(e) => setEngineBrand(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm font-medium focus:border-[#E31E24] outline-none"
          >
            <option value="">Todas las Marcas de Motor</option>
            {ENGINE_BRANDS.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm font-medium focus:border-[#E31E24] outline-none"
          >
            <option value="">Todas las Categorías</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={partBrand}
            onChange={(e) => setPartBrand(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm font-medium focus:border-[#E31E24] outline-none"
          >
            <option value="">Todas las Marcas de Repuesto</option>
            {partBrandOptions.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>
        </div>

        {/* Pills de Disponibilidad + Contador */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'en_stock', label: '🟢 En Stock (Inmediato)' },
              { id: 'bajo_pedido', label: '🟡 Bajo Pedido' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setAvailability(pill.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                  availability === pill.id
                    ? 'bg-[#1F2937] text-white border-[#1F2937] shadow-xs'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-gray-300'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-tech font-bold text-gray-500 uppercase">
              {filteredItems.length} {filteredItems.length === 1 ? 'resultado' : 'resultados'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#E31E24] hover:underline"
              >
                <Filter className="w-3.5 h-3.5" />
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Estado de Error o Carga */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#E31E24] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">No se pudo cargar el catálogo</p>
            <p>{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-200 p-4 animate-pulse space-y-4">
              <div className="h-52 bg-gray-200 rounded-xl" />
              <div className="h-4 bg-gray-200 rounded w-1/3" />
              <div className="h-5 bg-gray-200 rounded w-3/4" />
              <div className="h-10 bg-gray-200 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <p className="text-lg font-heading font-bold text-[#1F2937] mb-2">
            No encontramos repuestos con esos filtros
          </p>
          <p className="text-sm text-gray-500 mb-6">
            Intenta buscar sin guiones o consúltanos directamente por WhatsApp con el serial de tu motor.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-5 py-2.5 rounded-xl border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-50"
              >
                Ver todo el catálogo
              </button>
            )}
            <a
              href={buildWhatsAppUrl({
                part_number: query || 'Consulta General',
                nombre: 'Búsqueda en catálogo REP Store',
                aplicacion_motores: engineBrand,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white text-sm font-bold"
            >
              <MessageCircle className="w-4 h-4" />
              Consultar por WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedItems.map((part) => {
              const mostrarPrecio = shouldShowPublicPrice(part);
              const priceStr = mostrarPrecio
                ? formatPublicPriceValue(part.precio_publico_usd)
                : null;

              return (
              <article
                key={part.id || part.part_number}
                className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
              >
                <Link
                  to={`/repuesto/${encodeURIComponent(part.part_number)}`}
                  className="block h-56 bg-gray-100 overflow-hidden relative group"
                >
                  <img
                    src={part.imagen_url}
                    alt={`${part.part_number} - ${part.nombre}`}
                    loading="lazy"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                  />
                  {part.destacado && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-400/95 text-[#1F2937] text-[11px] font-tech font-bold uppercase shadow-xs">
                      <Star className="w-3 h-3 fill-[#1F2937]" />
                      Destacado
                    </span>
                  )}
                  {part.marca_repuesto && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#1F2937]/90 text-white text-[11px] font-tech font-bold uppercase">
                      {part.marca_repuesto}
                    </span>
                  )}
                </Link>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="mb-3">
                    {mostrarPrecio ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        En Stock · Despacho Inmediato Maracaibo
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Bajo Pedido / Consultar
                      </span>
                    )}
                  </div>

                  <div className="text-xs font-tech font-bold text-[#E31E24] uppercase tracking-wider mb-1">
                    OEM: {part.part_number}
                  </div>

                  <h2 className="text-lg font-bold font-heading text-[#1F2937] leading-snug mb-2 line-clamp-2">
                    {part.nombre}
                  </h2>

                  {part.aplicacion_motores && (
                    <p className="text-xs text-gray-600 mb-3 line-clamp-2">
                      <span className="font-semibold text-gray-800">Compatibilidad:</span>{' '}
                      {part.aplicacion_motores}
                    </p>
                  )}

                  {mostrarPrecio && (
                    <div className="mb-4 pt-2 flex items-baseline gap-1.5">
                      <span className="text-2xl font-black font-heading text-[#1F2937]">
                        ${priceStr}
                      </span>
                      <span className="text-xs font-tech font-bold text-gray-500 uppercase">
                        USD
                      </span>
                    </div>
                  )}

                  <div className="mt-auto pt-4 border-t border-gray-100 grid grid-cols-2 gap-2.5">
                    <Link
                      to={`/repuesto/${encodeURIComponent(part.part_number)}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-300 hover:border-[#1F2937] text-[#1F2937] text-xs font-bold transition"
                    >
                      <span>Ver Ficha Técnica</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                    <a
                      href={buildWhatsAppUrl(part)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#E31E24] hover:bg-[#B91C1C] text-white text-xs font-bold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </article>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-white border border-gray-300 hover:border-[#1F2937] text-[#1F2937] font-heading font-bold text-sm shadow-sm hover:shadow-md transition"
              >
                <span>Mostrar más repuestos ({remainingCount} restantes)</span>
                <ChevronDown className="w-4 h-4 text-[#E31E24]" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
