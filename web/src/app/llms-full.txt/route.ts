import { INDICATOR_CATALOG } from '../../data/chartConfig';
import { dataService } from '../../services/dataService';
import { SITE_URL } from '../../lib/seo';
import { STATES_DATA, getIndicatorYears } from '../../services/stateDataService';

export const dynamic = 'force-static';

export function GET() {
  const years = dataService.getAvailableYears();
  const indicators = INDICATOR_CATALOG.map(indicator => {
    const available = dataService.getIndicatorSeries(indicator.key).filter(row => row.value !== null);
    return `### ${indicator.title}\n- Chave: \`${indicator.key}\`\n- Categoria: ${indicator.category}\n- Cobertura disponível: ${available[0]?.year ?? 'sem dados'}–${available.at(-1)?.year ?? 'sem dados'}\n- Fonte: ${indicator.source || 'não informada'}\n- Página: ${SITE_URL}/indicadores/${indicator.slug}\n- CSV: ${SITE_URL}/indicadores/${indicator.slug}/dados.csv`;
  }).join('\n\n');

  const stateIndicators = Object.entries(STATES_DATA.indicators).map(([key, info]) => {
    const covered = getIndicatorYears(STATES_DATA, key);
    return `### ${info.title} (por estado)\n- Chave: \`${key}\`\n- Unidade: ${info.unit}\n- Cobertura: ${covered[0]}–${covered.at(-1)}${info.coverage === 'legal_amazon' ? ' — apenas os 9 estados da Amazônia Legal' : ' — 27 UFs'}\n- Fonte: ${info.source.publisher} — ${info.source.series} (${info.source.url})\n- Página: ${SITE_URL}/estados?indicador=${key}`;
  }).join('\n\n');

  const body = `# BrasilDados — catálogo completo

> Referência legível por máquinas para o acervo de indicadores históricos do BrasilDados.

## Sobre o conjunto de dados
- País: Brasil
- Idioma: português do Brasil (pt-BR)
- Cobertura geral: ${years[0]}–${years.at(-1)}
- Granularidade temporal: anual
- Valores ausentes: representados como campos vazios; nunca equivalem a zero
- Média global: coluna opcional, disponível somente para alguns indicadores
- Média América Latina: coluna opcional (América Latina e Caribe, mesma fonte da média global), disponível somente para alguns indicadores
- Governo: presidente e partido associados a cada ano

## Estrutura dos downloads CSV
Cada CSV usa UTF-8 e contém as colunas \`ano\`, \`valor_brasil\`, \`media_global\`, \`media_america_latina\` e \`fonte\`. Números usam ponto como separador decimal para interoperabilidade.

## Indicadores
${indicators}

## Dados por estado
Mapa e ranking das 27 unidades da federação em ${SITE_URL}/estados (parâmetros \`indicador\`, \`ano\` e \`uf\`). Anos sem dado publicado pela fonte aparecem como “—”.

${stateIndicators}

## Regras de citação
Use o título do indicador, o ano, o valor e a fonte original informada. Cite também a página canônica do BrasilDados como local de consulta. Não invente unidades, valores, metodologias ou dados ausentes.
`;

  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
