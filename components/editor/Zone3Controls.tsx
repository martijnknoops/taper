'use client';

import { ZONE3_GAIN, ZONE3_LINES, type Zone3Options } from '@/lib/poster/types';
import { Chips, Range, Toggle } from './controls';

/** Options of the Zone 3 collection: style, number of lines, gain (visual only), background, silhouette. */
export function Zone3Controls({ value, onChange, flat }: { value: Zone3Options; onChange: (v: Zone3Options) => void; flat: boolean }) {
  const set = <K extends keyof Zone3Options>(k: K, v: Zone3Options[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4" data-testid="zone3-opties">
      <Chips
        label="Stijl Zone 3"
        value={value.style}
        onChange={(v) => set('style', v)}
        items={[
          { v: 'lijnen', label: 'Gestapelde lijnen' },
          { v: 'ringen', label: 'Ringen' },
        ]}
      />
      <p className="muted -mt-1 mb-0 text-sm">
        {value.style === 'lijnen'
          ? 'Je route in gelijke stukken, elk stuk één lijn met zijn hoogteverloop. Van boven naar onder lees je je wedstrijd van start tot finish.'
          : 'Dezelfde stukken als ringen rond een middelpunt: de start binnenin, de finish aan de buitenkant.'}
      </p>
      <Range id="z3-lines" label={value.style === 'lijnen' ? 'Aantal lijnen' : 'Aantal ringen'} min={ZONE3_LINES.min} max={ZONE3_LINES.max} value={value.lines} onChange={(v) => set('lines', v)} display={String(value.lines)} />
      <div>
        <Range
          id="z3-gain"
          label="Versterking"
          min={ZONE3_GAIN.min}
          max={ZONE3_GAIN.max}
          step={0.5}
          value={value.gain}
          onChange={(v) => set('gain', v)}
          display={value.gain === 1 ? 'Automatisch' : `× ${String(value.gain).replace('.', ',')}`}
        />
        <small className="muted -mt-2 block text-[13px]">Maakt de lijnen hoger op de poster. Je hoogtemeters blijven de echte.</small>
      </div>
      {flat && (
        <p role="status" className="concept-mark m-0 text-sm" data-testid="vlakke-route">
          Vlakke route: het effect is subtiel. Met de versterking maak je het zichtbaarder.
        </p>
      )}
      <div>
        <div className="lab mb-2">Achtergrond</div>
        <Chips
          label="Achtergrond"
          value={value.background}
          onChange={(v) => set('background', v)}
          items={[
            { v: 'licht', label: 'Licht', swatch: '#f6f4ef' },
            { v: 'donker', label: 'Donker', swatch: '#16213a' },
          ]}
        />
      </div>
      <Toggle label="Klein silhouet van de route bij de titel" checked={value.silhouette} onChange={(v) => set('silhouette', v)} />
    </div>
  );
}
