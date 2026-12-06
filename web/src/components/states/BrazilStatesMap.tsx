'use client';

import React from 'react';
import mapData from '../../data/brazilStatesMap.json';
import { NO_DATA_COLOR } from '../../services/stateDataService';

const PATHS = mapData.states as Record<string, string>;

interface BrazilStatesMapProps {
  /** Cor de preenchimento por UF */
  fills: Record<string, string>;
  /** Rótulo acessível por UF, ex.: "São Paulo: 6,2%" */
  labels: Record<string, string>;
  /** UFs sem dado recebem hachura além do cinza (para não depender só da cor) */
  noData: Set<string>;
  selected: string | null;
  hovered: string | null;
  onSelect: (uf: string) => void;
  onHover: (uf: string | null) => void;
}

// Mapa coroplético das 27 UFs — SVG a partir da malha oficial do IBGE (gerada por build_states_map.mjs).
export default function BrazilStatesMap({ fills, labels, noData, selected, hovered, onSelect, onHover }: BrazilStatesMapProps) {
  const ufs = Object.keys(PATHS);

  return (
    <svg viewBox={mapData.viewBox} className="h-auto w-full max-h-[70vh]" role="group" aria-label="Mapa do Brasil por estado">
      <defs>
        <pattern id="sem-dado" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={NO_DATA_COLOR} />
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
        </pattern>
      </defs>
      {ufs.map(uf => {
        const isSelected = uf === selected;
        return (
          <path
            key={uf}
            d={PATHS[uf]}
            fill={noData.has(uf) ? 'url(#sem-dado)' : fills[uf] ?? NO_DATA_COLOR}
            stroke="#0f2a4a"
            strokeWidth={1}
            strokeLinejoin="round"
            className="cursor-pointer outline-none"
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={labels[uf]}
            onClick={() => onSelect(uf)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(uf);
              }
            }}
            onMouseEnter={() => onHover(uf)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(uf)}
            onBlur={() => onHover(null)}
          >
            <title>{labels[uf]}</title>
          </path>
        );
      })}
      {/* Contornos de destaque numa camada à parte, sem eventos: reordenar os estados no DOM
          durante o hover faria o navegador perder o clique. */}
      <g pointerEvents="none" fill="none" strokeLinejoin="round">
        {hovered && hovered !== selected && <path d={PATHS[hovered]} stroke="#ffffff" strokeWidth={2.5} />}
        {selected && <path d={PATHS[selected]} stroke="#002147" strokeWidth={6} />}
        {selected && <path d={PATHS[selected]} stroke="#FFEB3B" strokeWidth={2.5} />}
      </g>
    </svg>
  );
}
