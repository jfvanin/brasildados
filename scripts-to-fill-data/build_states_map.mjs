#!/usr/bin/env node
/**
 * build_states_map.mjs — gera web/src/data/brazilStatesMap.json (caminhos SVG das 27 UFs).
 *
 * Fonte: API de malhas do IBGE, geometria oficial com qualidade "minima" (já simplificada pelo IBGE):
 *   https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=UF&formato=application/vnd.geo+json&qualidade=minima
 *
 * Roda uma vez (ou quando o IBGE mudar a malha); o site nunca busca a malha em tempo de execução.
 * Projeção equiretangular com correção de cos(latitude média), suficiente para um mapa temático.
 *
 * Uso: node scripts-to-fill-data/build_states_map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UF_BY_CODE } from './lib/state_sources.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '../web/src/data/brazilStatesMap.json');
const SOURCE = 'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=UF&formato=application/vnd.geo+json&qualidade=minima';
const WIDTH = 600;
const PRECISION = 1; // casas decimais no SVG

const res = await fetch(SOURCE, { headers: { Accept: 'application/vnd.geo+json' }, signal: AbortSignal.timeout(90_000) });
if (!res.ok) throw new Error(`HTTP ${res.status} em ${SOURCE}`);
const geo = await res.json();
if (geo.type !== 'FeatureCollection' || geo.features.length !== 27) throw new Error('Malha inesperada: esperava 27 UFs');

const rings = f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat();
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (const f of geo.features) for (const ring of rings(f)) for (const [x, y] of ring) {
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const k = Math.cos(((minY + maxY) / 2) * Math.PI / 180);
const scale = WIDTH / ((maxX - minX) * k);
const height = Math.ceil((maxY - minY) * scale);
const round = n => Number(n.toFixed(PRECISION));
const project = ([lon, lat]) => [round((lon - minX) * k * scale), round((maxY - lat) * scale)];

const states = {};
for (const f of geo.features) {
  const code = Number(f.properties.codarea);
  const uf = UF_BY_CODE.get(code);
  if (!uf) throw new Error(`codarea desconhecido: ${f.properties.codarea}`);
  const d = rings(f).map(ring => {
    const pts = [];
    for (const p of ring.map(project)) {
      const last = pts.at(-1);
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
    }
    return pts.length >= 3 ? `M${pts.map(p => p.join(',')).join('L')}Z` : '';
  }).join('');
  states[uf.uf] = d;
}

const out = { source: SOURCE, viewBox: `0 0 ${WIDTH} ${height}`, states };
fs.writeFileSync(OUT_FILE, `${JSON.stringify(out, null, 1)}\n`);
console.log(`✅ ${path.relative(process.cwd(), OUT_FILE)} — ${Object.keys(states).length} UFs, ${(fs.statSync(OUT_FILE).size / 1024).toFixed(0)} KB`);
