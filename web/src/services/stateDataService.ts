import statesJson from '../dados_estados.json';

export interface StateIndicator {
  title: string;
  unit: string;
  decimals: number;
  description: string;
  interpretation: string;
  aggregateLabel: string;
  coverage: 'all' | 'legal_amazon';
  coverageStates?: string[];
  provisionalYears: number[];
  source: { publisher: string; series: string; url: string };
}

type YearValues = Record<string, Record<string, number>>;

export interface StatesData {
  meta: { title: string; description: string; lastChange: string | null };
  indicators: Record<string, StateIndicator>;
  brazil: { name: string; years: YearValues };
  states: Record<string, { name: string; code: number; region: string; years: YearValues }>;
}

export interface RankingRow {
  uf: string;
  name: string;
  region: string;
  value: number | null;
  /** Posição entre os estados com dado (1 = maior valor); null sem dado. */
  rank: number | null;
}

export interface LegendBin {
  min: number;
  max: number;
  color: string;
}

export const STATES_DATA = statesJson as unknown as StatesData;

/** Rampa sequencial (amarelo, escuro→claro) validada contra o fundo azul-marinho do site. */
export const SEQUENTIAL_COLORS = ['#6b5a14', '#937a17', '#bb9b1c', '#e2be2c', '#fff59d'];
export const NO_DATA_COLOR = '#475569';

const valueOf = (years: YearValues, year: number, key: string): number | null => {
  const v = years[String(year)]?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Anos em que pelo menos um estado tem valor para o indicador (crescente). */
export function getIndicatorYears(data: StatesData, key: string): number[] {
  const years = new Set<number>();
  for (const state of Object.values(data.states)) {
    for (const [year, values] of Object.entries(state.years)) {
      if (typeof values[key] === 'number') years.add(Number(year));
    }
  }
  return [...years].sort((a, b) => a - b);
}

/** Os 27 estados com o valor do ano: maiores primeiro, estados sem dado no fim (ordem alfabética). */
export function getRanking(data: StatesData, key: string, year: number): RankingRow[] {
  const rows = Object.entries(data.states).map(([uf, s]) => ({ uf, name: s.name, region: s.region, value: valueOf(s.years, year, key), rank: null as number | null }));
  const withValue = rows.filter(r => r.value !== null).sort((a, b) => b.value! - a.value! || a.name.localeCompare(b.name, 'pt-BR'));
  withValue.forEach((row, i) => {
    // Empates dividem a mesma posição
    row.rank = i > 0 && withValue[i - 1].value === row.value ? withValue[i - 1].rank : i + 1;
  });
  const without = rows.filter(r => r.value === null).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return [...withValue, ...without];
}

/** Valor nacional (ou total da Amazônia Legal) publicado pela fonte; null se a fonte não publicou. */
export function getAggregate(data: StatesData, key: string, year: number): number | null {
  return valueOf(data.brazil.years, year, key);
}

/**
 * Série histórica de um estado com todos os anos civis entre o primeiro e o último do indicador.
 * Anos sem dado ficam null, para aparecerem como lacuna no gráfico (sem interpolar e sem "encolher" o eixo).
 */
export function getStateSeries(data: StatesData, key: string, uf: string): { year: number; value: number | null }[] {
  const state = data.states[uf];
  const years = getIndicatorYears(data, key);
  if (!state || !years.length) return [];
  const out = [];
  for (let year = years[0]; year <= years.at(-1)!; year++) out.push({ year, value: valueOf(state.years, year, key) });
  return out;
}

/**
 * Classes por quantis dos valores do ano (até `colors.length` classes).
 * Quantis funcionam bem para dados assimétricos como população e focos, em que
 * uma escala linear deixaria quase todos os estados com a mesma cor.
 */
export function buildLegend(values: (number | null)[], colors: string[] = SEQUENTIAL_COLORS): LegendBin[] {
  const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (!sorted.length) return [];
  const n = Math.min(colors.length, new Set(sorted).size);
  const bins: LegendBin[] = [];
  let start = 0;
  for (let i = 0; i < n && start < sorted.length; i++) {
    let end = i === n - 1 ? sorted.length - 1 : Math.max(start, Math.round(((i + 1) * sorted.length) / n) - 1);
    // Não deixa valores iguais em classes diferentes
    while (end < sorted.length - 1 && sorted[end + 1] === sorted[end]) end++;
    bins.push({ min: sorted[start], max: sorted[end], color: '' });
    start = end + 1;
  }
  // Distribui as cores pela rampa inteira, mesmo com menos classes
  bins.forEach((bin, i) => {
    bin.color = colors[bins.length === 1 ? colors.length - 1 : Math.round((i * (colors.length - 1)) / (bins.length - 1))];
  });
  return bins;
}

export function colorFor(value: number | null, legend: LegendBin[]): string {
  if (value === null) return NO_DATA_COLOR;
  return legend.find(bin => value <= bin.max)?.color ?? legend.at(-1)?.color ?? NO_DATA_COLOR;
}

export function formatStateValue(value: number | null, indicator: Pick<StateIndicator, 'decimals' | 'unit'>, withUnit = false): string {
  if (value === null) return '—';
  const text = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: indicator.decimals, maximumFractionDigits: indicator.decimals }).format(value);
  if (!withUnit) return text;
  return indicator.unit === '%' ? `${text}%` : `${text} ${indicator.unit}`;
}

export function isProvisional(indicator: StateIndicator, year: number): boolean {
  return indicator.provisionalYears.includes(year);
}

export function isCovered(indicator: StateIndicator, uf: string): boolean {
  return indicator.coverage === 'all' || Boolean(indicator.coverageStates?.includes(uf));
}
