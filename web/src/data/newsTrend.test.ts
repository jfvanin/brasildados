import { describe, expect, it } from 'vitest';
import { CHART_CONFIGS } from './chartConfig';
import { IMPROVES_WHEN, NEWS_WINDOW_YEARS, getIndicatorTrend } from './newsTrend';

const indicatorKeys = CHART_CONFIGS.flatMap(config => config.toggles.filter(t => !t.isGroup).map(t => t.key));

describe('newsTrend', () => {
  it('only classifies indicators that exist in the charts', () => {
    Object.keys(IMPROVES_WHEN).forEach(key => expect(indicatorKeys).toContain(key));
  });

  it('compares the latest value with one at most six years earlier', () => {
    indicatorKeys.forEach(key => {
      const trend = getIndicatorTrend(key);
      if (trend.fromYear === undefined || trend.toYear === undefined) return;
      expect(trend.toYear - trend.fromYear).toBeGreaterThan(0);
      expect(trend.toYear - trend.fromYear).toBeLessThanOrEqual(NEWS_WINDOW_YEARS);
    });
  });

  it('keeps indicators without a clear direction neutral', () => {
    ['selic_rate', 'brl_to_usd', 'population', 'external_debt', 'military_expenditure'].forEach(key =>
      expect(getIndicatorTrend(key).trend).toBe('neutral'),
    );
  });

  it('applies the improvement direction', () => {
    indicatorKeys.forEach(key => {
      const { trend, change } = getIndicatorTrend(key);
      if (trend === 'neutral' || change === undefined) return;
      const improved = IMPROVES_WHEN[key] === 'up' ? change > 0 : change < 0;
      expect(trend).toBe(improved ? 'good' : 'bad');
    });
  });
});
