const SITE_URL = 'https://www.reppartsve.com';
const PUBLIC_COLUMNS =
  'part_number,part_number_clean,cross_references,nombre,categoria,marca_repuesto,aplicacion_motores,imagen_url,notas_tecnicas,disponibilidad,precio_publico_usd';

export const config = {
  matcher: '/repuesto/:path*',
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatList(val) {
  if (Array.isArray(val)) return val.filter(Boolean).join(', ');
  return String(val || '').trim();
}

function parsePublicPrice(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/repuesto\/([^/]+)\/?$/i);
  if (!match) return;

  const decodedPart = decodeURIComponent(match[1]).trim();
  const cleanPart = decodedPart.toUpperCase().replace(/[^A-Z0-9]/g, '');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  let part = null;

  if (supabaseUrl && supabaseKey && decodedPart) {
    const filter = cleanPart
      ? `or=(part_number.ilike.${encodeURIComponent(decodedPart)},part_number_clean.ilike.${encodeURIComponent(cleanPart)})`
      : `part_number=ilike.${encodeURIComponent(decodedPart)}`;

    try {
      const sbRes = await fetch(
        `${supabaseUrl}/rest/v1/catalogo_publico_web?select=${PUBLIC_COLUMNS}&${filter}&limit=1`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );

      if (sbRes.ok) {
        const rows = await sbRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          part = rows[0];
        }
      }
    } catch {
      // Continuar con metadatos de respaldo si Supabase no responde
    }
  }

  // Obtener el HTML compilado de la SPA (/tienda.html generado por vercel-build.mjs)
  const baseRes = await fetch(new URL('/tienda.html', request.url));
  if (!baseRes.ok) return;

  let html = await baseRes.text();

  const partNumber = part?.part_number || decodedPart || 'Repuesto Diésel';
  const partName = part?.nombre || 'Catálogo Técnico de Repuestos Diésel';
  const engines = formatList(part?.aplicacion_motores);
  const crossRefs = formatList(part?.cross_references);

  // REGLA ÚNICA: mostrarPrecioYProduct = precio_publico_usd no nulo, > 0 y disponibilidad === 'en_stock'
  const validPrice = parsePublicPrice(part?.precio_publico_usd);
  const mostrarPrecioYProduct = validPrice !== null && part?.disponibilidad === 'en_stock';
  const priceStr = mostrarPrecioYProduct ? validPrice.toFixed(2) : null;

  const availabilityLabel = mostrarPrecioYProduct
    ? 'En Stock · Despacho Inmediato Maracaibo'
    : 'Bajo Pedido / Consultar';

  const title = part
    ? `${partNumber} - ${partName} | REP Maracaibo`
    : `${partNumber} | REP - Rodriguez Equipment Parts`;

  const description = part
    ? [
        `Repuesto OEM ${partNumber}: ${partName}`,
        mostrarPrecioYProduct ? `Precio: $${priceStr} USD` : '',
        part.marca_repuesto ? `Marca: ${part.marca_repuesto}` : '',
        engines ? `Motores: ${engines}` : '',
        crossRefs ? `Referencias cruzadas: ${crossRefs}` : '',
        `${availabilityLabel}. Envíos a toda Venezuela.`,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Catálogo técnico de repuestos diésel OEM y aftermarket premium para Caterpillar, Cummins y Perkins en Maracaibo, Venezuela.';

  const rawImage = part?.imagen_url || `${SITE_URL}/LOGO.png`;
  const image = rawImage.startsWith('http')
    ? rawImage
    : `${SITE_URL}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;
  const pageUrl = `${SITE_URL}/repuesto/${encodeURIComponent(partNumber)}`;

  // CASO A (con precio): Product completo con offers, price idéntico al visible, USD e InStock
  // CASO B (sin precio): ItemPage sin Product ni offers
  const jsonLd = mostrarPrecioYProduct
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: `${partNumber} - ${partName}`,
        sku: partNumber,
        mpn: partNumber,
        brand: {
          '@type': 'Brand',
          name: part?.marca_repuesto || 'REP / OEM',
        },
        category: part?.categoria || 'Repuestos Diésel',
        description,
        image,
        url: pageUrl,
        offers: {
          '@type': 'Offer',
          url: pageUrl,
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
        name: `${partNumber} - ${partName}`,
        description,
        url: pageUrl,
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: image,
        },
        about: {
          '@type': 'Thing',
          name: `${partNumber} - ${partName}`,
          description,
        },
      };

  const ogType = mostrarPrecioYProduct ? 'product' : 'website';

  const seoHeadTags = `
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(pageUrl)}" />
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="REP - Rodriguez Equipment Parts" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(image)}" />
  <meta property="og:url" content="${escapeHtml(pageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(image)}" />
  <script id="rep-product-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;

  // Reemplazar <title> y <meta name="description"> genéricos de la SPA
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  html = html.replace(/<meta\s+name=["']description["'][\s\S]*?>/i, '');
  html = html.replace(/<\/head>/i, `${seoHeadTags}\n</head>`);

  const seoBodyBlock = `
  <noscript>
    <main style="font-family:sans-serif;max-width:800px;margin:2rem auto;padding:1rem;">
      <h1>${escapeHtml(partNumber)} — ${escapeHtml(partName)}</h1>
      <p>${escapeHtml(description)}</p>
      ${mostrarPrecioYProduct ? `<p><strong>Precio:</strong> $${escapeHtml(priceStr)} USD</p>` : ''}
      <img src="${escapeHtml(image)}" alt="${escapeHtml(`${partNumber} - ${partName}`)}" style="max-width:400px;height:auto;" />
      <ul>
        <li><strong>N° de Parte OEM:</strong> ${escapeHtml(partNumber)}</li>
        ${part?.marca_repuesto ? `<li><strong>Marca:</strong> ${escapeHtml(part.marca_repuesto)}</li>` : ''}
        ${part?.categoria ? `<li><strong>Categoría:</strong> ${escapeHtml(part.categoria)}</li>` : ''}
        ${engines ? `<li><strong>Aplicaciones de Motor:</strong> ${escapeHtml(engines)}</li>` : ''}
        ${crossRefs ? `<li><strong>Referencias Cruzadas:</strong> ${escapeHtml(crossRefs)}</li>` : ''}
        <li><strong>Disponibilidad:</strong> ${escapeHtml(availabilityLabel)}</li>
      </ul>
      ${part?.notas_tecnicas ? `<p><strong>Notas Técnicas:</strong> ${escapeHtml(part.notas_tecnicas)}</p>` : ''}
    </main>
  </noscript>`;

  html = html.replace(/<div id="root"><\/div>/i, `<div id="root"></div>\n${seoBodyBlock}`);

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 's-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
