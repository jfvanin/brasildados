import { dataService } from '../services/dataService';

interface SourceLinkProps {
  indicatorKey: string;
  className?: string;
}

// Link to the exact official series, so anyone can check the number at the source
export default function SourceLink({ indicatorKey, className = '' }: SourceLinkProps) {
  const source = dataService.getIndicatorSourceDetail(indicatorKey);
  if (!source) {
    return <span className={className}>{dataService.getIndicatorSource(indicatorKey) || 'Não informada'}</span>;
  }
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`underline decoration-white/30 underline-offset-2 hover:text-white hover:decoration-white ${className}`}
      title="Abrir a série na fonte oficial"
    >
      {source.publisher} · {source.series} <span aria-hidden="true">↗</span>
    </a>
  );
}
