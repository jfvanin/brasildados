/**
 * Funções puras usadas por update_states_data.mjs (sem rede, sem disco),
 * para que possam ser testadas com vitest a partir de web/.
 */

// 27 unidades da federação — código IBGE, sigla, nome e grande região.
export const UFS = [
  { code: 11, uf: 'RO', name: 'Rondônia', region: 'Norte' },
  { code: 12, uf: 'AC', name: 'Acre', region: 'Norte' },
  { code: 13, uf: 'AM', name: 'Amazonas', region: 'Norte' },
  { code: 14, uf: 'RR', name: 'Roraima', region: 'Norte' },
  { code: 15, uf: 'PA', name: 'Pará', region: 'Norte' },
  { code: 16, uf: 'AP', name: 'Amapá', region: 'Norte' },
  { code: 17, uf: 'TO', name: 'Tocantins', region: 'Norte' },
  { code: 21, uf: 'MA', name: 'Maranhão', region: 'Nordeste' },
  { code: 22, uf: 'PI', name: 'Piauí', region: 'Nordeste' },
  { code: 23, uf: 'CE', name: 'Ceará', region: 'Nordeste' },
  { code: 24, uf: 'RN', name: 'Rio Grande do Norte', region: 'Nordeste' },
  { code: 25, uf: 'PB', name: 'Paraíba', region: 'Nordeste' },
  { code: 26, uf: 'PE', name: 'Pernambuco', region: 'Nordeste' },
  { code: 27, uf: 'AL', name: 'Alagoas', region: 'Nordeste' },
  { code: 28, uf: 'SE', name: 'Sergipe', region: 'Nordeste' },
  { code: 29, uf: 'BA', name: 'Bahia', region: 'Nordeste' },
  { code: 31, uf: 'MG', name: 'Minas Gerais', region: 'Sudeste' },
  { code: 32, uf: 'ES', name: 'Espírito Santo', region: 'Sudeste' },
  { code: 33, uf: 'RJ', name: 'Rio de Janeiro', region: 'Sudeste' },
  { code: 35, uf: 'SP', name: 'São Paulo', region: 'Sudeste' },
  { code: 41, uf: 'PR', name: 'Paraná', region: 'Sul' },
  { code: 42, uf: 'SC', name: 'Santa Catarina', region: 'Sul' },
  { code: 43, uf: 'RS', name: 'Rio Grande do Sul', region: 'Sul' },
  { code: 50, uf: 'MS', name: 'Mato Grosso do Sul', region: 'Centro-Oeste' },
  { code: 51, uf: 'MT', name: 'Mato Grosso', region: 'Centro-Oeste' },
  { code: 52, uf: 'GO', name: 'Goiás', region: 'Centro-Oeste' },
  { code: 53, uf: 'DF', name: 'Distrito Federal', region: 'Centro-Oeste' },
];

export const UF_BY_CODE = new Map(UFS.map(u => [u.code, u]));

/** Chave usada para o agregado nacional (ou da Amazônia Legal) dentro das séries. */
export const AGGREGATE = 'BR';

/**
 * Converte um valor do SIDRA em número. Os símbolos especiais do IBGE
 * ("-", "..", "...", "X") viram null: dado ausente, nunca zero.
 */
export function parseSidraValue(raw) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/**
 * Lê a resposta de apisidra.ibge.gov.br/values (formato padrão, 1ª linha = cabeçalho)
 * e devolve { [codigoTerritorio]: { [ano]: valor } }.
 *
 * - Localiza as colunas de território e período pelo cabeçalho (não pela posição).
 * - Só aceita períodos anuais ("Ano"); outra periodicidade é erro.
 * - Confere a variável quando `variable` é informado.
 * - Território "Brasil" vira a chave AGGREGATE ("BR").
 */
export function parseSidraValues(rows, { variable } = {}) {
  if (!Array.isArray(rows) || rows.length === 0 || typeof rows[0] !== 'object') {
    throw new Error('Resposta do SIDRA vazia ou em formato inesperado');
  }
  const header = rows[0];
  const dims = Object.entries(header).filter(([k]) => /^D\d+C$/.test(k));
  const find = re => dims.find(([, label]) => re.test(String(label)))?.[0];

  const territoryKey = find(/^(Unidade da Federação|Brasil) \(Código\)$/);
  const periodKey = find(/^Ano \(Código\)$/);
  const variableKey = find(/^Variável \(Código\)$/);
  if (!territoryKey) throw new Error(`Coluna de território (UF ou Brasil) não encontrada no cabeçalho do SIDRA: ${JSON.stringify(header)}`);
  if (!periodKey) throw new Error(`Período anual ("Ano") não encontrado no cabeçalho do SIDRA: ${JSON.stringify(header)}`);
  const isBrazil = String(header[territoryKey]).startsWith('Brasil');

  const series = {};
  for (const row of rows.slice(1)) {
    if (variable !== undefined && variableKey && String(row[variableKey]) !== String(variable)) {
      throw new Error(`Variável inesperada na resposta do SIDRA: ${row[variableKey]} (esperado ${variable})`);
    }
    const year = String(row[periodKey]);
    if (!/^\d{4}$/.test(year)) throw new Error(`Período não anual na resposta do SIDRA: ${year}`);
    const value = parseSidraValue(row.V);
    if (value === null) continue;
    const territory = isBrazil ? AGGREGATE : Number(row[territoryKey]);
    if (!isBrazil && !UF_BY_CODE.has(territory)) throw new Error(`Código de UF desconhecido no SIDRA: ${row[territoryKey]}`);
    (series[territory] ??= {})[year] = value;
  }
  return series;
}

export const sidraUrl = ({ table, variable, level }) =>
  `https://apisidra.ibge.gov.br/values/t/${table}/${level}/all/v/${variable}/p/all`;

/**
 * INPE Programa Queimadas — media/estatistica/paises/brasil.json (versao_schema 2).
 * Soma `total_focos` por estado e ano (o arquivo vem quebrado por bioma) e
 * devolve { [codigoUF]: { [ano]: focos }, BR: { [ano]: focos } }.
 *
 * Só entram anos completos (todos os 12 meses publicados no país) e a partir de
 * `fromYear`; o ano corrente nunca entra.
 */
export function aggregateQueimadas(doc, { fromYear = 2003 } = {}) {
  if (doc?.meta?.versao_schema !== 2 || !Array.isArray(doc?.historico_mensal)) {
    throw new Error(`Formato do JSON do Programa Queimadas mudou (versao_schema=${doc?.meta?.versao_schema})`);
  }
  const currentYear = Number(doc.meta.ano_corrente);
  const monthsSeen = {};
  const series = {};
  for (const record of doc.historico_mensal) {
    const year = Number(record.ano);
    const code = Number(record.estado?.id_estado);
    const total = Number(record.total_focos);
    if (!UF_BY_CODE.has(code)) throw new Error(`Estado desconhecido no JSON do Queimadas: ${JSON.stringify(record.estado)}`);
    if (!Number.isFinite(total)) throw new Error(`total_focos inválido em ${year}/${code}`);
    const months = (monthsSeen[year] ??= new Set());
    for (const [m, v] of Object.entries(record.meses ?? {})) if (v !== null && v !== undefined) months.add(Number(m));
    const bucket = (series[code] ??= {});
    bucket[year] = (bucket[year] ?? 0) + total;
  }
  const complete = year => year >= fromYear && (!currentYear || year < currentYear) && monthsSeen[year]?.size === 12;

  const out = { [AGGREGATE]: {} };
  for (const [code, years] of Object.entries(series)) {
    for (const [year, value] of Object.entries(years)) {
      if (!complete(Number(year))) continue;
      (out[code] ??= {})[year] = value;
      out[AGGREGATE][year] = (out[AGGREGATE][year] ?? 0) + value;
    }
  }
  return out;
}

/**
 * INPE PRODES Amazônia Legal — arquivos do painel TerraBrasilis:
 *   rates = files/rates<ANO>.json, loinames = files/config/loinames/prodes_legal_amazon.json
 * Período ago/(A-1)–jul/A é rotulado como A (mesma convenção do INPE).
 *
 * Devolve { series: { [codigoUF]: { [ano]: km² }, BR: {...} }, provisionalYears: [ano] }.
 * O agregado "BR" aqui é o total da Amazônia Legal (soma dos 9 estados).
 * Um período é provisório (taxa estimada) quando a última atualização do painel
 * aconteceu no mesmo ano civil em que o período terminou: o consolidado só sai no ano seguinte.
 */
export function parseProdes(rates, loinames, lastUpdate) {
  if (!Array.isArray(rates?.periods)) throw new Error('Formato do rates.json do PRODES mudou (sem "periods")');
  const ufLoi = loinames?.lois?.find(l => l.name === 'uf');
  if (!ufLoi) throw new Error('Lista de estados (loi "uf") não encontrada no loinames do PRODES');
  const byName = new Map(UFS.map(u => [u.name, u.code]));
  const gidToCode = new Map();
  for (const { gid, loiname } of ufLoi.loinames) {
    const code = byName.get(loiname);
    if (!code) throw new Error(`Estado desconhecido no loinames do PRODES: ${loiname}`);
    gidToCode.set(gid, code);
  }

  const series = { [AGGREGATE]: {} };
  let lastYear = null;
  for (const period of rates.periods) {
    const { startDate: s, endDate: e } = period;
    if (s?.month !== 8 || e?.month !== 7 || e.year !== s.year + 1) {
      throw new Error(`Período PRODES fora do padrão ago–jul: ${JSON.stringify({ s, e })}`);
    }
    const year = String(e.year);
    for (const feature of period.features ?? []) {
      if (feature.loi !== ufLoi.gid) continue;
      const code = gidToCode.get(feature.loiname);
      if (!code) throw new Error(`loiname ${feature.loiname} sem estado correspondente`);
      const area = (feature.areas ?? []).filter(a => a.type === 1).reduce((sum, a) => sum + Number(a.area), 0);
      if (!Number.isFinite(area)) throw new Error(`Área inválida em ${year}/${code}`);
      (series[code] ??= {})[year] = area;
      series[AGGREGATE][year] = (series[AGGREGATE][year] ?? 0) + area;
    }
    lastYear = Math.max(lastYear ?? 0, e.year);
  }

  const updatedYear = Number(String(lastUpdate?.last_date ?? '').slice(0, 4));
  const provisionalYears = lastYear && updatedYear === lastYear ? [lastYear] : [];
  return { series, provisionalYears };
}

/** Compara floats com tolerância relativa. */
export const sameValue = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Funde uma série { [codigoUF|BR]: { [ano]: valor } } em dados_estados.json.
 * Nunca apaga: anos ausentes na fonte mantêm o valor atual.
 * Registra novos valores e revisões em `report`.
 */
export function mergeStateSeries(json, key, series, report) {
  for (const [territory, years] of Object.entries(series)) {
    const target = territory === AGGREGATE ? json.brazil : json.states[UF_BY_CODE.get(Number(territory))?.uf];
    if (!target) throw new Error(`Território sem destino no JSON: ${territory}`);
    const label = territory === AGGREGATE ? AGGREGATE : UF_BY_CODE.get(Number(territory)).uf;
    for (const [year, newValue] of Object.entries(years)) {
      const yearData = (target.years[year] ??= {});
      const oldValue = typeof yearData[key] === 'number' ? yearData[key] : null;
      if (oldValue !== null && sameValue(oldValue, newValue)) continue;
      yearData[key] = newValue;
      const change = { key, territory: label, year, oldValue, newValue };
      if (oldValue === null) report.added.push(change);
      else {
        change.ratio = oldValue === 0 ? Infinity : Math.abs(newValue - oldValue) / Math.abs(oldValue);
        report.revised.push(change);
      }
    }
  }
}

/** Esqueleto vazio de dados_estados.json (usado só na primeira execução). */
export function emptyStatesJson() {
  return {
    meta: {},
    indicators: {},
    brazil: { name: 'Brasil', years: {} },
    states: Object.fromEntries(UFS.map(u => [u.uf, { name: u.name, code: u.code, region: u.region, years: {} }])),
  };
}

/** Ordena anos e chaves para que o diff do JSON fique estável entre execuções. */
export function sortStatesJson(json) {
  const sortYears = years => Object.fromEntries(
    Object.keys(years).sort((a, b) => Number(a) - Number(b)).map(y => [y, Object.fromEntries(Object.entries(years[y]).sort(([a], [b]) => a.localeCompare(b)))]),
  );
  json.brazil.years = sortYears(json.brazil.years);
  json.states = Object.fromEntries(UFS.map(u => [u.uf, { ...json.states[u.uf], years: sortYears(json.states[u.uf].years) }]));
  return json;
}

const fmt = n => (n === null ? '—' : Number(Number(n).toPrecision(10)).toLocaleString('pt-BR', { maximumFractionDigits: 4 }));

export function buildStatesReport(report, { bigRevision = 0.05 } = {}) {
  const lines = ['## Atualização automática — dados por estado', ''];
  const big = report.revised.filter(c => c.ratio > bigRevision).sort((a, b) => b.ratio - a.ratio);
  lines.push(`- Valores novos: **${report.added.length}**`);
  lines.push(`- Valores revisados pela fonte: **${report.revised.length}** (${big.length} com variação acima de ${bigRevision * 100}%)`);
  lines.push(`- Falhas de coleta: **${report.failures.length}**`);
  lines.push('');

  if (report.coverage?.length) {
    lines.push('### Cobertura', '', '| Indicador | Anos | Estados |', '|---|---|---|');
    for (const c of report.coverage) lines.push(`| \`${c.key}\` | ${c.years} | ${c.states} |`);
    lines.push('');
  }

  if (big.length) {
    lines.push('### ⚠️ Revisões grandes (conferir antes de aprovar)', '', '| Indicador | UF | Ano | Antes | Depois | Variação |', '|---|---|---|---|---|---|');
    for (const c of big.slice(0, 80)) {
      lines.push(`| \`${c.key}\` | ${c.territory} | ${c.year} | ${fmt(c.oldValue)} | ${fmt(c.newValue)} | ${Number.isFinite(c.ratio) ? `${(c.ratio * 100).toFixed(1)}%` : '∞'} |`);
    }
    if (big.length > 80) lines.push(`| … | | | | | +${big.length - 80} linhas |`);
    lines.push('');
  }

  if (report.added.length) {
    const byKey = {};
    for (const c of report.added) {
      const k = (byKey[c.key] ??= { count: 0, years: new Set(), territories: new Set() });
      k.count++; k.years.add(Number(c.year)); k.territories.add(c.territory);
    }
    lines.push('### Valores novos', '', '| Indicador | Valores | Anos | Territórios |', '|---|---|---|---|');
    for (const [key, k] of Object.entries(byKey)) {
      const years = [...k.years].sort((a, b) => a - b);
      lines.push(`| \`${key}\` | ${k.count} | ${years[0]}–${years.at(-1)} | ${k.territories.size} |`);
    }
    lines.push('');
  }

  const small = report.revised.filter(c => c.ratio <= bigRevision);
  if (small.length) {
    const byKey = {};
    for (const c of small) byKey[c.key] = (byKey[c.key] ?? 0) + 1;
    lines.push(`### Pequenas revisões (≤ ${bigRevision * 100}%)`, '');
    for (const [k, n] of Object.entries(byKey)) lines.push(`- \`${k}\`: ${n} valores`);
    lines.push('');
  }

  if (report.failures.length) {
    lines.push('### ❌ Falhas (valores mantidos como estavam)', '');
    for (const f of report.failures) lines.push(`- \`${f.key}\`: ${f.error}`);
    lines.push('');
  }
  return lines.join('\n');
}
