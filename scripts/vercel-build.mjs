import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const tiendaDir = path.join(rootDir, 'tienda-app');
const outDir = path.join(rootDir, 'dist');

// 1. Instalar y compilar tienda-app
execSync('npm install && npm run build', { cwd: tiendaDir, stdio: 'inherit' });

// 2. Preparar carpeta dist unificada
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 3. Copiar landing page estática y archivos de verificación en raíz
fs.copyFileSync(path.join(rootDir, 'index.html'), path.join(outDir, 'index.html'));
for (const entry of fs.readdirSync(rootDir)) {
  if (/^google.*\.html$/i.test(entry) || entry === 'robots.txt') {
    fs.copyFileSync(path.join(rootDir, entry), path.join(outDir, entry));
  }
}
for (const folder of ['assets', 'css', 'js']) {
  const src = path.join(rootDir, folder);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(outDir, folder), { recursive: true });
  }
}

// 4. Copiar SPA compilada de tienda-app (sin colisionar con index.html ni assets/)
const tiendaDist = path.join(tiendaDir, 'dist');
fs.copyFileSync(path.join(tiendaDist, 'index.html'), path.join(outDir, 'tienda.html'));
for (const entry of fs.readdirSync(tiendaDist)) {
  if (entry === 'index.html') continue;
  fs.cpSync(path.join(tiendaDist, entry), path.join(outDir, entry), { recursive: true });
}

console.log('Build unificado de REP + tienda-app completado en /dist');
