const SITE_URL = 'https://reppartsve.com';

export default async function handler(req, res) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  let partUrls = [];

  if (supabaseUrl && supabaseKey) {
    try {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/catalogo_publico_web?select=part_number`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );

      if (response.ok) {
        const rows = await response.json();
        partUrls = (rows || [])
          .filter((r) => r.part_number)
          .map(
            (r) => `  <url>
    <loc>${SITE_URL}/repuesto/${encodeURIComponent(r.part_number)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
          );
      }
    } catch {
      // Fallback silencioso a URLs base
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE_URL}/tienda</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
${partUrls.join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(xml);
}
