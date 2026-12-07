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
 * Normaliza un número de parte OEM eliminando guiones, espacios y caracteres especiales
 * para búsquedas equivalentes (ej. "1R0750" === "1R-0750").
 */
export function normalizePartNumber(value) {
  if (!value) return '';
  return String(value).replace(/[-\s_./]/g, '').toLowerCase();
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
 * Normaliza un registro de repuesto proveniente de `catalogo_publico_web` o `inventario_rep`.
 */
export function mapRepuesto(row) {
  if (!row) return null;
  const stockQty = Number(row.stock_actual ?? 0);
  const crossRefs = Array.isArray(row.cross_references)
    ? row.cross_references.join(', ')
    : row.cross_references || '';
  const engineApps = Array.isArray(row.aplicacion_motores)
    ? row.aplicacion_motores.join(', ')
    : row.aplicacion_motores || '';

  return {
    id: row.id,
    part_number: row.part_number || '',
    part_number_clean: row.part_number_clean || normalizePartNumber(row.part_number),
    cross_references: crossRefs,
    cross_references_clean: row.cross_references_clean || normalizePartNumber(crossRefs),
    nombre: row.nombre || 'Repuesto Diésel',
    categoria: row.categoria || 'Otros',
    marca_repuesto: row.marca_repuesto || '',
    aplicacion_motores: engineApps,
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
    visible_en_web: row.visible_en_web ?? true,
    forzar_bajo_pedido: Boolean(row.forzar_bajo_pedido),
  };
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
