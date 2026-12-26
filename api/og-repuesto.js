const SITE_URL = 'https://www.reppartsve.com';
const PUBLIC_COLUMNS =
  'part_number,part_number_clean,cross_references,nombre,categoria,marca_repuesto,aplicacion_motores,imagen_url,notas_tecnicas,disponibilidad,precio_publico_usd';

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

module.exports = async function handler(req, res) {
  const rawParam = req.query?.part_number || '';
  const decodedPart = decodeURIComponent(String(rawParam)).trim();

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  let part = null;

  if (supabaseUrl && supabaseKey && decodedPart) {
    const cleanPart = decodedPart.replace(/[^a-zA-Z0-9]/g, '');
    const filter = cleanPart
      ? `or=(part_number.ilike.${encodeURIComponent(decodedPart)},part_number_clean.ilike.${encodeURIComponent(cleanPart)})`
      : `part_number=ilike.${encodeURIComponent(decodedPart)}`;

    try {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/catalogo_publico_web?select=${PUBLIC_COLUMNS}&${filter}&limit=1`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );

      if (response.ok) {
        const rows = await response.json();
        if (Array.isArray(rows) && rows.length > 0) {
          part = rows[0];
        }
      }
    } catch {
      // Fallback a meta tags genéricos de REP si falla la consulta
    }
  }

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

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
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
  <script id="rep-product-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <main>
    <h1>${escapeHtml(partNumber)} — ${escapeHtml(partName)}</h1>
    <p>${escapeHtml(description)}</p>
    ${mostrarPrecioYProduct ? `<p><strong>Precio:</strong> $${escapeHtml(priceStr)} USD</p>` : ''}
    <img src="${escapeHtml(image)}" alt="${escapeHtml(`${partNumber} - ${partName}`)}" />
    <section>
      <h2>Ficha Técnica del Repuesto</h2>
      <ul>
        <li><strong>N° de Parte OEM:</strong> ${escapeHtml(partNumber)}</li>
        ${part?.marca_repuesto ? `<li><strong>Marca:</strong> ${escapeHtml(part.marca_repuesto)}</li>` : ''}
        ${part?.categoria ? `<li><strong>Categoría:</strong> ${escapeHtml(part.categoria)}</li>` : ''}
        ${engines ? `<li><strong>Aplicaciones de Motor:</strong> ${escapeHtml(engines)}</li>` : ''}
        ${crossRefs ? `<li><strong>Referencias Cruzadas:</strong> ${escapeHtml(crossRefs)}</li>` : ''}
        <li><strong>Disponibilidad:</strong> ${escapeHtml(availabilityLabel)}</li>
      </ul>
      ${part?.notas_tecnicas ? `<p><strong>Notas Técnicas:</strong> ${escapeHtml(part.notas_tecnicas)}</p>` : ''}
    </section>
    <p><a href="${escapeHtml(pageUrl)}">Ver ficha interactiva en REP Store</a></p>
  </main>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'User-Agent');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(html);
};
