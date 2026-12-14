// Tipos para os testes em web/ (vitest + tsc) importarem state_sources.mjs.
export type Series = Record<string, Record<string, number>>;
export interface Uf { code: number; uf: string; name: string; region: string }
export interface Change { key: string; territory: string; year: string; oldValue: number | null; newValue: number; ratio?: number }
export interface Report { added: Change[]; revised: Change[]; failures: { key: string; error: string }[]; coverage?: { key: string; years: string; states: number }[] }

export const UFS: Uf[];
export const UF_BY_CODE: Map<number, Uf>;
export const AGGREGATE: 'BR';
export function parseSidraValue(raw: unknown): number | null;
export function parseSidraValues(rows: unknown, options?: { variable?: number | string }): Series;
export function sidraUrl(options: { table: number; variable: number; level: string }): string;
export function aggregateQueimadas(doc: unknown, options?: { fromYear?: number }): Series;
export function parseProdes(rates: unknown, loinames: unknown, lastUpdate: unknown): { series: Series; provisionalYears: number[] };
export function sameValue(a: number, b: number): boolean;
export function mergeStateSeries(json: any, key: string, series: Series, report: Report): void;
export function emptyStatesJson(): any;
export function sortStatesJson<T>(json: T): T;
export function buildStatesReport(report: Report, options?: { bigRevision?: number }): string;
