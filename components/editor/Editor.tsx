'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Poster } from '@/components/poster/Poster';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { STYLE_INFO, PALETTES } from '@/lib/poster/render';
import { DEFAULT_OPTIONS, POSTER_STYLES, type PosterConfig, type PosterOptions, type PosterTexts, type RouteFacts, type RoutePoint, type Tone } from '@/lib/poster/types';
import { FORMATS, FRAMES, PRICES, formatEuro, unitPriceCents, type Format, type Frame, type Paper } from '@/lib/pricing';
import { parseGpx } from '@/lib/route/gpx';
import { DEFAULT_TRIM_M, TRIM_OPTIONS, formatDutchDate, processRaw, routeForPoster } from '@/lib/route/process';
import { RouteError } from '@/lib/route/types';
import { templateStory } from '@/lib/story/template';
import { MAX_STORY_LENGTH } from '@/lib/story/check';
import { saveDesign } from './design-storage';
import { OrderStopNotice } from '@/components/site/SiteNotice';
import { pushEvent } from '@/lib/tracking/client';
import { viewItemEvent } from '@/lib/tracking/datalayer';

type Source = { kind: 'demo' } | { kind: 'file'; full: RoutePoint[]; facts: RouteFacts };

const DEMO = demoPosterConfig('half');

/**
 * `orderStop`: the visitor text while the order stop is on (null = ordering open). Designing keeps working.
 * `etalage`: showcase (SITE_MODE=etalage): everything stays in the browser, the story comes from the template without
 * any server call, and ordering is not possible yet.
 */
export function Editor({ orderStop = null, etalage = false }: { orderStop?: string | null; etalage?: boolean }) {
  const router = useRouter();
  const [source, setSource] = useState<Source>({ kind: 'demo' });
  const [trimM, setTrimM] = useState<number>(DEFAULT_TRIM_M);
  const [options, setOptions] = useState<PosterOptions>(DEFAULT_OPTIONS);
  const [texts, setTexts] = useState<PosterTexts>(DEMO.texts);
  const [tone, setTone] = useState<Tone>('nuchter');
  const [storySource, setStorySource] = useState<PosterConfig['storySource']>('sjabloon');
  const [note, setNote] = useState('');
  const [product, setProduct] = useState<{ format: Format | 'digitaal'; paper: Paper; frame: Frame }>({ format: '30x40', paper: 'mat', frame: 'geen' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const facts: RouteFacts = source.kind === 'demo' ? DEMO.facts : source.facts;

  const route = useMemo(() => {
    if (source.kind === 'demo') return { points: DEMO.route.points, trimmedM: 0, demo: true, error: null as string | null };
    try {
      return { points: routeForPoster(source.full, trimM), trimmedM: trimM, demo: false, error: null };
    } catch (e) {
      return { points: routeForPoster(source.full, 0), trimmedM: 0, demo: false, error: e instanceof Error ? e.message : String(e) };
    }
  }, [source, trimM]);

  const config: PosterConfig = useMemo(
    () => ({ version: 1, options, texts, tone, storySource, route: { points: route.points, trimmedM: route.trimmedM, demo: route.demo }, facts }),
    [options, texts, tone, storySource, route, facts],
  );

  const setOpt = <K extends keyof PosterOptions>(k: K, v: PosterOptions[K]) => setOptions((o) => ({ ...o, [k]: v }));
  const setText = (k: keyof PosterTexts, v: string) => setTexts((t) => ({ ...t, [k]: v }));

  const loadFile = useCallback(async (file: File) => {
    setError(null);
    setAiNotice(null);
    setBusy(true);
    try {
      const name = file.name.toLowerCase();
      if (file.size > 50 * 1024 * 1024) throw new RouteError('Dit bestand is te groot (max. 50 MB).');
      let parsed;
      if (name.endsWith('.gpx')) parsed = parseGpx(await file.text());
      else if (name.endsWith('.fit')) {
        const { parseFit } = await import('@/lib/route/fit');
        parsed = await parseFit(await file.arrayBuffer());
      } else throw new RouteError('Kies een GPX- of FIT-bestand.');
      // Everything happens here, in the browser. The file itself is never uploaded.
      const processed = processRaw(parsed.points);
      setSource({ kind: 'file', full: processed.full, facts: processed.facts });
      const f = processed.facts;
      setTexts({
        title: (parsed.name || (f.isRide ? 'Mijn rit' : 'Mijn loop')).slice(0, 40),
        sub: f.date ? formatDutchDate(f.date) : '',
        name: '',
        msg: '',
        story: templateStory(f, tone),
      });
      setStorySource('sjabloon');
    } catch (e) {
      setError(e instanceof RouteError ? e.message : 'Dit bestand konden we niet lezen. Probeer een ander GPX- of FIT-bestand.');
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }, [tone]);

  const useDemo = () => {
    setError(null);
    setSource({ kind: 'demo' });
    setTexts({ ...DEMO.texts, story: templateStory(DEMO.facts, tone) });
    setStorySource('sjabloon');
  };

  const changeTone = (t: Tone) => {
    setTone(t);
    // Only replace the story when the customer has not written their own.
    if (storySource !== 'klant') {
      setTexts((x) => ({ ...x, story: templateStory(facts, t) }));
      setStorySource('sjabloon');
    }
  };

  const suggestStory = async () => {
    if (etalage) {
      // Showcase: no server call at all, only the template story from the computed facts.
      setTexts((x) => ({ ...x, story: templateStory(facts, tone) }));
      setStorySource('sjabloon');
      setAiNotice('Dit is het standaardverhaal op basis van je cijfers. Pas gerust aan.');
      return;
    }
    setAiBusy(true);
    setAiNotice(null);
    try {
      // Only computed facts go to the server: never the file or the route.
      const res = await fetch('/api/verhaal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facts, tone, place: texts.sub, note }),
      });
      const data = (await res.json()) as { story?: string; source?: 'ai' | 'sjabloon'; notice?: string };
      if (!res.ok || !data.story) throw new Error();
      setTexts((x) => ({ ...x, story: data.story! }));
      setStorySource(data.source ?? 'sjabloon');
      setAiNotice(
        data.notice ??
          (data.source === 'ai'
            ? 'Voorstel geschreven op basis van je cijfers. Lees het na en pas gerust aan.'
            : 'Dit is het standaardverhaal op basis van je cijfers. Pas gerust aan.'),
      );
    } catch {
      setAiNotice('Er liep iets mis. Je kan het verhaal ook zelf schrijven.');
    } finally {
      setAiBusy(false);
    }
  };

  const physical = product.format !== 'digitaal';
  const priceCents = physical ? unitPriceCents({ format: product.format as Format, paper: product.paper, frame: product.frame }) : PRICES.digital;
  const canOrder = !etalage && !orderStop && source.kind === 'file' && physical && priceCents !== null && !route.error;

  // dataLayer: editor opened, with the poster as chosen at that moment (only product and price, never route or texts).
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current || !physical || priceCents === null) return;
    viewed.current = true;
    pushEvent(viewItemEvent({ format: product.format as Format, paper: product.paper, frame: product.frame }, priceCents));
  }, [physical, priceCents, product]);

  const order = () => {
    if (!canOrder) return;
    saveDesign({ config, product: { format: product.format as Format, paper: product.paper, frame: product.frame } });
    router.push('/bestellen');
  };

  const fontLabel = STYLE_INFO[options.style].font;

  return (
    <div className="band pt-[clamp(28px,4vw,56px)]">
      <div className="wrap">
        <h1 className="text-[clamp(34px,4.4vw,52px)]">Maak je poster</h1>
        <p className="muted mt-2.5 max-w-[54ch]">Upload je route, kies een stijl en lees je verhaal na. Alles wat je aanpast, zie je meteen op de poster.</p>

        <div className="mt-7 grid items-start gap-[clamp(20px,3vw,48px)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-[84px]">
            <div className="grid place-items-center rounded-2xl bg-muur p-[clamp(18px,3.6vw,48px)]">
              <div className="w-[min(100%,500px)]" data-testid="poster-preview">
                <Poster config={config} format={physical ? (product.format as Format) : '30x40'} frame={physical ? product.frame : 'geen'} label={`Voorbeeld van je poster: ${texts.title}`} />
              </div>
            </div>
            <p className="muted mt-2.5 text-center text-[13px]" data-testid="bron">
              {source.kind === 'demo'
                ? 'Voorbeeldrit met verzonnen gegevens.'
                : `Jouw eigen bestand. Het verliet je browser niet. ${route.trimmedM ? `Start en einde zijn ${route.trimmedM} m ingekort.` : 'Start en einde zijn niet ingekort.'}`}
            </p>
          </div>

          <div className="grid gap-3.5">
            <section className="blk" aria-labelledby="h-route">
              <h2 id="h-route" className="mb-3.5 text-lg">
                1. Je route
              </h2>
              <label
                className={`relative grid cursor-pointer gap-1 rounded-xl border-[1.5px] border-dashed p-4 text-center ${over ? 'border-geel bg-geel/10' : 'border-muted'}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  const f = e.dataTransfer.files[0];
                  if (f) void loadFile(f);
                }}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept=".gpx,.fit,application/gpx+xml"
                  className="absolute h-px w-px opacity-0"
                  data-testid="bestand"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void loadFile(f);
                  }}
                />
                <span>
                  <strong>{busy ? 'Bezig met lezen…' : 'Kies je GPX- of FIT-bestand'}</strong> of sleep het hierheen
                </span>
                <small className="muted text-[13px]">Het bestand wordt alleen in je browser gelezen en nooit verstuurd of bewaard.</small>
              </label>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button className="chip" type="button" disabled>
                  Koppel Strava (volgt)
                </button>
                <button className="chip" type="button" onClick={useDemo} aria-pressed={source.kind === 'demo'}>
                  Voorbeeldrit
                </button>
              </div>
              {error && (
                <p role="alert" className="err mt-2">
                  {error}
                </p>
              )}
              <div className="fld mb-0 mt-4">
                <label htmlFor="trim">Privacyzone: start en einde inkorten</label>
                <select id="trim" value={trimM} onChange={(e) => setTrimM(Number(e.target.value))} disabled={source.kind === 'demo'}>
                  {TRIM_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? 'Niet inkorten' : `${m} m`}
                    </option>
                  ))}
                </select>
                <small>Zo staat je thuisadres niet op de poster. Je cijfers blijven die van de volledige route.</small>
                {route.error && <small className="err">{route.error}</small>}
              </div>
            </section>

            <section className="blk" aria-labelledby="h-stijl">
              <h2 id="h-stijl" className="mb-3.5 flex items-baseline gap-2.5 text-lg">
                2. Stijl <span className="muted font-sans text-[13px] font-medium">5 stijlen uit de Zone 2-collectie</span>
              </h2>
              <Chips
                label="Stijl"
                value={options.style}
                onChange={(v) => setOpt('style', v)}
                items={POSTER_STYLES.map((s) => ({ v: s, label: STYLE_INFO[s].label, swatch: PALETTES[s].paper }))}
              />
            </section>

            <section className="blk blk-hl" aria-labelledby="h-verhaal">
              <h2 id="h-verhaal" className="mb-3.5 flex items-baseline gap-2.5 text-lg">
                3. Je verhaal <span className="muted font-sans text-[13px] font-medium">het hart van je poster</span>
              </h2>
              <div className="lab mb-2">Toon</div>
              <Chips label="Toon" value={tone} onChange={changeTone} items={[{ v: 'nuchter', label: 'Nuchter' }, { v: 'trots', label: 'Trots' }, { v: 'kort', label: 'Kort' }]} />
              {!etalage && (
                <div className="fld mt-3.5">
                  <label htmlFor="note">Iets wat we moeten weten? (optioneel)</label>
                  <input id="note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bv. eerste marathon, in de regen" />
                  <small>Alleen je cijfers en deze notitie worden gebruikt om een voorstel te schrijven, nooit je route.</small>
                </div>
              )}
              <button className="btn btn-alt btn-sm mb-3.5" type="button" onClick={suggestStory} disabled={aiBusy}>
                {aiBusy ? 'Even denken…' : 'Stel een verhaal voor'}
              </button>
              {aiNotice && (
                <p role="status" className="muted -mt-1.5 mb-3 text-sm">
                  {aiNotice}
                </p>
              )}
              <div className="fld">
                <label htmlFor="story">Verhaal op de poster</label>
                <textarea
                  id="story"
                  maxLength={MAX_STORY_LENGTH}
                  value={texts.story}
                  onChange={(e) => {
                    setText('story', e.target.value);
                    setStorySource('klant');
                  }}
                />
                <small>
                  {texts.story.length}/{MAX_STORY_LENGTH} tekens. Pas elk woord aan zoals jij wil.
                </small>
              </div>
              <Toggle label="Verhaal op de poster tonen" checked={options.showStory} onChange={(v) => setOpt('showStory', v)} />
            </section>

            <section className="blk" aria-labelledby="h-teksten">
              <h2 id="h-teksten" className="mb-3.5 text-lg">
                4. Teksten
              </h2>
              <TextField id="title" label="Titel" max={40} value={texts.title} onChange={(v) => setText('title', v)} />
              <TextField id="sub" label="Datum en plaats" max={70} value={texts.sub} onChange={(v) => setText('sub', v)} placeholder="Bv. Zondag 15 maart 2026 · Gent" />
              <TextField id="name" label="Naam van de sporter" max={40} value={texts.name} onChange={(v) => setText('name', v)} placeholder="Bv. Lotte" />
              <TextField id="msg" label="Persoonlijke boodschap" max={90} value={texts.msg} onChange={(v) => setText('msg', v)} placeholder="Bv. Op naar de volgende!" hint="Handig als de poster een cadeau is." />
            </section>

            <section className="blk" aria-labelledby="h-formaat">
              <h2 id="h-formaat" className="mb-3.5 text-lg">
                5. Formaat en afwerking
              </h2>
              <div className="lab mb-2">Formaat</div>
              <Chips
                label="Formaat"
                value={product.format}
                onChange={(v) => setProduct((p) => ({ ...p, format: v }))}
                items={[
                  ...(Object.keys(FORMATS) as Format[]).map((f) => ({ v: f, label: FORMATS[f].label })),
                  { v: 'digitaal' as const, label: 'Digitaal (volgt)', disabled: PRICES.digital === null },
                ]}
              />
              {physical && (
                <>
                  <div className="lab mb-2 mt-4">Lijst</div>
                  <Chips
                    label="Lijst"
                    value={product.frame}
                    onChange={(v) => setProduct((p) => ({ ...p, frame: v }))}
                    items={(Object.keys(FRAMES) as Frame[]).map((f) => ({ v: f, label: FRAMES[f].label, swatch: FRAMES[f].colour ?? undefined }))}
                  />
                  <div className="lab mb-2 mt-4">Papier</div>
                  <Chips
                    label="Papier"
                    value={product.paper}
                    onChange={(v) => setProduct((p) => ({ ...p, paper: v }))}
                    items={[
                      { v: 'mat', label: 'Mat' },
                      { v: 'zijdeglans', label: `Zijdeglans (+${formatEuro(PRICES.zijdeglansSurcharge)})` },
                    ]}
                  />
                </>
              )}
            </section>

            <section className="blk">
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Meer opties</summary>
                <div className="grid gap-4 pt-2">
                  <div>
                    <div className="lab mb-2">Kleur van de route</div>
                    <Chips label="Kleur van de route" value={options.colour} onChange={(v) => setOpt('colour', v)} items={[{ v: 'tempo', label: 'Volgens tempo' }, { v: 'hoogte', label: 'Volgens hoogte' }, { v: 'effen', label: 'Eén kleur' }]} />
                  </div>
                  <div>
                    <div className="lab mb-2">Lijndikte</div>
                    <Chips label="Lijndikte" value={options.width} onChange={(v) => setOpt('width', v)} items={[{ v: 'fijn', label: 'Fijn' }, { v: 'normaal', label: 'Normaal' }, { v: 'dik', label: 'Dik' }]} />
                  </div>
                  <div>
                    <div className="lab mb-2">Lettertype</div>
                    <Chips
                      label="Lettertype"
                      value={options.font}
                      onChange={(v) => setOpt('font', v)}
                      items={[
                        { v: 'auto', label: `Bij de stijl (${fontLabel})` },
                        { v: 'sportief', label: 'Sportief' },
                        { v: 'klassiek', label: 'Klassiek' },
                        { v: 'strak', label: 'Strak' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="lab mb-2">Kaartachtergrond</div>
                    <Chips
                      label="Kaartachtergrond"
                      value={options.texture}
                      onChange={(v) => setOpt('texture', v)}
                      items={[{ v: 'auto', label: 'Bij de stijl' }, { v: 'punten', label: 'Puntjes' }, { v: 'lijnen', label: 'Hoogtelijnen' }, { v: 'raster', label: 'Raster' }, { v: 'leeg', label: 'Leeg' }]}
                    />
                  </div>
                  <div>
                    <div className="lab mb-2">Titel</div>
                    <Chips label="Plaats van de titel" value={options.titlePos} onChange={(v) => setOpt('titlePos', v)} items={[{ v: 'boven', label: 'Bovenaan' }, { v: 'onder', label: 'Onder de kaart' }]} />
                  </div>
                  <div>
                    <div className="lab">Op de route</div>
                    <Toggle label="Markeringen: start, snelste en zwaarste km" checked={options.marks} onChange={(v) => setOpt('marks', v)} />
                    <Toggle label="Kilometermarkers" checked={options.kms} onChange={(v) => setOpt('kms', v)} />
                    <Toggle label="Hoogteprofiel" checked={options.profile} onChange={(v) => setOpt('profile', v)} />
                  </div>
                  <div>
                    <div className="lab">Cijfers</div>
                    <div className="grid grid-cols-2 gap-x-3">
                      <Toggle label="Afstand" checked={options.showDist} onChange={(v) => setOpt('showDist', v)} />
                      <Toggle label="Tijd" checked={options.showTime} onChange={(v) => setOpt('showTime', v)} />
                      <Toggle label="Tempo of snelheid" checked={options.showPace} onChange={(v) => setOpt('showPace', v)} />
                      <Toggle label="Hoogtemeters" checked={options.showGain} onChange={(v) => setOpt('showGain', v)} />
                    </div>
                  </div>
                </div>
              </details>
            </section>

            {orderStop && <OrderStopNotice message={orderStop} />}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-rule bg-card px-5 py-4 shadow-[0_-8px_24px_rgba(22,33,58,.06)]">
              <div>
                <b className="whitespace-nowrap font-titel text-4xl leading-none" data-testid="prijs">
                  {priceCents === null ? 'Prijs volgt' : formatEuro(priceCents)}
                </b>
                <small className="muted block text-[13px]">
                  {etalage ? 'voorlopige prijs, ' : ''}
                  {physical ? 'incl. btw, levering in België inbegrepen' : 'digitale versie om zelf te printen'}
                </small>
              </div>
              <div className="grid justify-items-end gap-1">
                <button className="btn" type="button" onClick={order} disabled={!canOrder}>
                  {etalage ? 'Bestellen kan binnenkort' : 'Bestellen'}
                </button>
                {etalage ? (
                  <small className="muted max-w-[32ch] text-right text-[13px]" data-testid="etalage-uitleg">
                    Dit is een testversie: ontwerpen kan al, bestellen nog niet.
                  </small>
                ) : (
                  source.kind === 'demo' && <small className="muted text-[13px]">Upload eerst je eigen route.</small>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Chips<T extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  items: { v: T; label: string; swatch?: string; disabled?: boolean }[];
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((it) => (
        <button key={it.v} type="button" className="chip" aria-pressed={value === it.v} disabled={it.disabled} onClick={() => onChange(it.v)}>
          {it.swatch && <i className="sw" style={{ background: it.swatch }} aria-hidden="true" />}
          {it.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="tog">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function TextField({ id, label, max, value, onChange, placeholder, hint }: { id: string; label: string; max: number; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) {
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input id={id} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}
