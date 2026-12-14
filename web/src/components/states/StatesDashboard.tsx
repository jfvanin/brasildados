'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import BrazilStatesMap from './BrazilStatesMap';
import StateSeriesChart from './StateSeriesChart';
import {
  STATES_DATA, buildLegend, colorFor, formatStateValue, getAggregate, getIndicatorYears, getRanking,
  getStateSeries, isCovered, isProvisional,
} from '../../services/stateDataService';

interface StatesDashboardProps {
  initialIndicator: string;
  initialYear?: number;
  initialState?: string | null;
}

const INDICATOR_KEYS = Object.keys(STATES_DATA.indicators);

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <section className={`bg-white/10 backdrop-blur-sm md:rounded-2xl p-3 sm:p-6 md:p-8 md:border md:border-white/20 shadow-2xl ${className}`}>{children}</section>
);

const CardTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-xl md:text-2xl font-bold text-white mb-4 flex items-center gap-3">
    <span className="w-2 h-7 bg-gradient-to-b from-brazil-yellow-400 to-brazil-green-500 rounded-full" aria-hidden="true" />
    {children}
  </h2>
);

export default function StatesDashboard({ initialIndicator, initialYear, initialState = null }: StatesDashboardProps) {
  const [indicatorKey, setIndicatorKey] = useState(initialIndicator);
  const indicator = STATES_DATA.indicators[indicatorKey];
  const years = useMemo(() => getIndicatorYears(STATES_DATA, indicatorKey), [indicatorKey]);
  const [year, setYear] = useState(initialYear && years.includes(initialYear) ? initialYear : years.at(-1)!);
  const [selected, setSelected] = useState<string | null>(initialState && STATES_DATA.states[initialState] ? initialState : null);
  const [hovered, setHovered] = useState<string | null>(null);

  // Ao trocar de indicador, mantém o ano se houver dado nele; senão vai para o mais recente
  const changeIndicator = (key: string) => {
    setIndicatorKey(key);
    const available = getIndicatorYears(STATES_DATA, key);
    if (!available.includes(year)) setYear(available.at(-1)!);
  };

  useEffect(() => {
    const params = new URLSearchParams({ indicador: indicatorKey, ano: String(year) });
    if (selected) params.set('uf', selected);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [indicatorKey, year, selected]);

  const ranking = useMemo(() => getRanking(STATES_DATA, indicatorKey, year), [indicatorKey, year]);
  const legend = useMemo(() => buildLegend(ranking.map(r => r.value)), [ranking]);
  const aggregate = getAggregate(STATES_DATA, indicatorKey, year);
  const provisional = isProvisional(indicator, year);
  const byUf = useMemo(() => new Map(ranking.map(r => [r.uf, r])), [ranking]);

  const fills: Record<string, string> = {};
  const labels: Record<string, string> = {};
  const noData = new Set<string>();
  for (const row of ranking) {
    fills[row.uf] = colorFor(row.value, legend);
    if (row.value === null) noData.add(row.uf);
    labels[row.uf] = `${row.name}: ${row.value === null ? 'sem dado' : formatStateValue(row.value, indicator, true)}`;
  }

  const focus = hovered ?? selected;
  const focusRow = focus ? byUf.get(focus) : null;
  const selectedState = selected ? STATES_DATA.states[selected] : null;
  const series = useMemo(() => (selected ? getStateSeries(STATES_DATA, indicatorKey, selected) : []), [selected, indicatorKey]);

  const selectState = (uf: string) => setSelected(current => (current === uf ? null : uf));
  const chartRef = useRef<HTMLDivElement>(null);
  // Vindo do ranking, o gráfico fica fora da tela (sobretudo no celular): rola até ele
  const selectFromTable = (uf: string) => {
    selectState(uf);
    requestAnimationFrame(() => chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  return (
    <div className="min-h-screen bg-brazil-gradient">
      <main className="container mx-auto px-0 sm:px-4 py-8 text-white">
        <header className="mb-6 px-3 sm:px-0 fade-in">
          <nav aria-label="Navegação estrutural" className="mb-4 text-sm text-white/70">
            <Link href="/" className="underline hover:text-white">BrasilDados</Link> <span aria-hidden="true">/</span> Dados por estado
          </nav>
          <h1 className="text-3xl md:text-5xl font-bold">Dados por estado</h1>
          <p className="mt-3 max-w-3xl text-white/80">
            Poucos indicadores, direto das fontes oficiais (IBGE, INPE e Ministério da Saúde), para comparar as 27 unidades da federação.
            Quando a fonte não publica um dado, mostramos “—”: nada é estimado ou preenchido com outra fonte.
          </p>
        </header>

        <Card className="mb-8 fade-in">
          {/* Controles: só indicador e ano */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1 text-sm text-white/80">
              Indicador
              <select
                value={indicatorKey}
                onChange={event => changeIndicator(event.target.value)}
                className="rounded-lg border border-white/20 bg-brazil-navy px-3 py-2 text-base text-white focus:outline-none focus:ring-2 focus:ring-brazil-yellow-400"
              >
                {INDICATOR_KEYS.map(key => <option key={key} value={key}>{STATES_DATA.indicators[key].title}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-white/80 sm:w-72">
              Ano
              <select
                value={year}
                onChange={event => setYear(Number(event.target.value))}
                className="rounded-lg border border-white/20 bg-brazil-navy px-3 py-2 text-base text-white focus:outline-none focus:ring-2 focus:ring-brazil-yellow-400"
              >
                {[...years].reverse().map(y => (
                  <option key={y} value={y}>{y}{isProvisional(indicator, y) ? ' (estimativa preliminar)' : ''}</option>
                ))}
              </select>
            </label>
          </div>

          <CardTitle>
            {indicator.title} — {year}
            {provisional && <span className="text-sm bg-brazil-yellow-400 text-brazil-navy px-3 py-1 rounded-full font-medium">estimativa preliminar</span>}
          </CardTitle>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="bg-black/20 rounded-xl p-2 sm:p-4">
              <BrazilStatesMap
                fills={fills}
                labels={labels}
                noData={noData}
                selected={selected}
                hovered={hovered}
                onSelect={selectState}
                onHover={setHovered}
              />
            </div>

            <div className="flex flex-col gap-5">
              {/* Estado em foco (passar o mouse / tocar) */}
              <div className="rounded-xl bg-white/5 border border-white/10 p-4 min-h-[96px]" aria-live="polite">
                {focusRow ? (
                  <>
                    <p className="text-sm text-white/60">{focusRow.name} · {focusRow.region}</p>
                    <p className="text-2xl font-bold">{formatStateValue(focusRow.value, indicator, true)}</p>
                    <p className="text-sm text-white/60">
                      {focusRow.rank ? `${focusRow.rank}º de ${ranking.filter(r => r.value !== null).length} estados com dado` : isCovered(indicator, focusRow.uf) ? 'Sem dado publicado para este ano' : 'Fora da cobertura desta fonte'}
                    </p>
                  </>
                ) : (
                  <p className="text-white/70 text-sm">Toque ou passe o mouse sobre um estado. Clique para ver a série histórica.</p>
                )}
              </div>

              {/* Legenda */}
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white/90">Legenda ({indicator.unit})</h3>
                <ul className="space-y-1 text-sm text-white/80">
                  {legend.map(bin => (
                    <li key={bin.color} className="flex items-center gap-2">
                      <span className="inline-block h-4 w-6 rounded-sm border border-white/30" style={{ background: bin.color }} aria-hidden="true" />
                      {bin.min === bin.max
                        ? formatStateValue(bin.min, indicator)
                        : `${formatStateValue(bin.min, indicator)} a ${formatStateValue(bin.max, indicator)}`}
                    </li>
                  ))}
                  {noData.size > 0 && (
                    <li className="flex items-center gap-2">
                      <svg width="24" height="16" aria-hidden="true" className="rounded-sm border border-white/30">
                        <rect width="24" height="16" fill="url(#sem-dado)" />
                      </svg>
                      {indicator.coverage === 'all' ? 'sem dado' : 'sem dado / fora da cobertura'}
                    </li>
                  )}
                </ul>
                <p className="mt-2 text-xs text-white/50">Cores por quintis: cada faixa reúne cerca de um quinto dos estados com dado.</p>
              </div>

              {aggregate !== null && (
                <p className="text-sm text-white/80">
                  <span className="text-white/60">{indicator.aggregateLabel}:</span>{' '}
                  <strong>{formatStateValue(aggregate, indicator, true)}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Série histórica do estado selecionado */}
          {selectedState && (
            <div ref={chartRef} className="mt-6 rounded-xl bg-black/20 p-3 sm:p-4 scroll-mt-6">
              <div className="mb-2 flex items-start justify-between gap-3">
                <h3 className="text-lg font-semibold">
                  Série histórica — {selectedState.name}
                </h3>
                <button type="button" onClick={() => setSelected(null)} className="text-sm text-white/70 underline hover:text-white">
                  Fechar
                </button>
              </div>
              {isCovered(indicator, selected!) ? (
                <StateSeriesChart series={series} indicator={indicator} selectedYear={year} />
              ) : (
                <p className="text-sm text-white/70">Este estado não faz parte da cobertura da fonte ({indicator.source.publisher}).</p>
              )}
              <p className="mt-2 text-xs text-white/50">Lacunas na linha são anos sem dado publicado pela fonte — nada é interpolado.</p>
            </div>
          )}
        </Card>

        <Card className="mb-8 fade-in">
          <CardTitle>Ranking — {indicator.title} ({year})</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{indicator.title} por estado em {year}, do maior para o menor</caption>
              <thead className="text-white/60">
                <tr className="border-b border-white/20">
                  <th scope="col" className="py-2 pr-3 w-12">#</th>
                  <th scope="col" className="py-2 pr-3">Estado</th>
                  <th scope="col" className="py-2 pr-3 hidden sm:table-cell">Região</th>
                  <th scope="col" className="py-2 text-right">{indicator.title} ({indicator.unit})</th>
                </tr>
              </thead>
              <tbody>
                {aggregate !== null && (
                  <tr className="border-b border-white/20 bg-white/5 font-semibold">
                    <td className="py-2 pr-3" />
                    <th scope="row" className="py-2 pr-3">{indicator.aggregateLabel}</th>
                    <td className="py-2 pr-3 hidden sm:table-cell" />
                    <td className="py-2 text-right tabular-nums">{formatStateValue(aggregate, indicator)}</td>
                  </tr>
                )}
                {ranking.map(row => (
                  <tr key={row.uf} className={`border-b border-white/10 ${row.uf === selected ? 'bg-brazil-yellow-400/15' : ''}`}>
                    <td className="py-2 pr-3 text-white/60 tabular-nums">{row.rank ?? ''}</td>
                    <th scope="row" className="py-2 pr-3 font-normal">
                      <button
                        type="button"
                        onClick={() => selectFromTable(row.uf)}
                        className="text-left underline decoration-white/30 underline-offset-2 hover:decoration-white"
                        aria-pressed={row.uf === selected}
                      >
                        {row.name} <span className="text-white/50">({row.uf})</span>
                      </button>
                    </th>
                    <td className="py-2 pr-3 text-white/60 hidden sm:table-cell">{row.region}</td>
                    <td className="py-2 text-right tabular-nums">{formatStateValue(row.value, indicator)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 text-sm">
            <div>
              <h3 className="mb-1 font-semibold text-white">Fonte</h3>
              <a
                href={indicator.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/30 underline-offset-2 hover:decoration-white"
              >
                Verificar na fonte: {indicator.source.publisher} · {indicator.source.series} <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div>
              <h3 className="mb-1 font-semibold text-white">Como interpretar</h3>
              <p className="text-white/70">{indicator.description}</p>
              <p className="mt-2 text-white/70">{indicator.interpretation}</p>
            </div>
          </div>
        </Card>

        <footer className="px-3 sm:px-0 text-center text-sm text-white/60">
          Mapa: malha oficial de UFs do IBGE (API de malhas). <Link href="/" className="underline hover:text-white">Voltar ao painel nacional</Link>
        </footer>
      </main>
    </div>
  );
}
