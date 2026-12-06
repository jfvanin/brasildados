import { describe, expect, it } from 'vitest';
import {
  AGGREGATE, aggregateQueimadas, buildStatesReport, emptyStatesJson, mergeStateSeries,
  parseProdes, parseSidraValue, parseSidraValues, sidraUrl, type Report,
} from '../../../scripts-to-fill-data/lib/state_sources.mjs';

const UF_HEADER = {
  NC: 'Nível Territorial (Código)', NN: 'Nível Territorial', MC: 'Unidade de Medida (Código)', MN: 'Unidade de Medida', V: 'Valor',
  D1C: 'Unidade da Federação (Código)', D1N: 'Unidade da Federação', D2C: 'Variável (Código)', D2N: 'Variável', D3C: 'Ano (Código)', D3N: 'Ano',
};
const row = (uf: string, year: string, v: string, variable = '4099') => ({ NC: '3', V: v, D1C: uf, D2C: variable, D3C: year });

describe('parser do SIDRA', () => {
  it('monta a URL da série exata (tabela, variável, nível territorial)', () => {
    expect(sidraUrl({ table: 4562, variable: 4099, level: 'n3' })).toBe('https://apisidra.ibge.gov.br/values/t/4562/n3/all/v/4099/p/all');
  });

  it('converte valores e trata símbolos especiais do IBGE como dado ausente (nunca zero)', () => {
    expect(parseSidraValue('7.5')).toBe(7.5);
    expect(parseSidraValue('45973194')).toBe(45973194);
    for (const symbol of ['-', '..', '...', 'X', '', null, undefined]) expect(parseSidraValue(symbol)).toBeNull();
  });

  it('agrupa por código de UF e ano, pulando valores ausentes', () => {
    const series = parseSidraValues([UF_HEADER, row('35', '2023', '7.5'), row('35', '2024', '6.2'), row('12', '2024', '...')], { variable: 4099 });
    expect(series).toEqual({ 35: { 2023: 7.5, 2024: 6.2 } });
  });

  it('usa a chave BR para o nível Brasil (n1)', () => {
    const header = { ...UF_HEADER, D1C: 'Brasil (Código)', D1N: 'Brasil' };
    expect(parseSidraValues([header, { V: '6.6', D1C: '1', D2C: '4099', D3C: '2024' }])).toEqual({ [AGGREGATE]: { 2024: 6.6 } });
  });

  it('localiza as colunas pelo cabeçalho, não pela posição', () => {
    const header = { NC: 'x', V: 'Valor', D1C: 'Ano (Código)', D2C: 'Variável (Código)', D3C: 'Unidade da Federação (Código)' };
    expect(parseSidraValues([header, { V: '10', D1C: '2020', D2C: '9324', D3C: '53' }])).toEqual({ 53: { 2020: 10 } });
  });

  it('recusa período não anual, variável errada, UF desconhecida e resposta vazia', () => {
    const quarterly = { ...UF_HEADER, D3C: 'Trimestre (Código)' };
    expect(() => parseSidraValues([quarterly, row('35', '202301', '8.5')])).toThrow(/anual/);
    expect(() => parseSidraValues([UF_HEADER, row('35', '2023', '7.5', '4103')], { variable: 4099 })).toThrow(/Variável inesperada/);
    expect(() => parseSidraValues([UF_HEADER, row('99', '2023', '7.5')])).toThrow(/UF desconhecido/);
    expect(() => parseSidraValues([])).toThrow();
  });
});

describe('INPE', () => {
  const months = (v: number | null) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), v]));
  const rec = (ano: number, id: number, total: number, meses = months(1)) => ({ ano, estado: { id_estado: id }, total_focos: total, meses });

  it('Queimadas: soma biomas por estado, só anos completos e a partir de 2003', () => {
    const doc = {
      meta: { versao_schema: 2, ano_corrente: 2026 },
      historico_mensal: [
        rec(2002, 35, 5), rec(2024, 35, 100), rec(2024, 35, 20), rec(2024, 12, 7),
        rec(2026, 35, 9), // ano corrente: fora
      ],
    };
    expect(aggregateQueimadas(doc)).toEqual({ 35: { 2024: 120 }, 12: { 2024: 7 }, BR: { 2024: 127 } });
    expect(() => aggregateQueimadas({ meta: { versao_schema: 3 }, historico_mensal: [] })).toThrow(/Formato/);
  });

  it('PRODES: mapeia loinames para UF e marca o ano estimado como provisório', () => {
    const period = (y: number, area: number) => ({ startDate: { year: y - 1, month: 8, day: 1 }, endDate: { year: y, month: 7, day: 31 }, features: [{ loi: 1, loiname: 18278, areas: [{ type: 1, area }] }] });
    const loinames = { lois: [{ gid: 1, name: 'uf', loinames: [{ gid: 18278, loiname: 'Acre' }] }] };
    const parsed = parseProdes({ periods: [period(2025, 200), period(2026, 150)] }, loinames, { last_date: '2026-10-16' });
    expect(parsed.series).toEqual({ 12: { 2025: 200, 2026: 150 }, BR: { 2025: 200, 2026: 150 } });
    expect(parsed.provisionalYears).toEqual([2026]);
    expect(parseProdes({ periods: [period(2026, 1)] }, loinames, { last_date: '2027-06-01' }).provisionalYears).toEqual([]);
  });
});

describe('merge e relatório', () => {
  it('nunca apaga valores e registra novos e revisões', () => {
    const json = emptyStatesJson();
    json.states.SP.years['2023'] = { unemployment: 7.0 };
    json.states.SP.years['2022'] = { unemployment: 9.0 };
    const report: Report = { added: [], revised: [], failures: [] };
    mergeStateSeries(json, 'unemployment', { 35: { 2023: 7.5, 2024: 6.2 }, BR: { 2024: 6.6 } }, report);
    expect(json.states.SP.years).toEqual({ 2022: { unemployment: 9.0 }, 2023: { unemployment: 7.5 }, 2024: { unemployment: 6.2 } });
    expect(json.brazil.years['2024']).toEqual({ unemployment: 6.6 });
    expect(report.added.map(c => `${c.territory}:${c.year}`)).toEqual(['SP:2024', 'BR:2024']);
    expect(report.revised).toHaveLength(1);
    expect(report.revised[0].ratio).toBeCloseTo(0.5 / 7);
    const md = buildStatesReport(report);
    expect(md).toContain('Revisões grandes');
    expect(md).toContain('| `unemployment` | SP | 2023 |');
  });
});
