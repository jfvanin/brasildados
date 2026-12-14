#!/usr/bin/env node
/**
 * update_states_data.mjs — gera/atualiza web/src/dados_estados.json (dados por UF).
 *
 * Irmão de update_data.mjs, com as mesmas regras:
 *   - só fontes oficiais, cada indicador ligado à série exata (tabela/variável);
 *   - nunca apaga valores: se a fonte não traz um ano, o valor atual fica;
 *   - se uma fonte falhar, o indicador inteiro é ignorado e a falha vai para o relatório;
 *   - relatório em Markdown com valores novos, revisões (> 5% destacadas) e falhas;
 *   - --dry-run não grava nada.
 *
 * Providers:
 *   sidra     → apisidra.ibge.gov.br, genérico (tabela, variável, nível territorial n3 = UF e n1 = Brasil)
 *   queimadas → INPE Programa Queimadas, JSON publicado pela página oficial de estatísticas
 *   prodes    → INPE PRODES/TerraBrasilis, arquivos do painel de taxas da Amazônia Legal
 *
 * Os providers do INPE leem os arquivos que as próprias páginas oficiais carregam
 * (não são APIs documentadas). O parser valida o formato e falha alto se ele mudar;
 * nesse caso os valores existentes são mantidos e a falha aparece no relatório.
 *
 * Uso:
 *   node scripts-to-fill-data/update_states_data.mjs [--dry-run] [--report caminho.md] [--only chave1,chave2]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AGGREGATE, UFS, aggregateQueimadas, buildStatesReport, emptyStatesJson, mergeStateSeries,
  parseProdes, parseSidraValues, sidraUrl, sortStatesJson,
} from './lib/state_sources.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, '../web/src/dados_estados.json');

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const REPORT_FILE = args.includes('--report') ? args[args.indexOf('--report') + 1] : null;
const ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const USER_AGENT = 'brasildados-data-updater (+https://github.com/jfvanin/brasildados)';

const QUEIMADAS_JSON = 'https://data.inpe.br/queimadas/estatisticas/media/estatistica/paises/brasil.json';
const PRODES_FILES = 'https://terrabrasilis.dpi.inpe.br/app/prodes/dashboard/deforestation/files';

const LEGAL_AMAZON = ['AC', 'AM', 'AP', 'MA', 'MT', 'PA', 'RO', 'RR', 'TO'];

// Metadados de cada indicador. São reescritos a cada execução (o código é a fonte da verdade);
// os valores, não: só são acrescentados ou revisados.
const INDICATORS = {
  population: {
    title: 'População',
    unit: 'pessoas',
    decimals: 0,
    description: 'População residente estimada em 1º de julho de cada ano, publicada pelo IBGE.',
    interpretation: 'Estimativa oficial usada, entre outras coisas, na distribuição do Fundo de Participação dos Estados. O IBGE não publica estimativas nesta tabela nos anos de Censo/Contagem (2007, 2010, 2022) nem em 2023; esses anos aparecem como "—".',
    aggregateLabel: 'Brasil',
    coverage: 'all',
    source: {
      publisher: 'IBGE — Estimativas de População',
      series: 'SIDRA tabela 6579, variável 9324 (População residente estimada)',
      url: 'https://sidra.ibge.gov.br/tabela/6579',
    },
    update: { provider: 'sidra', table: 6579, variable: 9324 },
  },
  unemployment: {
    title: 'Taxa de desocupação',
    unit: '%',
    decimals: 1,
    description: 'Percentual de pessoas de 14 anos ou mais desocupadas na força de trabalho — média anual da PNAD Contínua.',
    interpretation: 'Valor anual publicado pelo próprio IBGE (PNAD Contínua – consolidado anual), não uma média calculada por nós a partir dos trimestres. Por ser amostral, diferenças pequenas entre estados podem não ser estatisticamente significativas.',
    aggregateLabel: 'Brasil',
    coverage: 'all',
    source: {
      publisher: 'IBGE — PNAD Contínua anual',
      series: 'SIDRA tabela 4562, variável 4099 (Taxa de desocupação, 14 anos ou mais)',
      url: 'https://sidra.ibge.gov.br/tabela/4562',
    },
    update: { provider: 'sidra', table: 4562, variable: 4099 },
  },
  deforestation: {
    title: 'Desmatamento anual (Amazônia Legal)',
    unit: 'km²',
    decimals: 0,
    description: 'Área de floresta desmatada por corte raso entre agosto do ano anterior e julho do ano indicado, medida pelo PRODES/INPE.',
    interpretation: 'O PRODES Amazônia Legal só cobre os 9 estados da Amazônia Legal; os demais aparecem como "—". Em MA, MT e TO conta apenas a parte do estado dentro da Amazônia Legal. O ano mais recente pode ser a taxa estimada (preliminar), revisada quando o INPE publica o consolidado. 1993 e 1994 têm o mesmo valor porque o INPE publicou a média do biênio.',
    aggregateLabel: 'Total Amazônia Legal',
    coverage: 'legal_amazon',
    coverageStates: LEGAL_AMAZON,
    source: {
      publisher: 'INPE — PRODES (TerraBrasilis)',
      series: 'Taxas anuais de desmatamento por estado — Amazônia Legal',
      url: 'https://terrabrasilis.dpi.inpe.br/app/dashboard/deforestation/biomes/legal_amazon/rates',
    },
    update: { provider: 'prodes' },
  },
  homicides: {
    title: 'Taxa de homicídios',
    unit: 'por 100 mil hab.',
    decimals: 1,
    description: 'Vítimas de homicídios intencionais por 100 mil habitantes (indicador ODS 16.1.1): óbitos por agressão registrados no Sistema de Informações sobre Mortalidade (SIM) do Ministério da Saúde, divididos pela população do IBGE.',
    interpretation: 'Conta óbitos por agressão (CID-10 X85–Y09 e sequelas, Y87.1) registrados em atestados de óbito, independentemente de haver inquérito policial. Por isso difere de estatísticas policiais e também da série nacional do painel principal (Banco Mundial/UNODC, outra metodologia). No início dos anos 2000 a qualidade do registro de óbitos variava muito entre estados (muitas mortes ficavam com causa mal definida), então parte da alta observada em alguns estados nesse período reflete melhora no registro. Os anos mais recentes do SIM podem ser revisados pelo Ministério da Saúde.',
    aggregateLabel: 'Brasil',
    coverage: 'all',
    source: {
      publisher: 'Ministério da Saúde (SIM) e IBGE — Indicadores ODS',
      series: 'SIDRA tabela 6606, variável 13532 (Taxa de vítimas de homicídios intencionais, ODS 16.1.1)',
      url: 'https://sidra.ibge.gov.br/tabela/6606',
    },
    update: { provider: 'sidra', table: 6606, variable: 13532 },
  },
  wildfires: {
    title: 'Focos de queimadas',
    unit: 'focos',
    decimals: 0,
    description: 'Número de focos de calor detectados no ano pelo satélite de referência do INPE.',
    interpretation: 'Focos de calor não equivalem a área queimada: um incêndio grande pode gerar muitos focos. A série começa em 2003, primeiro ano completo com o satélite de referência atual (AQUA, tarde); antes disso o INPE usava outro satélite e os números não são comparáveis. O ano corrente só entra depois de terminado.',
    aggregateLabel: 'Total Brasil',
    coverage: 'all',
    source: {
      publisher: 'INPE — Programa Queimadas',
      series: 'Focos por estado, satélite de referência (estatísticas por estado)',
      url: 'https://data.inpe.br/queimadas/estatisticas/?tipo=estados',
    },
    update: { provider: 'queimadas' },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
async function fetchJSON(url, { retries = 3 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
      return await res.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastError;
}

async function fetchIndicator(update) {
  switch (update.provider) {
    case 'sidra': {
      const ufs = parseSidraValues(await fetchJSON(sidraUrl({ ...update, level: 'n3' })), update);
      const brazil = parseSidraValues(await fetchJSON(sidraUrl({ ...update, level: 'n1' })), update);
      return { series: { ...ufs, [AGGREGATE]: brazil[AGGREGATE] ?? {} }, provisionalYears: [] };
    }
    case 'queimadas':
      return { series: aggregateQueimadas(await fetchJSON(QUEIMADAS_JSON)), provisionalYears: [] };
    case 'prodes': {
      const lastUpdate = await fetchJSON(`${PRODES_FILES}/last_update_date.json`);
      const year = Number(String(lastUpdate.last_date).slice(0, 4));
      // O nome do arquivo de taxas inclui o ano de publicação; tenta o atual e o anterior.
      let rates;
      for (const y of [year, year - 1]) {
        try { rates = await fetchJSON(`${PRODES_FILES}/rates${y}.json`, { retries: 1 }); break; } catch { /* tenta o próximo */ }
      }
      if (!rates) throw new Error(`rates${year}.json / rates${year - 1}.json não encontrados no TerraBrasilis`);
      const loinames = await fetchJSON(`${PRODES_FILES}/config/loinames/prodes_legal_amazon.json`);
      return parseProdes(rates, loinames, lastUpdate);
    }
    default:
      throw new Error(`Provider desconhecido: ${update.provider}`);
  }
}

function coverageOf(json, key) {
  const years = new Set();
  let states = 0;
  for (const { uf } of UFS) {
    const ys = Object.entries(json.states[uf].years).filter(([, d]) => typeof d[key] === 'number').map(([y]) => Number(y));
    if (ys.length) states++;
    ys.forEach(y => years.add(y));
  }
  const sorted = [...years].sort((a, b) => a - b);
  return { key, years: sorted.length ? `${sorted[0]}–${sorted.at(-1)} (${sorted.length} anos)` : '—', states };
}

async function main() {
  const json = fs.existsSync(DATA_FILE) ? JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) : emptyStatesJson();
  const report = { added: [], revised: [], failures: [], coverage: [] };

  for (const [key, definition] of Object.entries(INDICATORS)) {
    const previous = json.indicators[key];
    const { update, ...meta } = definition;
    json.indicators[key] = { ...meta, provisionalYears: previous?.provisionalYears ?? [] };
    if (ONLY && !ONLY.has(key)) continue;

    process.stdout.write(`• ${key} (${update.provider}) … `);
    try {
      const { series, provisionalYears } = await fetchIndicator(update);
      mergeStateSeries(json, key, series, report);
      json.indicators[key].provisionalYears = provisionalYears;
      console.log(`ok (${Object.keys(series).length} territórios)`);
    } catch (error) {
      console.log(`FALHOU: ${error.message}`);
      report.failures.push({ key, error: error.message });
    }
  }

  json.meta = {
    title: 'BrasilDados — indicadores por unidade da federação',
    description: 'Gerado por scripts-to-fill-data/update_states_data.mjs a partir das fontes oficiais. Não editar à mão.',
    lastChange: report.added.length || report.revised.length ? new Date().toISOString().slice(0, 10) : (json.meta?.lastChange ?? null),
  };
  sortStatesJson(json);
  report.coverage = Object.keys(INDICATORS).map(key => coverageOf(json, key));

  const markdown = buildStatesReport(report);
  if (REPORT_FILE) fs.writeFileSync(REPORT_FILE, markdown);
  console.log(`\n${markdown}`);

  if (DRY_RUN) console.log('\n⚠️  --dry-run: nada foi salvo.');
  else {
    fs.writeFileSync(DATA_FILE, `${JSON.stringify(json, null, 2)}\n`);
    console.log(`\n✅ ${path.relative(process.cwd(), DATA_FILE)} atualizado.`);
  }
  if (report.failures.length === Object.keys(INDICATORS).length) process.exitCode = 1;
}

main().catch(error => {
  console.error('Erro fatal:', error);
  process.exit(1);
});
