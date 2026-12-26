import { dataService } from '../services/dataService';

// Boas / más notícias: olha a janela de oito anos que termina no último ano selecionado
// (ex.: até 2025 → de 2017 a 2025) e compara o primeiro e o último dado dentro dela.

export const NEWS_WINDOW_YEARS = 8;

// Variação mínima (relativa ao valor inicial) para contar como melhora ou piora;
// abaixo disso o indicador é neutro
export const IMPROVE_THRESHOLD = 0.05;
export const WORSEN_THRESHOLD = 0.03;

export type NewsFilter = 'good' | 'bad';
export type Trend = NewsFilter | 'neutral';

// Sentido em que o indicador melhora. Indicadores fora da lista são sempre neutros:
// subir ou descer não é, por si só, bom ou ruim (Selic, câmbio, população, dívida externa
// em US$, gastos militar, em saúde e em educação, e os grupos mulheres/homens na educação
// e na força de trabalho).
export const IMPROVES_WHEN: Record<string, 'up' | 'down'> = {
  // Principais Indicadores
  gdp_growth: 'up',
  inflation: 'down',
  unemployment: 'down',
  poverty_3dollar: 'down',
  // Desenvolvimento Humano
  hdi: 'up',
  gini: 'down',
  homicides: 'down',
  homeless_cadunico: 'down',
  life_expectancy: 'up',
  literacy: 'up',
  under5_mortality: 'down',
  // Meio Ambiente
  co2: 'down',
  co2_per_capita: 'down',
  forest_area: 'up',
  amazon_deforestation: 'down',
  wildfires: 'down',
  // Dados Financeiros
  gdp: 'up',
  gdp_capita: 'up',
  gni_capita: 'up',
  gnipc: 'up',
  public_debt_gross: 'down',
  // Outros Indicadores
  mys: 'up',
  pr_f: 'up', // mulheres no parlamento
};

// Grupos do gráfico que seguem a tendência de uma das suas séries
export const GROUP_TREND_KEY: Record<string, string> = {
  pr: 'pr_f',
};

export interface IndicatorTrend {
  trend: Trend;
  fromYear?: number;
  toYear?: number;
  fromValue?: number;
  toValue?: number;
  change?: number; // variação relativa (0.1 = +10%)
}

const numericSeries = (key: string) =>
  dataService
    .getIndicatorSeries(key)
    .map(point => ({ year: point.year, value: point.value === null ? NaN : Number(point.value) }))
    .filter(point => Number.isFinite(point.value));

export const getIndicatorTrend = (key: string, endYear: number): IndicatorTrend => {
  // O limite inferior é sempre oito anos antes do ano selecionado, mesmo que o dado mais
  // recente seja mais antigo que ele (série até 2024 com seleção até 2025 → de 2017 a 2024)
  const startYear = endYear - NEWS_WINDOW_YEARS;
  const series = numericSeries(key).filter(point => point.year >= startYear && point.year <= endYear);
  const first = series[0];
  const last = series[series.length - 1];
  if (!first || !last || first.year === last.year) return { trend: 'neutral' };

  const change = first.value === 0 ? 0 : (last.value - first.value) / Math.abs(first.value);
  const base = { fromYear: first.year, toYear: last.year, fromValue: first.value, toValue: last.value, change };
  const direction = IMPROVES_WHEN[key];
  if (!direction) return { ...base, trend: 'neutral' };

  const improvement = direction === 'up' ? change : -change; // positivo = melhorou
  if (improvement >= IMPROVE_THRESHOLD) return { ...base, trend: 'good' };
  if (-improvement >= WORSEN_THRESHOLD) return { ...base, trend: 'bad' };
  return { ...base, trend: 'neutral' };
};
