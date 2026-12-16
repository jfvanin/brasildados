import { BrazilData, ChartDataPoint, IndicatorInfo, IndicatorSource, PresidencyPeriod, PresidencyStat, PARTY_COLORS, PartyCode, presidentNicks } from '../types';
import brazilData from '../dados_brasil.json';
import indicatorSources from '../data/indicatorSources.json';

const SOURCES = indicatorSources as Record<string, IndicatorSource>;

class DataService {
    private data: BrazilData;

    constructor() {
        this.data = brazilData as any; // Type assertion to handle complex nested structure
    }

    // Get all available years
    getAvailableYears(): number[] {
        return Object.keys(this.data.years)
            .map(year => parseInt(year))
            .sort((a, b) => a - b);
    }

    // Get chart data for specific indicators
    getChartData(indicators: string[]): ChartDataPoint[] {
        const years = this.getAvailableYears();

        return years.map(year => {
            const yearData = this.data.years[year.toString()];
            const dataPoint: ChartDataPoint = { year };

            indicators.forEach(indicator => {
                if (yearData?.data[indicator]?.value !== null && yearData?.data[indicator]?.value !== undefined) {
                    const value = parseFloat(yearData.data[indicator].value!.toString());
                    if (!isNaN(value)) {
                        dataPoint[indicator] = value;
                    }
                }
            });

            return dataPoint;
        });
    }

    getIndicatorSeries(indicator: string) {
        return this.getAvailableYears().map(year => {
            const point = this.data.years[year.toString()]?.data[indicator];
            return {
                year,
                value: point?.value ?? null,
                globalAverage: point?.global_average_value ?? null,
                latamAverage: point?.latam_average_value ?? null,
                source: point?.source || null,
            };
        });
    }

    getIndicatorInfo(indicator: string): IndicatorInfo | null {
        return this.data.indicator_info?.[indicator] ?? null;
    }

    // Get chart data for specific indicators with year range filtering
    getChartDataWithRange(indicators: string[], startYear?: number, endYear?: number): ChartDataPoint[] {
        const allYears = this.getAvailableYears();
        const years = allYears.filter(year => {
            if (startYear && year < startYear) return false;
            if (endYear && year > endYear) return false;
            return true;
        });

        return years.map(year => {
            const yearData = this.data.years[year.toString()];
            const dataPoint: ChartDataPoint = { year };

            indicators.forEach(indicator => {
                if (yearData?.data[indicator]?.value !== null && yearData?.data[indicator]?.value !== undefined) {
                    const value = parseFloat(yearData.data[indicator].value!.toString());
                    if (!isNaN(value)) {
                        dataPoint[indicator] = value;
                    }
                }

                // Add global average if available
                if (yearData?.data[indicator]?.global_average_value !== null &&
                    yearData?.data[indicator]?.global_average_value !== undefined) {
                    const globalValue = parseFloat(yearData.data[indicator].global_average_value!.toString());
                    if (!isNaN(globalValue)) {
                        dataPoint[`${indicator}_global`] = globalValue;
                    }
                }

                // Add Latin America average if available
                if (yearData?.data[indicator]?.latam_average_value !== null &&
                    yearData?.data[indicator]?.latam_average_value !== undefined) {
                    const latamValue = parseFloat(yearData.data[indicator].latam_average_value!.toString());
                    if (!isNaN(latamValue)) {
                        dataPoint[`${indicator}_latam`] = latamValue;
                    }
                }
            });

            return dataPoint;
        });
    }

    // Get presidency periods with colors
    getPresidencyPeriods(): PresidencyPeriod[] {
        const years = this.getAvailableYears();
        const periods: PresidencyPeriod[] = [];
        let currentPeriod: Partial<PresidencyPeriod> | null = null;

        years.forEach(year => {
            const government = this.data.years[year.toString()]?.government;

            if (government) {
                if (!currentPeriod ||
                    currentPeriod.president !== government.president ||
                    currentPeriod.party !== government.party) {

                    // Close previous period
                    if (currentPeriod) {
                        currentPeriod.endYear = year - 1;
                        periods.push(currentPeriod as PresidencyPeriod);
                    }

                    // Start new period
                    currentPeriod = {
                        president: government.president,
                        presidentNick: presidentNicks[government.president] || government.president.split(' ').slice(-1)[0], // Get last name or nickname
                        party: government.party,
                        startYear: year,
                        color: PARTY_COLORS[government.party as PartyCode] || PARTY_COLORS.default
                    };
                }
            }
        });

        // Close last period
        if (currentPeriod) {
            (currentPeriod as PresidencyPeriod).endYear = years[years.length - 1];
            periods.push(currentPeriod as PresidencyPeriod);
        }

        return periods;
    }

    // Get data title for an indicator
    getIndicatorTitle(indicator: string): string {
        const years = Object.keys(this.data.years);
        for (const year of years) {
            const data = this.data.years[year].data[indicator];
            if (data && data.title) {
                return data.title;
            }
        }
        return indicator;
    }

    // Exact series (publisher, code and verification link) for an indicator
    getIndicatorSourceDetail(indicator: string): IndicatorSource | null {
        return SOURCES[indicator] ?? null;
    }

    // Get source for a specific indicator ("<url> (<publisher>)")
    getIndicatorSource(indicator: string): string | null {
        const detail = SOURCES[indicator];
        if (detail) return `${detail.url} (${detail.publisher})`;
        const years = Object.keys(this.data.years);
        for (const year of years) {
            const data = this.data.years[year].data[indicator];
            if (data && data.source) {
                return data.source;
            }
        }
        return null;
    }

    // Institutions behind the data, with their home page, for the footer
    getSourcePublishers(): { publisher: string; url: string }[] {
        const publishers = new Map<string, string>();
        Object.values(SOURCES).forEach(source => {
            if (!publishers.has(source.publisher)) publishers.set(source.publisher, new URL(source.url).origin);
        });
        return Array.from(publishers, ([publisher, url]) => ({ publisher, url }))
            .sort((a, b) => a.publisher.localeCompare(b.publisher, 'pt-BR'));
    }

    // Get government info for a specific year
    getGovernmentInfo(year: number) {
        return this.data.years[year.toString()]?.government;
    }

    // Get main dashboard title from meta data
    getMainTitle(): string {
        const country = this.data.meta?.country?.value || 'Brasil';
        return `Dados do ${country}`;
    }

    // Get main dashboard subtitle/description
    getMainSubtitle(): string {
        return 'Visualização interativa de indicadores econômicos, sociais e ambientais do Brasil';
    }

    // Numeric value of an indicator for a year, or null when absent/non-numeric
    private getNumericValue(indicator: string, year: number): number | null {
        const raw = this.data.years[year.toString()]?.data[indicator]?.value;
        if (raw === null || raw === undefined) return null;
        const value = parseFloat(raw.toString());
        return isNaN(value) ? null : value;
    }

    // Per-presidency aggregates of one indicator inside the selected year range
    getPresidencyStats(indicator: string, startYear?: number, endYear?: number): PresidencyStat[] {
        const stats: PresidencyStat[] = [];
        const periods = this.getPresidencyPeriods();

        periods.forEach((period, index) => {
            const from = Math.max(period.startYear, startYear ?? period.startYear);
            const to = Math.min(period.endYear, endYear ?? period.endYear);
            if (from > to) return;

            const values: number[] = [];
            for (let year = from; year <= to; year++) {
                const value = this.getNumericValue(indicator, year);
                if (value !== null) values.push(value);
            }
            if (values.length === 0) return;

            const average = values.reduce((sum, value) => sum + value, 0) / values.length;
            const lastValue = values[values.length - 1];

            // Find last available value from the previous government period
            let prevLastValue: number | null = null;
            if (index > 0) {
                const prevPeriod = periods[index - 1];
                for (let year = prevPeriod.endYear; year >= prevPeriod.startYear; year--) {
                    const v = this.getNumericValue(indicator, year);
                    if (v !== null) { prevLastValue = v; break; }
                }
            }

            const delta = prevLastValue !== null ? lastValue - prevLastValue : null;

            stats.push({
                president: period.president,
                presidentNick: period.presidentNick,
                party: period.party,
                color: period.color,
                startYear: from,
                endYear: to,
                average,
                delta,
                yearsWithData: values.length,
            });
        });

        return stats;
    }

    // Check if indicator has global average values
    hasGlobalAverage(indicator: string): boolean {
        return this.hasField(indicator, 'global_average_value');
    }

    // Check if indicator has Latin America average values
    hasLatamAverage(indicator: string): boolean {
        return this.hasField(indicator, 'latam_average_value');
    }

    private hasField(indicator: string, field: 'global_average_value' | 'latam_average_value'): boolean {
        return Object.values(this.data.years).some(yearData => {
            const value = yearData.data[indicator]?.[field];
            return value !== null && value !== undefined;
        });
    }
}

export const dataService = new DataService();
