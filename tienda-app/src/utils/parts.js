export const WHATSAPP_NUMBER = '584146754699';
export const WHATSAPP_DISPLAY = '+58 414 675 4699';

export const ENGINE_BRANDS = ['Caterpillar', 'Cummins', 'Perkins'];
export const PART_BRANDS = ['CAT', 'CTP', 'KMP', 'FP Diesel', 'IPD', 'McBee', 'Kodiak', 'Boyd'];
export const CATEGORIES = [
  'Motor',
  'Combustible',
  'Sellos',
  'Empaques',
  'Arandelas',
  'Bujes',
  'Filtros',
  'Overhauls / Kits',
  'Pistones y Camisas',
  'Conchas y Cojinetes',
  'Inyección y Turbos',
  'Válvulas y Culata',
  'Bombas y Solenoides',
  'Otros',
];

/**
 * Combina listas base con valores existentes en BD eliminando duplicados (case-insensitive).
 */
export function mergeUniqueOptions(baseList = [], dynamicList = []) {
  const seen = new Map();
  for (const raw of [...baseList, ...dynamicList]) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  }
  return Array.from(seen.values());
}

/**
 * Calcula el porcentaje de margen bruto sobre precio de venta.
 */
export function calcMarginPercent(cost, price) {
  const c = Number(cost || 0);
  const p = Number(price || 0);
  if (p <= 0) return 0;
  return ((p - c) / p) * 100;
}

/**
 * Formatea el número correlativo de un documento a 4 dígitos (ej. "0001").
 */
export function formatCorrelativo(docOrValue) {
  if (docOrValue && typeof docOrValue === 'object') {
    const raw =
      docOrValue.numero_correlativo ??
      docOrValue.numero_documento ??
      docOrValue.codigo ??
      docOrValue.id ??
      '';
    return formatCorrelativo(raw);
  }
  if (docOrValue === null || docOrValue === undefined || docOrValue === '') return '0000';
  const str = String(docOrValue).trim();
  if (/^\d+$/.test(str)) {
    return str.padStart(4, '0');
  }
  return str;
}

/**
 * Normaliza un número de parte o referencia eliminando guiones, espacios y caracteres especiales.
 */
export const normalize = (str) => String(str || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function normalizePartNumber(value) {
  return normalize(value).toLowerCase();
}

/**
 * Determina si el repuesto está en stock a partir de `disponibilidad` (vista pública)
 * o `stock_actual` (tabla inventario_rep).
 */
function resolveInStock(row) {
  if (typeof row.disponibilidad === 'boolean') return row.disponibilidad;
  if (typeof row.disponibilidad === 'string') {
    const val = row.disponibilidad.toLowerCase();
    return val.includes('stock') || val.includes('disponible') || val === 'true' || val === 'si';
  }
  return Number(row.stock_actual ?? 0) > 0;
}

/**
 * Parsea `precio_publico_usd` de forma segura. Devuelve null si es nulo, vacío, NaN o <= 0.
 */
export function parsePublicPrice(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

/**
 * Formatea el precio público exacto a 2 decimales (ej. "125.50") para UI y JSON-LD.
 */
export function formatPublicPriceValue(value) {
  const num = parsePublicPrice(value);
  if (num === null) return null;
  return num.toFixed(2);
}

/**
 * REGLA ÚNICA:
 * mostrarPrecioYProduct = precio_publico_usd no nulo, mayor que cero y disponibilidad === 'en_stock'.
 */
export function shouldShowPublicPrice(part) {
  if (!part) return false;
  return parsePublicPrice(part.precio_publico_usd) !== null && part.disponibilidad === 'en_stock';
}

/**
 * Normaliza un registro de repuesto proveniente de `catalogo_publico_web` o `inventario_rep`.
 */
export function mapRepuesto(row) {
  if (!row) return null;
  const stockQty = Number(row.stock_actual ?? 0);
  const crossRefsList = Array.isArray(row.cross_references)
    ? row.cross_references.map((s) => String(s).trim()).filter(Boolean)
    : row.cross_references
      ? String(row.cross_references).split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  const crossRefs = crossRefsList.join(', ');

  const engineAppsList = Array.isArray(row.aplicacion_motores)
    ? row.aplicacion_motores.map((s) => String(s).trim()).filter(Boolean)
    : row.aplicacion_motores
      ? String(row.aplicacion_motores).split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  const engineApps = engineAppsList.join(', ');

  return {
    id: row.id,
    part_number: row.part_number || '',
    part_number_clean: row.part_number_clean || normalize(row.part_number),
    cross_references: crossRefs,
    cross_references_list: crossRefsList,
    cross_references_clean: row.cross_references_clean || normalize(crossRefs),
    nombre: row.nombre || 'Repuesto Diésel',
    categoria: row.categoria || 'Otros',
    marca_repuesto: row.marca_repuesto || '',
    aplicacion_motores: engineApps,
    aplicacion_motores_list: engineAppsList,
    notas_tecnicas: row.notas_tecnicas || '',
    imagen_url: row.imagen_url || '/LOGO.png',
    disponibilidad: row.disponibilidad ?? null,
    en_stock: resolveInStock(row),
    stock_actual: stockQty,
    stock_minimo: Number(row.stock_minimo ?? 0),
    ubicacion_estante: row.ubicacion_estante || '',
    costo_usd: row.costo_usd ?? null,
    precio_detal_usd: row.precio_detal_usd ?? null,
    precio_mayor_usd: row.precio_mayor_usd ?? null,
    precio_publico_usd: parsePublicPrice(row.precio_publico_usd),
    visible_en_web: row.visible_en_web ?? true,
    forzar_bajo_pedido: Boolean(row.forzar_bajo_pedido),
    destacado: Boolean(row.destacado),
  };
}

/**
 * Evalúa si un repuesto coincide con el término de búsqueda en part_number,
 * cross_references, nombre, categoria o aplicacion_motores (ignorando guiones y espacios).
 */
export function matchesPartSearch(item, searchTerm) {
  const raw = String(searchTerm || '').trim().toLowerCase();
  if (!raw) return true;

  const cleanTerm = normalize(searchTerm);

  const partMatch =
    cleanTerm &&
    (normalize(item.part_number).includes(cleanTerm) ||
      normalize(item.part_number_clean).includes(cleanTerm));

  const crossMatch =
    cleanTerm &&
    ((item.cross_references_list || []).some((ref) => normalize(ref).includes(cleanTerm)) ||
      normalize(item.cross_references_clean).includes(cleanTerm));

  const nameMatch = (item.nombre || '').toLowerCase().includes(raw);
  const categoryMatch = (item.categoria || '').toLowerCase().includes(raw);
  const engineMatch = (item.aplicacion_motores_list || []).some(
    (eng) => eng.toLowerCase().includes(raw) || (cleanTerm && normalize(eng).includes(cleanTerm))
  );

  return Boolean(partMatch || crossMatch || nameMatch || categoryMatch || engineMatch);
}

/**
 * Genera el enlace de WhatsApp con mensaje pre-llenado para un repuesto.
 */
export function buildWhatsAppUrl(part, customText) {
  const text =
    customText ||
    `Hola REP, estoy interesado en cotizar el repuesto:\n🔧 N° de Parte OEM: ${part.part_number}\n📦 Descripción: ${part.nombre}${part.aplicacion_motores ? `\n⚙️ Motor: ${part.aplicacion_motores}` : ''}\n¿Tienen disponibilidad y precio?`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

/**
 * Convierte cualquier archivo de imagen a WebP comprimido usando Canvas en el navegador.
 */
export function compressImageToWebP(file, maxSize = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxSize || height > maxSize) {
        const ratio = Math.min(maxSize / width, maxSize / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('No se pudo comprimir la imagen a WebP'));
          resolve(blob);
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Error leyendo la imagen seleccionada'));
    };
    img.src = objectUrl;
  });
}
