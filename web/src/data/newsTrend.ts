import { dataService } from '../services/dataService';

// Classifies indicators as good/bad/neutral news by comparing the first and last values
// within the NEWS_WINDOW_YEARS window that ends at the selected year.

export const NEWS_WINDOW_YEARS = 6;

export const IMPROVE_THRESHOLD = 0.03;
export const WORSEN_THRESHOLD = 0.02;
export const STRICT_IMPROVE_THRESHOLD = 0.03;
export const INFLATION_GOOD_BELOW = 4;
export const INFLATION_BAD_ABOVE = 5;

export type NewsFilter = 'good' | 'bad';
export type Trend = NewsFilter | 'neutral';

type Rule = 'relative' | 'points' | 'strict' | 'inflation';

interface IndicatorRule {
  improves: 'up' | 'down';
  rule: Rule;
}

const up = (rule: Rule = 'relative'): IndicatorRule => ({ improves: 'up', rule });
const down = (rule: Rule = 'relative'): IndicatorRule => ({ improves: 'down', rule });

// Indicators not listed have no clear "better" direction and are always neutral.
export const NEWS_RULES: Record<string, IndicatorRule> = {
  inflation: down('inflation'),
  unemployment: down('points'),
  poverty_3dollar: down('points'),
  hdi: up(),
  gini: down('strict'),
  homicides: down(),
  homeless_cadunico: down(),
  life_expectancy: up(),
  literacy: up('points'),
  under5_mortality: down(),
  co2: down('strict'),
  co2_per_capita: down('strict'),
  forest_area: up('points'),
  amazon_deforestation: down(),
  wildfires: down(),
  gdp: up(),
  gdp_capita: up(),
  gni_capita: up(),
  gnipc: up(),
  public_debt_gross: down('points'),
  mys: up(),
  pr_f: up('points'), // women in parliament
};

// Chart groups classified by one of their series
export const GROUP_TREND_KEY: Record<string, string> = {
  pr: 'pr_f',
};

const STRICT_RULE_NOTE =
  `Só uma redução de mais de ${STRICT_IMPROVE_THRESHOLD * 100}% conta como boa notícia; manter o nível ou subir conta como má.`;

// Shown in the chart's "O que significa?" dialog
export const NEWS_RULE_NOTES: Record<string, string> = {
  gini: `${STRICT_RULE_NOTE} O Brasil está entre os países mais desiguais do mundo.`,
  co2: STRICT_RULE_NOTE,
  co2_per_capita: STRICT_RULE_NOTE,
  inflation:
    `A inflação é avaliada pela média anual dos ${NEWS_WINDOW_YEARS} anos do período, ` +
    `calculada a partir da inflação acumulada: abaixo de ${INFLATION_GOOD_BELOW}% ao ano é boa notícia, ` +
    `acima de ${INFLATION_BAD_ABOVE}% é má.`,
};

export interface IndicatorTrend {
  trend: Trend;
  rule?: Rule;
  fromYear?: number;
  toYear?: number;
  fromValue?: number;
  toValue?: number;
  change?: number; // relative: 0.1 = +10%
  pointsChange?: number;
  annualAverage?: number;
  accumulated?: number;
}

const numericSeries = (key: string) =>
  dataService
    .getIndicatorSeries(key)
    .map(point => ({ year: point.year, value: point.value === null ? NaN : Number(point.value) }))
    .filter(point => Number.isFinite(point.value));

// Compounded inflation over the window, (1+i₁)×(1+i₂)×… − 1, and its annual equivalent
const inflationTrend = (key: string, endYear: number): IndicatorTrend => {
  const years = numericSeries(key).filter(point => point.year > endYear - NEWS_WINDOW_YEARS && point.year <= endYear);
  if (years.length < 2) return { trend: 'neutral' };

  const factor = years.reduce((product, point) => product * (1 + point.value / 100), 1);
  const accumulated = (factor - 1) * 100;
  const annualAverage = (Math.pow(factor, 1 / years.length) - 1) * 100;
  const trend: Trend =
    annualAverage < INFLATION_GOOD_BELOW ? 'good' : annualAverage > INFLATION_BAD_ABOVE ? 'bad' : 'neutral';
  return {
    trend,
    rule: 'inflation',
    fromYear: years[0].year,
    toYear: years[years.length - 1].year,
    accumulated,
    annualAverage,
  };
};

export const getIndicatorTrend = (key: string, endYear: number): IndicatorTrend => {
  const config = NEWS_RULES[key];
  if (config?.rule === 'inflation') return inflationTrend(key, endYear);

  // The start year stays fixed even when the series ends before endYear
  const startYear = endYear - NEWS_WINDOW_YEARS;
  const series = numericSeries(key).filter(point => point.year >= startYear && point.year <= endYear);
  const first = series[0];
  const last = series[series.length - 1];
  if (!first || !last || first.year === last.year) return { trend: 'neutral' };

  const change = first.value === 0 ? 0 : (last.value - first.value) / Math.abs(first.value);
  const pointsChange = last.value - first.value;
  const base = { fromYear: first.year, toYear: last.year, fromValue: first.value, toValue: last.value, change };
  if (!config) return { ...base, trend: 'neutral' };

  const sign = config.improves === 'up' ? 1 : -1;
  if (config.rule === 'strict') {
    const improvement = sign * change;
    const trend: Trend = improvement > STRICT_IMPROVE_THRESHOLD ? 'good' : improvement <= 0 ? 'bad' : 'neutral';
    return { ...base, rule: 'strict', trend };
  }

  const improvement = config.rule === 'points' ? (sign * pointsChange) / 100 : sign * change;
  const trend: Trend =
    improvement >= IMPROVE_THRESHOLD ? 'good' : -improvement >= WORSEN_THRESHOLD ? 'bad' : 'neutral';
  return { ...base, rule: config.rule, pointsChange: config.rule === 'points' ? pointsChange : undefined, trend };
};
