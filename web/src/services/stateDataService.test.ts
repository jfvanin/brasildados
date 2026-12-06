import { describe, expect, it } from 'vitest';
import {
  buildLegend, colorFor, formatStateValue, getAggregate, getIndicatorYears, getRanking, getStateSeries,
  NO_DATA_COLOR, SEQUENTIAL_COLORS, STATES_DATA, type StatesData,
} from './stateDataService';
import mapData from '../data/brazilStatesMap.json';

const fixture: StatesData = {
  meta: { title: '', description: '', lastChange: null },
  indicators: {},
  brazil: { name: 'Brasil', years: { 2020: { x: 10 } } },
  states: {
    SP: { name: 'São Paulo', code: 35, region: 'Sudeste', years: { 2020: { x: 5 }, 2022: { x: 7 } } },
    AC: { name: 'Acre', code: 12, region: 'Norte', years: { 2020: { x: 9 } } },
    RJ: { name: 'Rio de Janeiro', code: 33, region: 'Sudeste', years: { 2020: { x: 9 } } },
    DF: { name: 'Distrito Federal', code: 53, region: 'Centro-Oeste', years: {} },
  },
};

describe('seletor de dados por estado', () => {
  it('lista só os anos que têm dado', () => {
    expect(getIndicatorYears(fixture, 'x')).toEqual([2020, 2022]);
    expect(getIndicatorYears(fixture, 'nada')).toEqual([]);
  });

  it('ordena o ranking do maior para o menor, com empates e estados sem dado no fim', () => {
    const ranking = getRanking(fixture, 'x', 2020);
    expect(ranking.map(r => [r.uf, r.value, r.rank])).toEqual([['AC', 9, 1], ['RJ', 9, 1], ['SP', 5, 3], ['DF', null, null]]);
  });

  it('devolve o agregado publicado pela fonte, sem calcular', () => {
    expect(getAggregate(fixture, 'x', 2020)).toBe(10);
    expect(getAggregate(fixture, 'x', 2022)).toBeNull();
  });

  it('série do estado mantém anos sem dado como null (sem interpolação)', () => {
    expect(getStateSeries(fixture, 'x', 'AC')).toEqual([{ year: 2020, value: 9 }, { year: 2021, value: null }, { year: 2022, value: null }]);
    // 2021 não tem dado em nenhum estado: continua no eixo, como lacuna
    expect(getStateSeries(fixture, 'x', 'SP')).toEqual([{ year: 2020, value: 5 }, { year: 2021, value: null }, { year: 2022, value: 7 }]);
    expect(getStateSeries(fixture, 'x', 'ZZ')).toEqual([]);
  });

  it('legenda por quantis cobre todos os valores e usa cinza para "sem dado"', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null];
    const legend = buildLegend(values);
    expect(legend).toHaveLength(5);
    expect(legend[0].min).toBe(1);
    expect(legend.at(-1)!.max).toBe(10);
    expect(legend.map(b => b.color)).toEqual(SEQUENTIAL_COLORS);
    for (const v of [1, 5, 10]) expect(SEQUENTIAL_COLORS).toContain(colorFor(v, legend));
    expect(colorFor(null, legend)).toBe(NO_DATA_COLOR);
    // Valores repetidos não se dividem entre classes
    const ties = buildLegend([3, 3, 3, 3, 8]);
    expect(ties.map(b => [b.min, b.max])).toEqual([[3, 3], [8, 8]]);
    expect(buildLegend([null])).toEqual([]);
  });

  it('formata no padrão brasileiro e mostra "—" quando falta dado', () => {
    expect(formatStateValue(45973194, { decimals: 0, unit: 'pessoas' }, true)).toBe('45.973.194 pessoas');
    expect(formatStateValue(6.2, { decimals: 1, unit: '%' }, true)).toBe('6,2%');
    expect(formatStateValue(null, { decimals: 1, unit: '%' })).toBe('—');
  });
});

describe('dados_estados.json gerado', () => {
  it('tem as 27 UFs, cada indicador com fonte verificável e geometria para todos os estados', () => {
    expect(Object.keys(STATES_DATA.states)).toHaveLength(27);
    for (const [key, indicator] of Object.entries(STATES_DATA.indicators)) {
      expect(indicator.source.url, key).toMatch(/^https:\/\/(sidra\.ibge\.gov\.br|terrabrasilis\.dpi\.inpe\.br|data\.inpe\.br)\//);
      expect(getIndicatorYears(STATES_DATA, key).length, key).toBeGreaterThan(0);
    }
    expect(Object.keys(mapData.states).sort()).toEqual(Object.keys(STATES_DATA.states).sort());
  });

  it('desmatamento só existe para estados da Amazônia Legal', () => {
    const covered = new Set(STATES_DATA.indicators.deforestation.coverageStates);
    for (const [uf, state] of Object.entries(STATES_DATA.states)) {
      const has = Object.values(state.years).some(v => typeof v.deforestation === 'number');
      expect(has, uf).toBe(covered.has(uf));
    }
  });
});
