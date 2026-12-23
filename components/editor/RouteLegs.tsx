'use client';

import { useEffect, useRef, useState } from 'react';
import { LEG_SPORTS, type LegSport, type MultiKind } from '@/lib/poster/types';
import { SPORT_LABELS, type LoadedLeg } from '@/lib/route/multi';
import { fmtKm, fmtTime } from '@/lib/story/format';
import { MAX_LEG_NAME } from '@/lib/poster/limits';
import { PosterInput } from './controls';

/**
 * The list of parts or stages: name, sport, privacy zone per side, order and remove.
 * Order: drag and drop (mouse), the arrow keys on the handle, or the up/down buttons (touch and keyboard).
 */
export function RouteLegs({
  legs,
  kind,
  trimM,
  transitions,
  onChange,
  onMove,
  onRemove,
}: {
  legs: LoadedLeg[];
  kind: MultiKind;
  trimM: number;
  transitions: (number | null)[];
  onChange: (id: string, patch: Partial<LoadedLeg>) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const handles = useRef(new Map<string, HTMLButtonElement>());

  // After a move with the keyboard, keep the focus on the handle of the leg that moved.
  useEffect(() => {
    if (focusId) handles.current.get(focusId)?.focus();
  }, [focusId, legs]);

  const move = (i: number, to: number) => {
    if (to < 0 || to >= legs.length) return;
    onMove(i, to);
    setFocusId(legs[i]!.id);
    setAnnounce(`${legs[i]!.name} staat nu op plaats ${to + 1} van ${legs.length}.`);
  };

  const word = kind === 'onderdelen' ? 'onderdeel' : 'etappe';
  return (
    <div className="mt-4">
      <ol className="m-0 grid list-none gap-2.5 p-0" data-testid="onderdelen" aria-label={kind === 'onderdelen' ? 'Onderdelen' : 'Etappes'}>
        {legs.map((leg, i) => (
          <li
            key={leg.id}
            data-testid="onderdeel"
            data-naam={leg.name}
            draggable
            onDragStart={(e) => {
              setDragFrom(i);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom !== null) move(dragFrom, i);
              setDragFrom(null);
            }}
            className={`rounded-xl border border-rule bg-papier p-3 ${dragFrom === i ? 'opacity-50' : ''}`}
          >
            <div className="flex items-start gap-2">
              <button
                type="button"
                className="grid min-h-11 min-w-11 cursor-grab place-items-center rounded-lg border border-rule text-lg"
                aria-label={`Verplaats ${leg.name} (pijltjestoetsen)`}
                title="Sleep of gebruik de pijltjestoetsen"
                data-testid="verplaats"
                ref={(el) => {
                  if (el) handles.current.set(leg.id, el);
                  else handles.current.delete(leg.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    move(i, i - 1);
                  } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    move(i, i + 1);
                  }
                }}
              >
                <span aria-hidden="true">⠿</span>
              </button>
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <div className="fld mb-0">
                  <label htmlFor={`leg-name-${leg.id}`}>
                    {i + 1}. Naam {word}
                  </label>
                  <PosterInput id={`leg-name-${leg.id}`} max={MAX_LEG_NAME} value={leg.name} onChange={(name) => onChange(leg.id, { name, autoName: false })} />
                </div>
                <div className="fld mb-0">
                  <label htmlFor={`leg-sport-${leg.id}`}>Sport</label>
                  <select id={`leg-sport-${leg.id}`} value={leg.sport} onChange={(e) => onChange(leg.id, { sport: e.target.value as LegSport })}>
                    {LEG_SPORTS.map((s) => (
                      <option key={s} value={s}>
                        {SPORT_LABELS[s]}
                      </option>
                    ))}
                  </select>
                  {leg.sport === 'anders' && <small>Niet herkend in je bestand? Kies de sport zelf.</small>}
                </div>
              </div>
            </div>
            <p className="muted mb-1 mt-2 text-[13px]">
              {leg.fileName} · {fmtKm(leg.facts.distanceM)} km{leg.facts.durationS !== null ? ` · ${fmtTime(leg.facts.durationS)}` : ' · geen tijden'}
              {!leg.hasElevation && ' · geen hoogte'}
            </p>
            <div className="flex flex-wrap items-center gap-x-4">
              <label className="tog text-sm">
                <input type="checkbox" checked={leg.trimStart} disabled={trimM === 0} onChange={(e) => onChange(leg.id, { trimStart: e.target.checked, autoTrim: false })} />
                Begin inkorten
              </label>
              <label className="tog text-sm">
                <input type="checkbox" checked={leg.trimEnd} disabled={trimM === 0} onChange={(e) => onChange(leg.id, { trimEnd: e.target.checked, autoTrim: false })} />
                Einde inkorten
              </label>
              <span className="ml-auto flex gap-1.5">
                <button type="button" className="chip min-w-11 justify-center px-3 text-sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`${leg.name} omhoog`}>
                  ↑
                </button>
                <button type="button" className="chip min-w-11 justify-center px-3 text-sm" onClick={() => move(i, i + 1)} disabled={i === legs.length - 1} aria-label={`${leg.name} omlaag`}>
                  ↓
                </button>
                <button type="button" className="chip px-3 text-sm" onClick={() => onRemove(leg.id)} aria-label={`${leg.name} verwijderen`}>
                  Verwijder
                </button>
              </span>
            </div>
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      {kind === 'onderdelen' && legs.length >= 2 && (
        <p className="muted mt-2 text-sm" data-testid="wissels">
          {transitions.some((t) => t !== null)
            ? `Wissels: ${transitions.map((t, i) => (t === null ? null : `T${i + 1} ${fmtTime(t)}`)).filter(Boolean).join(' · ')}`
            : 'Wissels: niet te bepalen uit de tijden in je bestanden.'}
        </p>
      )}
    </div>
  );
}
