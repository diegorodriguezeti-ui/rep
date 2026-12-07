const SITE_URL = 'https://reppartsve.com';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default async function handler(req, res) {
  const { part_number } = req.query;
  const decodedPart = decodeURIComponent(part_number || '').trim();

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  let part = null;

  if (supabaseUrl && supabaseKey && decodedPart) {
    const cleanPart = decodedPart.replace(/[-\s_./]/g, '').toLowerCase();
    try {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/catalogo_publico_web?select=part_number,part_number_clean,nombre,marca_repuesto,aplicacion_motores,imagen_url,notas_tecnicas,disponibilidad&or=(part_number.ilike.${encodeURIComponent(decodedPart)},part_number_clean.eq.${encodeURIComponent(cleanPart)})&limit=1`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );

      if (response.ok) {
        const rows = await response.json();
        if (rows && rows.length > 0) {
          part = rows[0];
        }
      }
    } catch {
      // Fallback a meta tags genéricos de REP
    }
  }

  const title = part
    ? `${part.part_number} — ${part.nombre} | REP Store`
    : `${decodedPart || 'Repuesto Diésel'} | REP - Rodriguez Equipment Parts`;

  const description = part
    ? [
        `Repuesto OEM ${part.part_number}`,
        part.marca_repuesto ? `Marca: ${part.marca_repuesto}` : '',
        part.aplicacion_motores ? `Motores: ${part.aplicacion_motores}` : '',
        part.disponibilidad ? `Disponibilidad: ${part.disponibilidad}` : '',
        'REP Store Maracaibo · Envíos a toda Venezuela.',
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Catálogo técnico de repuestos diésel OEM y aftermarket premium para Caterpillar, Cummins y Perkins en Maracaibo, Venezuela.';

  const image = part?.imagen_url || `${SITE_URL}/LOGO.png`;
  const pageUrl = `${SITE_URL}/repuesto/${encodeURIComponent(decodedPart)}`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="REP - Rodriguez Equipment Parts" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(image)}" />
  <meta property="og:url" content="${escapeHtml(pageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(image)}" />
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(description)}</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(html);
}
