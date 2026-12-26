import { describe, expect, it } from 'vitest';
import { CHART_CONFIGS } from './chartConfig';
import {
  GROUP_TREND_KEY,
  IMPROVE_THRESHOLD,
  INFLATION_BAD_ABOVE,
  INFLATION_GOOD_BELOW,
  NEWS_RULES,
  NEWS_RULE_NOTES,
  NEWS_WINDOW_YEARS,
  STRICT_IMPROVE_THRESHOLD,
  WORSEN_THRESHOLD,
  getIndicatorTrend,
} from './newsTrend';
import { dataService } from '../services/dataService';

const indicatorKeys = CHART_CONFIGS.flatMap(config => config.toggles.filter(t => !t.isGroup).map(t => t.key));
const years = dataService.getAvailableYears();
const lastYear = years[years.length - 1];
const endYears = [lastYear, 2022, 2014, 2010];

const expectedTrend = (key: string, endYear: number) => {
  const { rule, change, pointsChange, annualAverage } = getIndicatorTrend(key, endYear);
  const config = NEWS_RULES[key];
  if (!config || !rule) return 'neutral';
  const sign = config.improves === 'up' ? 1 : -1;
  if (rule === 'inflation') {
    return annualAverage! < INFLATION_GOOD_BELOW ? 'good' : annualAverage! > INFLATION_BAD_ABOVE ? 'bad' : 'neutral';
  }
  if (rule === 'strict') {
    const improvement = sign * change!;
    return improvement > STRICT_IMPROVE_THRESHOLD ? 'good' : improvement <= 0 ? 'bad' : 'neutral';
  }
  const improvement = rule === 'points' ? (sign * pointsChange!) / 100 : sign * change!;
  return improvement >= IMPROVE_THRESHOLD ? 'good' : -improvement >= WORSEN_THRESHOLD ? 'bad' : 'neutral';
};

describe('newsTrend', () => {
  it('only classifies indicators that exist in the charts', () => {
    Object.keys(NEWS_RULES).forEach(key => expect(indicatorKeys).toContain(key));
    Object.keys(NEWS_RULE_NOTES).forEach(key => expect(NEWS_RULES[key]).toBeDefined());
  });

  it('stays inside the window of years that end at the selected year', () => {
    endYears.forEach(endYear => {
      indicatorKeys.forEach(key => {
        const trend = getIndicatorTrend(key, endYear);
        if (trend.fromYear === undefined || trend.toYear === undefined) return;
        expect(trend.fromYear).toBeGreaterThanOrEqual(endYear - NEWS_WINDOW_YEARS);
        expect(trend.toYear).toBeLessThanOrEqual(endYear);
        expect(trend.toYear).toBeGreaterThan(trend.fromYear);
      });
    });
  });

  it('does not stretch the lower bound when the latest year has no data', () => {
    const key = indicatorKeys.find(k => {
      if (NEWS_RULES[k]?.rule === 'inflation') return false;
      const series = dataService.getIndicatorSeries(k).filter(p => p.value !== null);
      return series[series.length - 1]?.year === lastYear - 1;
    });
    expect(key).toBeDefined();
    const trend = getIndicatorTrend(key!, lastYear);
    expect(trend.fromYear).toBe(lastYear - NEWS_WINDOW_YEARS);
    expect(trend.toYear).toBe(lastYear - 1);
  });

  it('applies each rule and its thresholds', () => {
    endYears.forEach(endYear => indicatorKeys.forEach(key => {
      expect(getIndicatorTrend(key, endYear).trend).toBe(expectedTrend(key, endYear));
    }));
  });

  it('uses percentage points for indicators that are already percentages', () => {
    ['unemployment', 'poverty_3dollar', 'literacy', 'forest_area', 'public_debt_gross', 'pr_f'].forEach(key =>
      expect(NEWS_RULES[key].rule).toBe('points'),
    );
  });

  it('uses the strict rule for Gini and CO2', () => {
    ['gini', 'co2', 'co2_per_capita'].forEach(key => expect(NEWS_RULES[key]).toEqual({ improves: 'down', rule: 'strict' }));
  });

  it('measures inflation by the annual average of the accumulated rate over the window', () => {
    const trend = getIndicatorTrend('inflation', lastYear);
    const values = dataService
      .getIndicatorSeries('inflation')
      .filter(p => p.year > lastYear - NEWS_WINDOW_YEARS && p.year <= lastYear && p.value !== null)
      .map(p => Number(p.value));
    expect(values).toHaveLength(NEWS_WINDOW_YEARS);
    const factor = values.reduce((product, value) => product * (1 + value / 100), 1);
    expect(trend.accumulated).toBeCloseTo((factor - 1) * 100, 6);
    expect(trend.annualAverage).toBeCloseTo((Math.pow(factor, 1 / values.length) - 1) * 100, 6);
  });

  it('treats more women in parliament as good news', () => {
    expect(NEWS_RULES.pr_f.improves).toBe('up');
    expect(GROUP_TREND_KEY.pr).toBe('pr_f');
  });

  it('keeps indicators without a clear direction neutral', () => {
    ['gdp_growth', 'selic_rate', 'brl_to_usd', 'population', 'external_debt', 'military_expenditure', 'health_expenditure', 'gov_edu_expenditure'].forEach(key =>
      expect(getIndicatorTrend(key, lastYear).trend).toBe('neutral'),
    );
  });
});
