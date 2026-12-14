import { milestoneNumber } from '../data/milestones';
import { Milestone } from '../types';

interface MilestoneListProps {
  milestones: Milestone[];
  className?: string;
}

// Compact legend for the numbered markers on a chart; each item links to the official legal text
export default function MilestoneList({ milestones, className = '' }: MilestoneListProps) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-white/70 ${className}`} aria-label="Marcos institucionais no período">
      {milestones.map(milestone => (
        <li key={milestone.date}>
          <a
            href={milestone.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-1.5 hover:text-white"
            title={`${milestone.description} — ${milestone.legalAct}`}
          >
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brazil-yellow-400 px-1 text-[10px] font-bold text-brazil-navy">
              {milestoneNumber(milestone)}
            </span>
            <span>
              {milestone.year} · {milestone.label}
              <span className="text-white/40 group-hover:text-white/70"> ({milestone.legalAct.split(' (')[0].split(',')[0]})</span>
              <span aria-hidden="true"> ↗</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
