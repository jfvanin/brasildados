#!/usr/bin/env node
/**
 * update_data.mjs — atualização automática de web/src/dados_brasil.json
 *
 * Lê web/src/data/indicatorSources.json e, para cada indicador com
 * `update.provider` automático, busca a série direto na fonte oficial:
 *
 *   worldbank  → api.worldbank.org (Brasil, média mundial "WLD" e América Latina e Caribe "LCN")
 *   bcb        → api.bcb.gov.br (SGS), último valor de cada ano completo
 *   sidra_ipca → apisidra.ibge.gov.br, tabela 1737, IPCA acumulado em 12 meses (dezembro)
 *   owid       → github.com/owid/co2-data (Brasil e "World")
 *   hdr        → CSV mais recente do Relatório de Desenvolvimento Humano (PNUD; mundo e "ZZH.LAC")
 *   manual     → ignorado (aparece no relatório como "atualização manual")
 *
 * Regras de segurança:
 *   - Só altera anos que já existem no JSON (anos novos exigem dados de governo → manual).
 *   - Nunca apaga valores: se a fonte não retorna um ano, o valor atual é mantido.
 *   - Se uma fonte falhar, o indicador inteiro é ignorado e a falha vai para o relatório.
 *   - Revisões acima de 5% são destacadas no relatório para revisão humana no PR.
 *
 * Uso:
 *   node scripts-to-fill-data/update_data.mjs [--dry-run] [--report caminho.md] [--only chave1,chave2]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, '../web/src/dados_brasil.json');
const SOURCES_FILE = path.join(__dirname, '../web/src/data/indicatorSources.json');

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const REPORT_FILE = args.includes('--report') ? args[args.indexOf('--report') + 1] : null;
const ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;

const CURRENT_YEAR = new Date().getFullYear();
const FIRST_YEAR = 1990;
const BIG_REVISION = 0.05;
const USER_AGENT = 'brasildados-data-updater (+https://github.com/jfvanin/brasildados)';

// ─────────────────────────────────────────────────────────────────────────────
// HTTP
// ─────────────────────────────────────────────────────────────────────────────
async function fetchText(url, { retries = 3 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastError;
}

const fetchJSON = async url => JSON.parse(await fetchText(url));

// Minimal RFC 4180 line parser (handles quoted fields with commas)
function parseCsvLine(line) {
  const out = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(field); field = ''; }
    else field += c;
  }
  out.push(field);
  return out;
}

const toNumber = raw => {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// ─────────────────────────────────────────────────────────────────────────────
// Providers — each returns { [year]: number }
// ─────────────────────────────────────────────────────────────────────────────
const worldBankCache = new Map();
async function worldBank(code, country = 'BRA') {
  const key = `${country}:${code}`;
  if (!worldBankCache.has(key)) {
    worldBankCache.set(key, (async () => {
      const url = `https://api.worldbank.org/v2/country/${country}/indicator/${code}?format=json&per_page=500&date=${FIRST_YEAR}:${CURRENT_YEAR}`;
      const json = await fetchJSON(url);
      if (!Array.isArray(json) || !Array.isArray(json[1])) {
        throw new Error(`Resposta inesperada do Banco Mundial para ${code}: ${JSON.stringify(json).slice(0, 200)}`);
      }
      const series = {};
      for (const item of json[1]) {
        const value = toNumber(item.value);
        if (value !== null) series[item.date] = value;
      }
      return series;
    })());
  }
  return worldBankCache.get(key);
}

// ISO3 codes of the World Bank "Latin America & Caribbean" region (LCN).
let latamCountries;
async function latamIso3() {
  latamCountries ??= (async () => {
    const json = await fetchJSON('https://api.worldbank.org/v2/country?region=LCN&format=json&per_page=100');
    if (!Array.isArray(json?.[1]) || !json[1].length) throw new Error('Lista de países LCN vazia no Banco Mundial');
    return new Set(json[1].map(c => c.id));
  })();
  return latamCountries;
}

// Simple mean of the LCN member countries reporting each year (same method as the hand-made global Gini mean).
const MIN_COUNTRIES = 5;
async function worldBankLatamCountryMean(code) {
  const members = await latamIso3();
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&date=${FIRST_YEAR}:${CURRENT_YEAR}`;
  const json = await fetchJSON(url);
  if (!Array.isArray(json?.[1])) throw new Error(`Resposta inesperada do Banco Mundial para ${code}`);
  const byYear = {};
  for (const item of json[1]) {
    const value = toNumber(item.value);
    if (value !== null && members.has(item.countryiso3code)) (byYear[item.date] ??= []).push(value);
  }
  const series = {};
  for (const [year, values] of Object.entries(byYear)) {
    if (values.length >= MIN_COUNTRIES) series[year] = values.reduce((a, b) => a + b, 0) / values.length;
  }
  return series;
}

// SGS limits daily series to 10-year windows, so query in 5-year chunks.
async function bcb(code) {
  const observations = [];
  for (let start = FIRST_YEAR; start < CURRENT_YEAR; start += 5) {
    const end = Math.min(start + 4, CURRENT_YEAR - 1);
    const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&dataInicial=01/01/${start}&dataFinal=31/12/${end}`;
    let chunk;
    try {
      chunk = await fetchJSON(url);
    } catch (error) {
      // SGS answers 404 for windows before the series starts; anything else is a real failure.
      if (String(error.message).includes('HTTP 404')) continue;
      throw error;
    }
    if (Array.isArray(chunk)) observations.push(...chunk);
    await new Promise(r => setTimeout(r, 300));
  }

  // Last observation of each complete year, only if the year reached December.
  const lastByYear = {};
  for (const { data, valor } of observations) {
    const [day, month, year] = data.split('/').map(Number);
    const value = toNumber(valor);
    if (value === null) continue;
    const stamp = year * 10000 + month * 100 + day;
    if (!lastByYear[year] || stamp > lastByYear[year].stamp) lastByYear[year] = { stamp, month, value };
  }
  const series = {};
  for (const [year, { month, value }] of Object.entries(lastByYear)) {
    if (month === 12 && Number(year) < CURRENT_YEAR) series[year] = value;
  }
  return series;
}

async function sidraIpca() {
  const rows = await fetchJSON('https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2265/p/all');
  const series = {};
  for (const row of rows.slice(1)) {
    if (!row.D3C?.endsWith('12')) continue;
    const year = row.D3C.slice(0, 4);
    const value = toNumber(row.V);
    if (value !== null && Number(year) >= FIRST_YEAR) series[year] = value;
  }
  return series;
}

let owidTable;
async function owid(column, country = 'Brazil') {
  owidTable ??= (async () => {
    const csv = await fetchText('https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv');
    const lines = csv.split(/\r?\n/);
    const header = parseCsvLine(lines[0]);
    const rows = lines.slice(1)
      .filter(line => line.startsWith('Brazil,') || line.startsWith('World,'))
      .map(line => Object.fromEntries(parseCsvLine(line).map((v, i) => [header[i], v])));
    return { header, rows };
  })();
  const { header, rows } = await owidTable;
  if (!header.includes(column)) throw new Error(`Coluna "${column}" não existe mais no CSV do OWID`);
  const series = {};
  for (const row of rows) {
    if (row.country !== country) continue;
    const value = toNumber(row[column]);
    if (value !== null && Number(row.year) >= FIRST_YEAR) series[row.year] = value;
  }
  return series;
}

let hdrTable;
async function hdrLoad() {
  hdrTable ??= (async () => {
    let url = process.env.HDR_CSV_URL;
    if (!url) {
      const page = await fetchText('https://hdr.undp.org/data-center/documentation-and-downloads');
      const candidates = [...page.matchAll(/https?:\/\/hdr\.undp\.org\/sites\/default\/files\/[^"'\s]*?HDR(\d+)_Composite_indices_complete_time_series\.csv/g)]
        .map(m => ({ url: m[0], edition: Number(m[1]) }))
        .sort((a, b) => b.edition - a.edition);
      if (!candidates.length) throw new Error('CSV do HDR não encontrado na página de downloads do PNUD (defina HDR_CSV_URL)');
      url = candidates[0].url;
    }
    const csv = await fetchText(url);
    const lines = csv.split(/\r?\n/);
    const header = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
    const pick = iso => {
      const line = lines.find(l => l.startsWith(`${iso},`));
      if (!line) throw new Error(`Linha ${iso} não encontrada no CSV do HDR`);
      return Object.fromEntries(parseCsvLine(line).map((v, i) => [header[i], v]));
    };
    return { url, brazil: pick('BRA'), world: pick('ZZK.WORLD'), latam: pick('ZZH.LAC') };
  })();
  return hdrTable;
}

async function hdr(column, which = 'brazil') {
  const table = await hdrLoad();
  const row = table[which];
  const series = {};
  for (let year = FIRST_YEAR; year <= CURRENT_YEAR; year++) {
    const value = toNumber(row[`${column.toLowerCase()}_${year}`]);
    if (value !== null) series[year] = value;
  }
  if (!Object.keys(series).length) throw new Error(`Coluna "${column}" sem dados no CSV do HDR`);
  return series;
}

async function fetchSeries(update) {
  switch (update.provider) {
    case 'worldbank': return worldBank(update.code);
    case 'bcb': return bcb(update.code);
    case 'sidra_ipca': return sidraIpca();
    case 'owid': return owid(update.column);
    case 'hdr': return hdr(update.column);
    default: throw new Error(`Provider desconhecido: ${update.provider}`);
  }
}

async function fetchGlobalSeries(update) {
  const global = update.globalAverage;
  if (!global) return null;
  // Explicit world series from another provider (e.g. IPCA from IBGE, world CPI from World Bank)
  if (typeof global === 'object') {
    if (global.provider !== 'worldbank') throw new Error(`globalAverage.provider não suportado: ${global.provider}`);
    return worldBank(global.code, 'WLD');
  }
  switch (update.provider) {
    case 'worldbank': return worldBank(update.code, 'WLD');
    case 'owid': return owid(update.column, 'World');
    case 'hdr': return hdr(update.column, 'world');
    default: return null;
  }
}

// Latin America & Caribbean average, always from the same source as the Brazil/global series.
// Default: the source's own regional aggregate. `latamAverage` overrides it with a calculation over
// LCN member countries when the source has no aggregate (e.g. Gini). OWID has no Latin America aggregate, so CO2 is skipped on purpose.
async function fetchLatamSeries(update) {
  const latam = update.latamAverage;
  if (latam?.method === 'country_mean' && update.provider === 'worldbank') return worldBankLatamCountryMean(update.code);
  if (latam) throw new Error(`latamAverage não suportado: ${JSON.stringify(latam)}`);
  const global = update.globalAverage;
  if (!global) return null;
  if (typeof global === 'object') return worldBank(global.code, 'LCN');
  switch (update.provider) {
    case 'worldbank': return worldBank(update.code, 'LCN');
    case 'hdr': return hdr(update.column, 'latam');
    default: return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Merge
// ─────────────────────────────────────────────────────────────────────────────
const sameValue = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const canonicalSource = source => `${source.url} (${source.publisher})`;
const fmt = n => (n === null ? '—' : Number(n.toPrecision(8)).toLocaleString('pt-BR', { maximumFractionDigits: 6 }));

function mergeSeries({ json, key, series, field, report, title, fromYear }) {
  for (const [year, newValue] of Object.entries(series)) {
    // e.g. BRL/USD before the Real (1994) is in other currencies and must not be mixed in
    if (fromYear && Number(year) < fromYear) continue;
    const yearData = json.years[year];
    if (!yearData) {
      if (Number(year) > Math.max(...Object.keys(json.years).map(Number))) report.futureYears.add(year);
      continue;
    }
    const point = yearData.data[key] ?? (yearData.data[key] = { value: null, title, source: '' });
    const oldValue = toNumber(point[field]);
    if (oldValue !== null && sameValue(oldValue, newValue)) continue;

    point[field] = newValue;
    const change = { key, year, field, oldValue, newValue };
    if (oldValue === null) report.added.push(change);
    else {
      change.ratio = oldValue === 0 ? Infinity : Math.abs(newValue - oldValue) / Math.abs(oldValue);
      report.revised.push(change);
    }
  }
}

async function main() {
  const json = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const sources = JSON.parse(fs.readFileSync(SOURCES_FILE, 'utf8'));
  const report = { added: [], revised: [], failures: [], manual: [], sourceFixes: 0, futureYears: new Set(), hdrUrl: null };

  for (const [key, source] of Object.entries(sources)) {
    if (ONLY && !ONLY.has(key)) continue;
    const { update } = source;

    // Normalize the per-year source string so every value points to the exact series.
    const canonical = canonicalSource(source);
    for (const yearData of Object.values(json.years)) {
      const point = yearData.data[key];
      if (point && point.source !== canonical) { point.source = canonical; report.sourceFixes++; }
    }

    if (!update || update.provider === 'manual') {
      report.manual.push({ key, source });
      continue;
    }

    const title = Object.values(json.years).map(y => y.data[key]?.title).find(Boolean) || key;
    process.stdout.write(`• ${key} (${update.provider}) … `);
    try {
      const series = await fetchSeries(update);
      mergeSeries({ json, key, series, field: 'value', report, title, fromYear: update.fromYear });
      const globalSeries = await fetchGlobalSeries(update);
      if (globalSeries) mergeSeries({ json, key, series: globalSeries, field: 'global_average_value', report, title, fromYear: update.fromYear });
      const latamSeries = await fetchLatamSeries(update);
      if (latamSeries) mergeSeries({ json, key, series: latamSeries, field: 'latam_average_value', report, title, fromYear: update.fromYear });
      console.log(`ok (${Object.keys(series).length} anos)`);
    } catch (error) {
      console.log(`FALHOU: ${error.message}`);
      report.failures.push({ key, error: error.message });
    }
  }
  if (hdrTable) report.hdrUrl = (await hdrTable.catch(() => null))?.url ?? null;

  const markdown = buildReport(report, sources, json);
  if (REPORT_FILE) fs.writeFileSync(REPORT_FILE, markdown);
  console.log(`\n${markdown}`);

  if (DRY_RUN) {
    console.log('\n⚠️  --dry-run: nada foi salvo.');
  } else {
    fs.writeFileSync(DATA_FILE, `${JSON.stringify(json, null, 2)}\n`);
    console.log(`\n✅ ${path.relative(process.cwd(), DATA_FILE)} atualizado.`);
  }
}

// [1990,1991,1992,2000] → "1990–1992, 2000"
function yearRanges(years) {
  const sorted = [...new Set(years.map(Number))].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i]}–${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return parts.join(', ');
}

function buildReport(report, sources, json) {
  const titleOf = key => Object.values(json.years).map(y => y.data[key]?.title).find(Boolean) || key;
  const FIELD_LABELS = { global_average_value: ' (média mundial)', latam_average_value: ' (média América Latina)' };
  const label = c => `\`${c.key}\`${FIELD_LABELS[c.field] ?? ''}`;
  const lines = ['## Atualização automática de dados', ''];
  lines.push(`- Valores novos: **${report.added.length}**`);
  lines.push(`- Valores revisados pela fonte: **${report.revised.length}** (${report.revised.filter(c => c.ratio > BIG_REVISION).length} com variação acima de ${BIG_REVISION * 100}%)`);
  lines.push(`- Falhas de coleta: **${report.failures.length}**`);
  if (report.sourceFixes) lines.push(`- Referências de fonte normalizadas: ${report.sourceFixes}`);
  if (report.hdrUrl) lines.push(`- CSV do PNUD utilizado: ${report.hdrUrl}`);
  lines.push('');

  const big = report.revised.filter(c => c.ratio > BIG_REVISION).sort((a, b) => b.ratio - a.ratio);
  if (big.length) {
    lines.push('### ⚠️ Revisões grandes (conferir antes de aprovar)', '', '| Indicador | Ano | Antes | Depois | Variação |', '|---|---|---|---|---|');
    for (const c of big.slice(0, 80)) {
      lines.push(`| ${label(c)} ${titleOf(c.key)} | ${c.year} | ${fmt(c.oldValue)} | ${fmt(c.newValue)} | ${Number.isFinite(c.ratio) ? `${(c.ratio * 100).toFixed(1)}%` : '∞'} |`);
    }
    if (big.length > 80) lines.push(`| … | | | | +${big.length - 80} linhas |`);
    lines.push('');
  }

  if (report.added.length) {
    lines.push('### Valores novos', '', '| Indicador | Ano | Valor |', '|---|---|---|');
    for (const c of report.added.slice(0, 120)) lines.push(`| ${label(c)} ${titleOf(c.key)} | ${c.year} | ${fmt(c.newValue)} |`);
    if (report.added.length > 120) lines.push(`| … | | +${report.added.length - 120} linhas |`);
    lines.push('');
  }

  const small = report.revised.filter(c => c.ratio <= BIG_REVISION);
  if (small.length) {
    const byKey = {};
    for (const c of small) (byKey[label(c)] ??= []).push(c.year);
    lines.push(`### Pequenas revisões (≤ ${BIG_REVISION * 100}%)`, '');
    for (const [k, years] of Object.entries(byKey)) lines.push(`- ${k}: ${yearRanges(years)}`);
    lines.push('');
  }

  if (report.failures.length) {
    lines.push('### ❌ Falhas (valores mantidos como estavam)', '');
    for (const f of report.failures) lines.push(`- \`${f.key}\`: ${f.error}`);
    lines.push('');
  }

  if (report.futureYears.size) {
    lines.push(`### Anos disponíveis nas fontes mas ainda não presentes no JSON`, '', `${[...report.futureYears].sort().join(', ')} — adicione o ano (com dados de governo) manualmente para incluí-lo.`, '');
  }

  if (report.manual.length) {
    lines.push('### Atualização manual', '');
    for (const { key, source } of report.manual) lines.push(`- \`${key}\` — [${source.publisher}](${source.url}): ${source.update?.reason ?? ''}`);
    lines.push('');
  }
  return lines.join('\n');
}

main().catch(error => {
  console.error('Erro fatal:', error);
  process.exit(1);
});
