export interface DataPoint {
    value: string | number | null;
    title: string;
    source: string;
    global_average_value?: string | number | null;
    latam_average_value?: string | number | null; // Latin America & Caribbean average (same source as the global one)
}

export interface GovernmentInfo {
    president: string;
    party: string;
}

export interface YearData {
    data: Record<string, DataPoint>;
    government: GovernmentInfo;
}

export interface BrazilData {
    meta: Record<string, DataPoint>;
    indicator_info: Record<string, IndicatorInfo>;
    years: Record<string, YearData>;
}

export interface IndicatorInfo {
    description: string;
    interpretation?: string;
}

export interface ChartDataExport {
    data: ChartDataPoint[];
    toggles: ToggleOption[];
    title: string;
}

export interface ChartDataPoint {
    year: number;
    [key: string]: number | string;
}

export interface ToggleOption {
    key: string;
    title: string;
    enabled: boolean;
    color: string;
    hidden?: boolean; // Optional property to hide the toggle
    isGroup?: boolean; // Indicates if this toggle is umbrella of toggle group
    showGlobalAverage?: boolean; // Indicates if this toggle should show global average
    showLatamAverage?: boolean; // Latin America average line; defaults to showGlobalAverage
}

export interface ChartConfig {
    title: string;
    type: 'multiple' | 'exclusive';
    toggles: ToggleOption[];
    dataKeys: string[];
    groups?: Record<string, string[] | undefined>; // For exclusive toggles, group keys to toggle
}

// Exact series an indicator comes from (web/src/data/indicatorSources.json)
export interface IndicatorSource {
    publisher: string;
    series: string;
    url: string;
    update?: { provider: string; [option: string]: unknown };
}

// Institutional milestone shown on the charts, always backed by the official legal text
export interface Milestone {
    year: number;
    date: string; // ISO date of enactment/start
    label: string; // short label shown on the chart
    description: string;
    legalAct: string; // e.g. "Emenda Constitucional nº 95/2016"
    url: string; // official text (planalto.gov.br)
}

// Aggregated indicator statistics for one presidency period
export interface PresidencyStat {
    president: string;
    presidentNick: string;
    party: string;
    color: string;
    startYear: number; // clipped to the selected range
    endYear: number;
    average: number;
    delta: number | null; // last minus first available value in the period (null if fewer than 2 values)
    yearsWithData: number;
}

export interface IndicatorCatalogEntry {
    key: string;
    slug?: string;
    title: string;
    category?: string;
    source?: string | null;
    hasGlobalAverage?: boolean;
    hasLatamAverage?: boolean;
}

export interface PresidencyPeriod {
    president: string;
    presidentNick: string; // Nickname or last name of the president
    party: string;
    startYear: number;
    endYear: number;
    color: string;
}

export interface YearRange {
    startYear: number;
    endYear: number;
}

export interface DraggableTimelineProps {
    periods: PresidencyPeriod[];
    startYear: number;
    endYear: number;
    selectedRange: YearRange;
    onRangeChange: (range: YearRange) => void;
}

// Party color mapping
export const PARTY_COLORS = {
    'PRN': '#68BA7F', // Green
    'PMDB': '#FFDE21', // Light Green
    'PSDB': '#FFEA99', // Yellow
    'PT': '#43A047', // Dark Green
    'PT - PMDB': '#82A903', // Dark Green
    'MDB': '#FFDE21', // Light Green (same as PMDB)
    'PSL/PL': '#E0BC00', // Bright Yellow
    'PL': '#E0BC00', // Bright Yellow
    'default': '#4CAF50' // Default green
} as const;

export const presidentNicks: Record<string, string> = {
    'Fernando Henrique Cardoso': 'FHC',
    'Luiz Inácio Lula da Silva': 'Lula',
    'Dilma Rousseff': 'Dilma',
    'Dilma Rousseff - Michel Temer': 'D-T', // Transition year
    'Michel Temer': 'Temer',
    'Jair Messias Bolsonaro': 'Bolsonaro',
    'Itamar Franco': 'Itamar',
    'Fernando Collor de Mello': 'Collor',
};

export type PartyCode = keyof typeof PARTY_COLORS;
