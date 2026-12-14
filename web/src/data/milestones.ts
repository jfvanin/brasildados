import { Milestone } from '../types';

// Institutional milestones shown as optional markers on the charts.
// Rule: only include acts with an official legal text (planalto.gov.br), described
// neutrally — what the act does, not whether it was good or bad.
const PLANALTO = 'https://www.planalto.gov.br/ccivil_03';

export const MILESTONES: Milestone[] = [
  {
    year: 1994, date: '1994-07-01', label: 'Plano Real',
    description: 'Entrada em circulação do Real como moeda nacional, dentro do programa de estabilização econômica.',
    legalAct: 'Lei nº 9.069/1995 (conversão da Medida Provisória nº 542/1994)',
    url: `${PLANALTO}/leis/l9069.htm`,
  },
  {
    year: 1999, date: '1999-06-21', label: 'Metas de inflação',
    description: 'Adoção do regime de metas para a inflação como diretriz da política monetária.',
    legalAct: 'Decreto nº 3.088/1999',
    url: `${PLANALTO}/decreto/d3088.htm`,
  },
  {
    year: 2000, date: '2000-05-04', label: 'Responsabilidade Fiscal',
    description: 'Normas de finanças públicas voltadas para a responsabilidade na gestão fiscal da União, estados e municípios.',
    legalAct: 'Lei Complementar nº 101/2000',
    url: `${PLANALTO}/leis/lcp/lcp101.htm`,
  },
  {
    year: 2003, date: '2003-10-20', label: 'Bolsa Família',
    description: 'Criação do programa de transferência de renda com condicionalidades.',
    legalAct: 'Medida Provisória nº 132/2003, convertida na Lei nº 10.836/2004',
    url: `${PLANALTO}/_ato2004-2006/2004/lei/l10.836.htm`,
  },
  {
    year: 2012, date: '2012-05-25', label: 'Código Florestal',
    description: 'Novas regras de proteção da vegetação nativa, substituindo o Código Florestal de 1965.',
    legalAct: 'Lei nº 12.651/2012',
    url: `${PLANALTO}/_ato2011-2014/2012/lei/l12651.htm`,
  },
  {
    year: 2016, date: '2016-12-15', label: 'Teto de gastos',
    description: 'Novo Regime Fiscal: limite para o crescimento das despesas primárias da União.',
    legalAct: 'Emenda Constitucional nº 95/2016',
    url: `${PLANALTO}/constituicao/emendas/emc/emc95.htm`,
  },
  {
    year: 2017, date: '2017-07-13', label: 'Reforma trabalhista',
    description: 'Alterações na Consolidação das Leis do Trabalho (CLT).',
    legalAct: 'Lei nº 13.467/2017',
    url: `${PLANALTO}/_ato2015-2018/2017/lei/l13467.htm`,
  },
  {
    year: 2019, date: '2019-11-12', label: 'Reforma da Previdência',
    description: 'Alterações nas regras do sistema de previdência social.',
    legalAct: 'Emenda Constitucional nº 103/2019',
    url: `${PLANALTO}/constituicao/emendas/emc/emc103.htm`,
  },
  {
    year: 2020, date: '2020-02-06', label: 'Covid-19',
    description: 'Medidas para enfrentamento da emergência de saúde pública decorrente do coronavírus.',
    legalAct: 'Lei nº 13.979/2020',
    url: `${PLANALTO}/_ato2019-2022/2020/lei/l13979.htm`,
  },
  {
    year: 2021, date: '2021-02-24', label: 'Autonomia do BC',
    description: 'Autonomia do Banco Central e mandatos fixos para sua diretoria.',
    legalAct: 'Lei Complementar nº 179/2021',
    url: `${PLANALTO}/leis/lcp/lcp179.htm`,
  },
  {
    year: 2023, date: '2023-08-30', label: 'Arcabouço fiscal',
    description: 'Regime fiscal sustentável, que substitui o teto de gastos.',
    legalAct: 'Lei Complementar nº 200/2023',
    url: `${PLANALTO}/leis/lcp/lcp200.htm`,
  },
  {
    year: 2023, date: '2023-12-20', label: 'Reforma tributária',
    description: 'Reforma do sistema tributário sobre o consumo.',
    legalAct: 'Emenda Constitucional nº 132/2023',
    url: `${PLANALTO}/constituicao/emendas/emc/emc132.htm`,
  },
];

// Stable 1-based number for each milestone, shared by the chart badges and the list
export const milestoneNumber = (milestone: Milestone) => MILESTONES.indexOf(milestone) + 1;

export const milestonesInRange = (startYear: number, endYear: number) =>
  MILESTONES.filter(milestone => milestone.year >= startYear && milestone.year <= endYear);
