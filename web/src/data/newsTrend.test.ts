import { describe, expect, it } from 'vitest';
import { CHART_CONFIGS } from './chartConfig';
import { GROUP_TREND_KEY, IMPROVE_THRESHOLD, IMPROVES_WHEN, NEWS_WINDOW_YEARS, WORSEN_THRESHOLD, getIndicatorTrend } from './newsTrend';
import { dataService } from '../services/dataService';

const indicatorKeys = CHART_CONFIGS.flatMap(config => config.toggles.filter(t => !t.isGroup).map(t => t.key));
const years = dataService.getAvailableYears();
const lastYear = years[years.length - 1];

describe('newsTrend', () => {
  it('only classifies indicators that exist in the charts', () => {
    Object.keys(IMPROVES_WHEN).forEach(key => expect(indicatorKeys).toContain(key));
  });

  it('stays inside the six years that end at the selected year', () => {
    [lastYear, 2022, 2010].forEach(endYear => {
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
    // Série que termina um ano antes do último ano selecionado
    const key = indicatorKeys.find(k => {
      const series = dataService.getIndicatorSeries(k).filter(p => p.value !== null);
      return series[series.length - 1]?.year === lastYear - 1;
    });
    expect(key).toBeDefined();
    const trend = getIndicatorTrend(key!, lastYear);
    expect(trend.fromYear).toBe(lastYear - NEWS_WINDOW_YEARS);
    expect(trend.toYear).toBe(lastYear - 1);
  });

  it('treats more women in parliament as good news', () => {
    expect(IMPROVES_WHEN.pr_f).toBe('up');
    expect(GROUP_TREND_KEY.pr).toBe('pr_f');
  });

  it('keeps indicators without a clear direction neutral', () => {
    ['selic_rate', 'brl_to_usd', 'population', 'external_debt', 'military_expenditure', 'health_expenditure', 'gov_edu_expenditure'].forEach(key =>
      expect(getIndicatorTrend(key, lastYear).trend).toBe('neutral'),
    );
  });

  it('applies the direction and the improve/worsen thresholds', () => {
    [lastYear, 2014].forEach(endYear => indicatorKeys.forEach(key => {
      const { trend, change } = getIndicatorTrend(key, endYear);
      if (!IMPROVES_WHEN[key] || change === undefined) return;
      const improvement = IMPROVES_WHEN[key] === 'up' ? change : -change;
      const expected = improvement >= IMPROVE_THRESHOLD ? 'good' : -improvement >= WORSEN_THRESHOLD ? 'bad' : 'neutral';
      expect(trend).toBe(expected);
    }));
  });
});
