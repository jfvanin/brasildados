import type { Metadata } from 'next';
import StatesDashboard from '../../components/states/StatesDashboard';
import { STATES_DATA, getIndicatorYears } from '../../services/stateDataService';
import { jsonLdGraph, organizationSchema, SITE_URL } from '../../lib/seo';

export const dynamic = 'force-dynamic';

const DESCRIPTION = 'Compare os 27 estados brasileiros em mapa e ranking: população, taxa de desocupação, taxa de homicídios, desmatamento (PRODES) e focos de queimadas, com link para a série oficial do IBGE, do INPE e do Ministério da Saúde.';

export const metadata: Metadata = {
  title: 'Dados por estado',
  description: DESCRIPTION,
  alternates: { canonical: '/estados' },
  openGraph: { title: 'Dados por estado | BrasilDados', description: DESCRIPTION, url: '/estados' },
  twitter: { title: 'Dados por estado | BrasilDados', description: DESCRIPTION, card: 'summary_large_image', images: ['/img/brasil_dados.jpg'] },
  keywords: ['dados por estado', 'estados brasileiros', 'ranking dos estados', 'população por estado', 'desemprego por estado', 'homicídios por estado', 'taxa de homicídios por estado', 'desmatamento por estado', 'queimadas por estado'],
};

interface StatesPageProps {
  searchParams: Promise<{ indicador?: string | string[]; ano?: string | string[]; uf?: string | string[] }>;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function StatesPage({ searchParams }: StatesPageProps) {
  const query = await searchParams;
  const keys = Object.keys(STATES_DATA.indicators);
  const requested = first(query.indicador);
  const indicator = requested && keys.includes(requested) ? requested : 'unemployment';
  const year = Number.parseInt(first(query.ano) || '', 10);
  const uf = first(query.uf)?.toUpperCase() ?? null;

  const datasets = keys.map(key => {
    const info = STATES_DATA.indicators[key];
    const years = getIndicatorYears(STATES_DATA, key);
    return {
      '@type': 'Dataset',
      '@id': `${SITE_URL}/estados#${key}`,
      name: `${info.title} por estado`,
      description: `${info.description} Valores de ${years[0]} a ${years.at(-1)}.`,
      url: `${SITE_URL}/estados?indicador=${key}`,
      inLanguage: 'pt-BR',
      temporalCoverage: `${years[0]}/${years.at(-1)}`,
      spatialCoverage: { '@type': 'Country', name: 'Brasil', identifier: 'BR' },
      isBasedOn: info.source.url,
      isAccessibleForFree: true,
      creator: { '@id': `${SITE_URL}/#organization` },
    };
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph(organizationSchema, ...datasets)) }} />
      <StatesDashboard initialIndicator={indicator} initialYear={Number.isFinite(year) ? year : undefined} initialState={uf} />
    </>
  );
}
