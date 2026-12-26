'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import brazilOutline from '../data/brazilOutline.json';
import { dataService } from '../services/dataService';
import { ToggleOption, YearRange } from '../types';
import ToggleSection from './ToggleSection';
import Chart from './Chart';
import PresidencyTimeline from './PresidencyTimeline';
import PresidencyComparison from './PresidencyComparison';
import YearRangeControls from './YearRangeControls';
import IndicatorDataTable from './IndicatorDataTable';
import SourceLink from './SourceLink';
import { CHART_CONFIGS } from '../data/chartConfig';
import { encodeStateToParams, ComparisonState } from '../utils/urlState';
import { getIndicatorTrend, GROUP_TREND_KEY, IndicatorTrend, IMPROVE_THRESHOLD, NewsFilter, NEWS_WINDOW_YEARS, WORSEN_THRESHOLD } from '../data/newsTrend';

const formatNumber = (value: number, digits = 1) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
const signed = (value: number, digits = 1) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatNumber(Math.abs(value), digits)}`;
import { formatWithUnit } from '../utils/format';

const SHORTCUT_CLASS = 'group flex min-h-[88px] w-full items-center gap-4 rounded-2xl border border-white/20 px-5 py-4 shadow-2xl backdrop-blur-sm transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brazil-navy';

interface DashboardProps { initialYearRange: YearRange; initialShowMilestones?: boolean }

const Dashboard: React.FC<DashboardProps> = ({ initialYearRange, initialShowMilestones = false }) => {
  const [displayAbout, setDisplayAbout] = useState(false);
  const chartConfigs = CHART_CONFIGS;

  const comparisonIndicators = useMemo(() => {
    const indicators = new Map<string, string>();
    chartConfigs.forEach(config => {
      config.toggles.forEach(toggle => {
        if (!toggle.isGroup && !indicators.has(toggle.key)) {
          indicators.set(toggle.key, toggle.title);
        }
      });
    });
    return Array.from(indicators, ([key, title]) => ({ key, title }));
  }, [chartConfigs]);

  // Get data
  const presidencyPeriods = useMemo(() => dataService.getPresidencyPeriods(), []);
  const sources = useMemo(() => dataService.getSourcePublishers(), []);
  const availableYears = useMemo(() => dataService.getAvailableYears(), []);

  const startYear = availableYears[0] || 1990;
  const endYear = availableYears[availableYears.length - 1] || 2024;

  const [chartStates, setChartStates] = useState<ToggleOption[][]>(
    chartConfigs.map(config => config.toggles)
  );

  // Year range filtering state
  const [selectedYearRange, setSelectedYearRange] = useState<YearRange>(initialYearRange);

  // Boas / más notícias: guarda os seletores de antes para restaurar ao desligar o filtro
  const [newsFilter, setNewsFilter] = useState<NewsFilter | null>(null);
  const [statesBeforeNews, setStatesBeforeNews] = useState<ToggleOption[][] | null>(null);

  const trends = useMemo(() => {
    const map: Record<string, IndicatorTrend> = {};
    chartConfigs.forEach(config => config.toggles.forEach(toggle => {
      const trendKey = toggle.isGroup ? GROUP_TREND_KEY[toggle.key] : toggle.key;
      if (trendKey) map[toggle.key] = getIndicatorTrend(trendKey, selectedYearRange.endYear);
    }));
    return map;
  }, [chartConfigs, selectedYearRange.endYear]);

  const trendNotes = useMemo(() => {
    const notes: Record<string, string> = {};
    Object.entries(trends).forEach(([key, trend]) => {
      if (trend.annualAverage !== undefined && trend.accumulated !== undefined) {
        notes[key] = `${trend.fromYear}–${trend.toYear}: média de ${formatNumber(trend.annualAverage, 2)}% ao ano (acumulada ${formatNumber(trend.accumulated)}%)`;
        return;
      }
      if (trend.fromValue === undefined || trend.toValue === undefined) return;
      const title = dataService.getIndicatorTitle(GROUP_TREND_KEY[key] ?? key);
      const variation = trend.pointsChange !== undefined
        ? `${signed(trend.pointsChange)} p.p.`
        : trend.change !== undefined ? `${signed(trend.change * 100)}%` : '';
      notes[key] = (GROUP_TREND_KEY[key] ? 'Mulheres · ' : '') +
        `${trend.fromYear}: ${formatWithUnit(trend.fromValue, title)} → ${trend.toYear}: ${formatWithUnit(trend.toValue, title)}` +
        (variation ? ` (${variation})` : '');
    });
    return notes;
  }, [trends]);

  // Com o filtro ligado, gráficos sem nenhum indicador visível somem
  const chartHasNews = (chartIndex: number) =>
    !newsFilter || chartStates[chartIndex].some(toggle => !toggle.hidden);

  const handleNewsFilter = (filter: NewsFilter) => {
    if (newsFilter === filter) {
      setNewsFilter(null);
      if (statesBeforeNews) setChartStates(statesBeforeNews);
      setStatesBeforeNews(null);
      return;
    }
    if (!newsFilter) setStatesBeforeNews(chartStates);
    setNewsFilter(filter);
  };

  // Aplica o filtro e o refaz quando o ano final selecionado muda
  useEffect(() => {
    if (!newsFilter) return;
    setChartStates(chartConfigs.map(config => {
      // Só entram os seletores visíveis; grupos só quando têm uma série de referência
      const matching = config.toggles
        .filter(toggle => !toggle.hidden && trends[toggle.key]?.trend === newsFilter)
        .map(toggle => toggle.key);
      const enabledKeys = new Set(config.type === 'multiple' ? matching : matching.slice(0, 1));
      // Ativar um grupo ativa as séries que ele agrupa (que continuam ocultas nos seletores)
      [...enabledKeys].forEach(key => config.groups?.[key]?.forEach(member => enabledKeys.add(member)));
      return config.toggles.map(toggle => ({
        ...toggle,
        hidden: toggle.hidden || !matching.includes(toggle.key),
        enabled: enabledKeys.has(toggle.key),
      }));
    }));
  }, [newsFilter, trends, chartConfigs]);

  const newsFromYear = selectedYearRange.endYear - NEWS_WINDOW_YEARS;

  // Institutional milestones (laws/amendments) drawn on every chart
  const [showMilestones, setShowMilestones] = useState(initialShowMilestones);

  // Presidency comparison controls stay local; only years are reflected in the URL
  const [comparison, setComparison] = useState<ComparisonState>({
    indicator: 'gdp_growth',
    metric: 'delta',
  });

  // Keep the year range and the milestone toggle in sync with the URL
  useEffect(() => {
    if (selectedYearRange === initialYearRange && showMilestones === initialShowMilestones) return; // Avoid unnecessary URL updates
    const params = encodeStateToParams(selectedYearRange, showMilestones);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [selectedYearRange, showMilestones]);

  const handleToggle = (chartIndex: number, key: string) => {
  
    setChartStates(prevStates => {
      const newStates = [...prevStates];
      
      if (chartConfigs[chartIndex].type === 'multiple') {
        // First chart (Indicadores Econômicos Principais) - allow multiple selections
        newStates[chartIndex] = newStates[chartIndex].map(toggle =>
          toggle.key === key ? { ...toggle, enabled: !toggle.enabled } : toggle
        );
      } else {
        const group = chartConfigs[chartIndex].groups?.[key] || []; 
        newStates[chartIndex] = newStates[chartIndex]
          .map(toggle => ({
          ...toggle,
          enabled: toggle.key === key || group.includes(toggle.key)
        }));
      }
      
      return newStates;
    });
  };

  const handleYearRangeChange = (range: YearRange) => {
    setSelectedYearRange(range);
  };

  const handleResetYearRange = () => {
    setSelectedYearRange({ startYear, endYear });
  };

  const handleScrollToComparison = () => {
    document.getElementById('presidency-comparison')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const getChartData = (chartIndex: number) => {
    const enabledKeys = chartStates[chartIndex]
      .filter(toggle => toggle.enabled && !toggle.isGroup)
      .map(toggle => toggle.key);
    
    return dataService.getChartDataWithRange(
      enabledKeys, 
      selectedYearRange.startYear, 
      selectedYearRange.endYear
    );
  };

  return (
    <div className="min-h-screen bg-brazil-gradient">
      <div className="container mx-auto px-0 sm:px-4 py-8">
        {/* Header */}
        <header className="text-center mb-6 fade-in">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4 bg-gradient-to-r from-white to-brazil-yellow-200 bg-clip-text text-transparent">
            <b className='text-green-600'>Brasil</b><b className='text-yellow-300'>Dados</b>
          </h1>
          <h2 className="text-xl md:text-2xl text-white/90 max-w-4xl mx-auto leading-relaxed">
            Visualização interativa de indicadores econômicos, sociais e ambientais do Brasil
          </h2>
          <button className="mt-4 text-white/70 hover:text-white transition-colors underline" onClick={() => setDisplayAbout(!displayAbout)}>Entenda</button>
            <div
              className={`px-2 text-white/70 text-xs sm:text-sm max-w-[800px] mx-auto transition-all duration-700 ease-in-out overflow-hidden ${displayAbout ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
            >
              <p className="text-white/70 mt-4">
              Este dashboard nasceu da crença de que informação de qualidade é fundamental para 
              um debate público mais qualificado. Aqui você pode acompanhar a evolução de 
              indicadores econômicos, sociais e ambientais, conectando dados com a realidade 
              que vivemos e ajudando a distinguir fatos de narrativas. Nosso país merece 
              decisões baseadas em evidências, e este é um serviço gratuito para todos que 
              acreditam que compreender nosso passado é essencial para construir um futuro melhor.
              </p>
              <p className="text-white/70 mt-3">
              Para os anos mais recentes, alguns indicadores ainda não estão disponíveis nas fontes oficiais que utilizamos — 
              como Banco Mundial, IBGE e ONU. Nesses casos, optamos por manter o dado em branco em vez de usar fontes 
              alternativas de menor rigor, priorizando sempre a precisão e a compatibilidade com os padrões internacionais 
              de mensuração. Acreditamos que um dado ausente é mais honesto do que um dado impreciso.
              </p>
              <p className="text-white/70 mt-3">
              Você pode explorar os dados selecionando os anos no componente a seguir, 
              e todos os gráficos serão atualizados. Alguns dados permitem seleção de multiplos indicadores, outros não. 
              Você pode visualizar os dados em escala linear e logarítmica, além de poder exportar o gráfico.
              </p>
              <h2 className='mt-3'>Dados de {startYear} a {endYear} • {availableYears.length} anos de história</h2>
            </div>
        </header>

        {/* Master Timeline for Year Range Selection */}
        <div className="mb-8 sm:mb-12 fade-in">
          <div className="bg-white/10 backdrop-blur-sm md:rounded-2xl p-2 sm:p-4 md:p-4 md:border md:border-white/20 shadow-2xl">            
            <YearRangeControls
              selectedRange={selectedYearRange}
              totalRange={{ startYear, endYear }}
              onReset={handleResetYearRange}
            />
            
            <p className="text-white/70 mb-3 text-sm mt-4">
              💡 Arraste as bordas amarelas para filtrar os dados por período. Todos os gráficos serão atualizados automaticamente.
            </p>

            <label className="mb-4 inline-flex cursor-pointer select-none items-center gap-2 text-sm text-white/80 hover:text-white">
              <input
                type="checkbox"
                checked={showMilestones}
                onChange={event => setShowMilestones(event.target.checked)}
                className="h-4 w-4 cursor-pointer accent-brazil-yellow-400"
              />
              Mostrar marcos institucionais nos gráficos
              <span className="text-white/50">(leis e emendas, com link para o texto oficial)</span>
            </label>
            
            <PresidencyTimeline
              periods={presidencyPeriods}
              startYear={startYear}
              endYear={endYear}
              selectedRange={selectedYearRange}
              onRangeChange={handleYearRangeChange}
              isInteractive={true}
            />
          </div>
        </div>

        {/* Atalhos: comparativo (nesta página, rola para baixo) e dados por estado (outra página) */}
        <nav aria-label="Atalhos" className="mb-8 sm:mb-12 grid gap-3 px-3 sm:px-0 md:grid-cols-2 md:gap-4 fade-in">
          <button
            type="button"
            onClick={handleScrollToComparison}
            className={`${SHORTCUT_CLASS} bg-green-600/80 hover:bg-green-600 text-white`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15" aria-hidden="true">
              {/* barras comparando períodos */}
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor"><rect x="3" y="11" width="4" height="9" rx="1" /><rect x="10" y="5" width="4" height="15" rx="1" /><rect x="17" y="8" width="4" height="12" rx="1" /></svg>
            </span>
            <span className="flex-1 text-left">
              <span className="block text-lg font-semibold leading-tight">Compare resultados por governo</span>
              <span className="mt-1 block text-sm text-white/80">Como cada indicador mudou em cada mandato</span>
            </span>
            <span className="text-2xl transition-transform duration-200 group-hover:translate-y-1" aria-hidden="true">↓</span>
          </button>

          <Link
            href="/estados"
            className={`${SHORTCUT_CLASS} bg-brazil-yellow-400/90 hover:bg-brazil-yellow-400 text-brazil-navy`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brazil-navy/10" aria-hidden="true">
              <svg viewBox={brazilOutline.viewBox} className="h-9 w-9" fill="currentColor"><path d={brazilOutline.d} /></svg>
            </span>
            <span className="flex-1 text-left">
              <span className="block text-lg font-semibold leading-tight">Explore os dados por estado</span>
              <span className="mt-1 block text-sm text-brazil-navy/75">Mapa e ranking das 27 UFs</span>
            </span>
            <span className="text-2xl transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">→</span>
          </Link>
        </nav>

        {/* Boas e más notícias: filtram os indicadores pela tendência dos últimos anos */}
        <nav aria-label="Filtrar por notícias" className="mb-8 sm:mb-12 grid gap-3 px-3 sm:px-0 md:grid-cols-2 md:gap-4 fade-in">
          {([
            { filter: 'good', label: 'Boas Notícias', icon: '▲', hiddenText: 'bom', color: 'bg-emerald-600/80 hover:bg-emerald-600', ring: 'ring-emerald-300' },
            { filter: 'bad', label: 'Más Notícias', icon: '▼', hiddenText: 'ruim', color: 'bg-red-700/80 hover:bg-red-700', ring: 'ring-red-300' },
          ] as const).map(button => {
            const active = newsFilter === button.filter;
            return (
              <button
                key={button.filter}
                type="button"
                aria-pressed={active}
                onClick={() => handleNewsFilter(button.filter)}
                className={`${SHORTCUT_CLASS} ${button.color} text-white ${active ? `ring-4 ${button.ring}` : ''}`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-2xl" aria-hidden="true">
                  {button.icon}
                </span>
                <span className="flex-1 text-left">
                  <span className="block text-lg font-semibold leading-tight">{button.label}</span>
                  <span className="mt-1 block text-sm text-white/80">
                    {active
                      ? 'Filtro ativo. Clique de novo para ver todos os indicadores'
                      : `De ${newsFromYear} a ${selectedYearRange.endYear}, o que não é ${button.hiddenText} será escondido`}
                  </span>
                </span>
                {active && <span className="text-2xl" aria-hidden="true">✕</span>}
              </button>
            );
          })}
        </nav>

        {newsFilter && (
          <p className="mb-8 px-3 sm:px-0 text-center text-sm text-white/70 fade-in">
            Comparamos o primeiro e o último dado de cada indicador entre {newsFromYear} e {selectedYearRange.endYear}{' '}
            (os {NEWS_WINDOW_YEARS} anos até o fim do período selecionado). Só conta como melhora uma variação de pelo menos {IMPROVE_THRESHOLD * 100}%, e como piora, de pelo menos {WORSEN_THRESHOLD * 100}%;
            indicadores que já são porcentagem usam pontos percentuais. Gini, CO2 e inflação têm regras próprias, explicadas em &quot;O que significa?&quot; de cada gráfico.
            Variações menores e indicadores sem um sentido claro de melhora (como variação do crescimento do PIB, Selic, câmbio, população e gastos públicos por setores específicos) contam como neutros.
          </p>
        )}

        {/* Charts */}
        {chartConfigs.map((config, chartIndex) => chartHasNews(chartIndex) && (
          <div key={chartIndex} className="mb-8 sm:mb-16 fade-in" style={{animationDelay: `${chartIndex * 0.2}s`}}>
            <div className="bg-white/10 backdrop-blur-sm md:rounded-2xl p-3 sm:p-6 md:p-8 md:border md:border-white/20 shadow-2xl hover:bg-white/15 transition-all duration-300">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-gradient-to-b from-brazil-yellow-400 to-brazil-green-500 rounded-full"></div>
                {config.title}
                {(selectedYearRange.startYear !== startYear || selectedYearRange.endYear !== endYear) && (
                  <span className="text-sm bg-brazil-yellow-400 text-brazil-navy px-3 py-1 rounded-full font-medium">
                    Filtrado: {selectedYearRange.startYear}-{selectedYearRange.endYear}
                  </span>
                )}
              </h2>
              
              {/* Toggles */}
              <ToggleSection
                title="Selecionar Indicadores"
                toggles={chartStates[chartIndex]}
                onToggle={(key) => handleToggle(chartIndex, key)}
                notes={newsFilter ? trendNotes : undefined}
              />

              <div className="mb-4 text-xs text-white/50">
                <h3 className="text-md font-semibold text-white mb-3">Fonte:</h3>
                {chartStates[chartIndex]
                  .filter(t => t.enabled && !t.isGroup)
                  .map(t => (
                    <span key={t.key} className="block">
                      <SourceLink indicatorKey={t.key} />
                    </span>
                  ))}
              </div>

              {/* Chart */}
              <div className="mb-6 bg-black/20 rounded-xl py-4 p-0 md:px-4">
                <Chart
                  data={getChartData(chartIndex)}
                  toggles={chartStates[chartIndex]}
                  title={config.title}
                  presidencyPeriods={presidencyPeriods}
                  showMilestones={showMilestones}
                />
              </div>

              {/* Timeline */}
              <PresidencyTimeline
                periods={presidencyPeriods}
                startYear={startYear}
                endYear={endYear}
                selectedRange={selectedYearRange}
                isInteractive={false}
              />

              <IndicatorDataTable category={config.title} indicators={config.toggles} />
            </div>
          </div>
        ))}

        {/* Presidency comparison */}
        <div id="presidency-comparison" className="mb-8 sm:mb-16 fade-in scroll-mt-6">
          <div className="bg-white/10 backdrop-blur-sm md:rounded-2xl p-3 sm:p-6 md:p-8 md:border md:border-white/20 shadow-2xl hover:bg-white/15 transition-all duration-300">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-2 flex items-center gap-3">
              <div className="w-2 h-8 bg-gradient-to-b from-brazil-yellow-400 to-brazil-green-500 rounded-full"></div>
              Comparativo por Governo
              {(selectedYearRange.startYear !== startYear || selectedYearRange.endYear !== endYear) && (
                <span className="text-sm bg-brazil-yellow-400 text-brazil-navy px-3 py-1 rounded-full font-medium">
                  Filtrado: {selectedYearRange.startYear}-{selectedYearRange.endYear}
                </span>
              )}
            </h2>
            <p className="text-white/70 text-sm mb-6">
              Compare como cada indicador se comportou em cada governo.
            </p>
            <PresidencyComparison
              yearRange={selectedYearRange}
              indicators={comparisonIndicators}
              state={comparison}
              onStateChange={setComparison}
            />
          </div>
        </div>

        {/* Sources */}
        <footer className="mt-8 sm:mt-16 fade-in">
          <div className="bg-white/10 backdrop-blur-sm md:rounded-2xl p-3 sm:p-6 md:p-8 md:border md:border-white/20">
            <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
              <div className="w-2 h-6 bg-gradient-to-b from-brazil-green-500 to-brazil-yellow-400 rounded-full"></div>
              Fontes dos Dados
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {sources.map(source => (
                <a
                  key={source.publisher}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white/5 rounded-lg p-3 border border-white/10 hover:bg-white/10 transition-colors"
                >
                  <p className="text-white/90 text-sm leading-relaxed">• {source.publisher}</p>
                  <p className="text-white/50 text-xs">{source.url.replace('https://', '')}</p>
                </a>
              ))}
            </div>
            <div className="mt-6 pt-6 border-t border-white/20 text-center">
              <p className="text-white/70 text-sm">
                Dashboard desenvolvido para todos brasileiros que amam dados e transparência.
              </p>
              <a
                href="https://github.com/jfvanin/brasildados"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 mt-4 text-white/60 hover:text-white transition-colors text-sm"
                aria-label="Ver código no GitHub"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                </svg>
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Dashboard;
