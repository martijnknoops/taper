'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Poster } from '@/components/poster/Poster';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { STYLE_INFO, PALETTES } from '@/lib/poster/render';
import { GRID_LABEL, layoutFor, posterFitProblem, shortenedNotices } from '@/lib/poster/fit';
import {
  DEFAULT_OPTIONS,
  DEFAULT_ZONE3,
  POSTER_SPORTS,
  POSTER_STYLES,
  type Collection,
  type MultiKind,
  type MultiLayout,
  type Orientation,
  type PosterConfig,
  type PosterMulti,
  type PosterOptions,
  type PosterSport,
  type PosterTexts,
  type RouteFacts,
  type RoutePoint,
  type Tone,
  type Zone3Options,
} from '@/lib/poster/types';
import { hasElevation, isFlatRoute } from '@/lib/poster/zone3';
import { productFor } from '@/lib/poster/product';
import { allowedCollection, availableCollections } from '@/lib/poster/collection';
import { FORMATS, FRAMES, PRICES, formatEuro, frameSurchargeText, unitPriceOrNull, type Format, type Frame, type Paper } from '@/lib/pricing';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { parseGpx } from '@/lib/route/gpx';
import { DEFAULT_TRIM_M, TRIM_OPTIONS, ZONE3_ELEVATION_WEIGHT, formatDutchDate, processRaw, routeForPoster } from '@/lib/route/process';
import { factsForSport } from '@/lib/route/facts';
import { MAX_LEGS, SPORT_LABELS, applyDefaults, buildMultiRoute, computeTransitions, fitLegs, loadLeg, moveLeg, sortByStart, sportFromFile, type LoadedLeg } from '@/lib/route/multi';
import { RouteError, type ParsedFile } from '@/lib/route/types';
import type { StoryMulti } from '@/lib/integrations/ai/types';
import { templateStory } from '@/lib/story/template';
import { MAX_STORY_LENGTH } from '@/lib/story/check';
import { saveDesign } from './design-storage';
import { Chips, TextField, Toggle } from './controls';
import { RouteLegs } from './RouteLegs';
import { Zone3Controls } from './Zone3Controls';
import { editorSteps, visibleOptions, type StepId } from './steps';
import { OrderStopNotice } from '@/components/site/SiteNotice';
import { pushEvent } from '@/lib/tracking/client';
import { viewItemEvent } from '@/lib/tracking/datalayer';

type Source = { kind: 'demo' } | { kind: 'file'; full: RoutePoint[]; facts: RouteFacts; parsed: ParsedFile; fileName: string };
type RouteMode = 'een' | 'meer';

const DEMO = demoPosterConfig('half');

interface BuiltRoute {
  points: RoutePoint[];
  trimmedM: number;
  demo: boolean;
  sport: PosterSport | null;
  facts: RouteFacts;
  multi: PosterMulti | null;
  error: string | null;
}

/** Reads one file in the browser. The file itself is never uploaded. */
async function readFile(file: File): Promise<ParsedFile> {
  const name = file.name.toLowerCase();
  if (file.size > 50 * 1024 * 1024) throw new RouteError('Dit bestand is te groot (max. 50 MB).');
  if (name.endsWith('.gpx')) return parseGpx(await file.text());
  if (name.endsWith('.fit')) {
    const { parseFit } = await import('@/lib/route/fit');
    return parseFit(await file.arrayBuffer());
  }
  throw new RouteError('Kies een GPX- of FIT-bestand.');
}

/** Title proposal for one route without a name in the file; follows the sport until the customer types a title. */
const SPORT_TITLES: Record<PosterSport, string> = { wandelen: 'Mijn wandeltocht', lopen: 'Mijn loop', fietsen: 'Mijn rit', zwemmen: 'Mijn zwemtocht' };
const NEUTRAL_TITLE = 'Mijn route';
const sportTitle = (s: PosterSport | null) => (s ? SPORT_TITLES[s] : NEUTRAL_TITLE);
const isProposedTitle = (t: string) => t === NEUTRAL_TITLE || (Object.values(SPORT_TITLES) as string[]).includes(t);

/**
 * A walk shows no pace by default: the pace figure goes off and the line is coloured by height instead of pace. Both
 * can be switched on again. Only when changing to or from walking, so other choices of the customer stay.
 */
function optionsForSport(o: PosterOptions, from: PosterSport | null, to: PosterSport | null): PosterOptions {
  if ((from === 'wandelen') === (to === 'wandelen')) return o;
  return to === 'wandelen'
    ? { ...o, showPace: false, colour: o.colour === 'tempo' ? 'hoogte' : o.colour }
    : { ...o, showPace: true, colour: o.colour === 'hoogte' ? 'tempo' : o.colour };
}

let legCounter = 0;

/** One leg per file, or one per session of a multisport FIT. */
function toLegs(parsed: ParsedFile, fileName: string): LoadedLeg[] {
  const parts = parsed.legs ?? [{ points: parsed.points, sport: parsed.sport }];
  return parts.map((p) => loadLeg(p.points, { id: `leg-${++legCounter}`, fileName, sport: p.sport }));
}

/** Title proposal for several routes: triatlon, duatlon, or a neutral one. */
function multiTitle(legs: LoadedLeg[], kind: MultiKind): string {
  if (kind === 'etappes') return legs.every((l) => l.sport === 'wandelen') ? 'Mijn trektocht' : 'Mijn meerdaagse';
  const s = legs.map((l) => l.sport).join(',');
  if (s === 'zwemmen,fietsen,lopen') return 'Mijn triatlon';
  if (s === 'lopen,fietsen,lopen') return 'Mijn duatlon';
  return 'Mijn wedstrijd';
}

/**
 * `orderStop`: the visitor text while the order stop is on (null = ordering open). Designing keeps working.
 * `etalage`: showcase (SITE_MODE=etalage): everything stays in the browser, the story comes from the template without
 * any server call, and ordering is not possible yet.
 */
export function Editor({ orderStop = null, etalage = false }: { orderStop?: string | null; etalage?: boolean }) {
  const router = useRouter();
  const [routeMode, setRouteMode] = useState<RouteMode>('een');
  const [multiKind, setMultiKind] = useState<MultiKind>('onderdelen');
  const [layout, setLayout] = useState<MultiLayout>('kaart');
  const [legs, setLegs] = useState<LoadedLeg[]>([]);
  const [source, setSource] = useState<Source>({ kind: 'demo' });
  /** Sport of the single route; null = not recognised in the file and not chosen yet. */
  const [sport, setSport] = useState<PosterSport | null>(null);
  const [trimM, setTrimM] = useState<number>(DEFAULT_TRIM_M);
  const [collection, setCollection] = useState<Collection>('zone2');
  const [zone3, setZone3] = useState<Zone3Options>(DEFAULT_ZONE3);
  const [orientation, setOrientation] = useState<Orientation>('staand');
  const [options, setOptions] = useState<PosterOptions>(DEFAULT_OPTIONS);
  const [texts, setTexts] = useState<PosterTexts>(DEMO.texts);
  const [tone, setTone] = useState<Tone>('nuchter');
  const [storySource, setStorySource] = useState<PosterConfig['storySource']>('sjabloon');
  const [note, setNote] = useState('');
  const [product, setProduct] = useState<{ format: Format | 'digitaal'; paper: Paper; frame: Frame }>({ format: '30x40', paper: 'mat', frame: 'geen' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // /maak?collectie=zone3 (from the Zone 3 page) starts in Zone 3. Read after mounting: the page itself stays static.
  useEffect(() => {
    // A collection that is not available (Zone 3 while parked) is ignored: the editor stays on Zone 2.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollection(allowedCollection(new URLSearchParams(window.location.search).get('collectie')));
  }, []);

  const chooseCollection = availableCollections().length > 1;
  const zone3On = collection === 'zone3';
  const eleWeight = zone3On ? ZONE3_ELEVATION_WEIGHT : 0;
  const transitions = useMemo(() => (multiKind === 'onderdelen' ? computeTransitions(legs) : []), [legs, multiKind]);

  const route: BuiltRoute = useMemo(() => {
    const demo = { points: DEMO.route.points, trimmedM: 0, demo: true, sport: null, facts: DEMO.facts, multi: null, error: null };
    if (routeMode === 'meer') {
      if (legs.length === 0) return demo;
      if (legs.length === 1) {
        // One file in "several routes": show it on its own until a second one is added.
        const one = processRaw(legs[0]!.raw);
        const legSport = legs[0]!.sport === 'anders' ? null : legs[0]!.sport;
        return { points: routeForPoster(one.full, 0, eleWeight), trimmedM: 0, demo: false, sport: legSport, facts: factsForSport(one.facts, legSport), multi: null, error: null };
      }
      try {
        const r = buildMultiRoute(legs, multiKind, trimM, eleWeight);
        return { points: r.points, trimmedM: trimM, demo: false, sport: null, facts: r.facts, multi: { kind: multiKind, layout: multiKind === 'etappes' ? layout : 'kaart', legs: r.legs, transitions: r.transitions }, error: null };
      } catch (e) {
        const r = buildMultiRoute(legs.map((l) => ({ ...l, trimStart: false, trimEnd: false })), multiKind, 0, eleWeight);
        return { points: r.points, trimmedM: 0, demo: false, sport: null, facts: r.facts, multi: { kind: multiKind, layout: multiKind === 'etappes' ? layout : 'kaart', legs: r.legs, transitions: r.transitions }, error: e instanceof Error ? e.message : String(e) };
      }
    }
    if (source.kind === 'demo') return demo;
    const own = { demo: false, sport, facts: factsForSport(source.facts, sport), multi: null };
    try {
      return { ...own, points: routeForPoster(source.full, trimM, eleWeight), trimmedM: trimM, error: null };
    } catch (e) {
      return { ...own, points: routeForPoster(source.full, 0, eleWeight), trimmedM: 0, error: e instanceof Error ? e.message : String(e) };
    }
  }, [routeMode, legs, multiKind, layout, source, sport, trimM, eleWeight]);

  const facts = route.facts;
  const storyMulti: StoryMulti | undefined = useMemo(
    () => (route.multi ? { kind: route.multi.kind, legs: route.multi.legs.map((l) => ({ name: l.name || '-', sport: l.sport, facts: l.facts })), transitions: route.multi.transitions } : undefined),
    [route.multi],
  );
  // The template story always follows the current facts; an AI or own story stays as it is.
  const story = storySource === 'sjabloon' ? templateStory(facts, tone, storyMulti, route.sport ?? undefined) : texts.story;
  const elevationOk = hasElevation(route.points);

  const config: PosterConfig = useMemo(
    () => ({
      version: 1,
      collection,
      orientation,
      ...(zone3On ? { zone3 } : {}),
      ...(route.sport ? { sport: route.sport } : {}),
      ...(route.multi ? { multi: route.multi } : {}),
      options,
      texts: { ...texts, story },
      tone,
      storySource,
      route: { points: route.points, trimmedM: route.trimmedM, demo: route.demo },
      facts,
    }),
    [collection, orientation, zone3On, zone3, route, options, texts, story, tone, storySource, facts],
  );

  const setOpt = <K extends keyof PosterOptions>(k: K, v: PosterOptions[K]) => setOptions((o) => ({ ...o, [k]: v }));
  const setText = (k: keyof PosterTexts, v: string) => setTexts((t) => ({ ...t, [k]: v }));

  const startTexts = useCallback((title: string, date: string | null) => {
    setTexts({ title: title.slice(0, 40), sub: date ? formatDutchDate(date) : '', name: '', msg: '', story: '' });
    setStorySource('sjabloon');
  }, []);

  const addLegs = useCallback(
    (incoming: LoadedLeg[], kind: MultiKind, current: LoadedLeg[]) => {
      const { accepted, error } = fitLegs(current.length, incoming);
      if (error) setError(error);
      const all = applyDefaults(sortByStart([...current, ...accepted]), kind);
      setLegs(all);
      if (current.length === 0 && all.length) startTexts(multiTitle(all, kind), all[0]!.facts.date);
      return all;
    },
    [startTexts],
  );

  const loadFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      setError(null);
      setNotice(null);
      setAiNotice(null);
      setBusy(true);
      try {
        if (routeMode === 'een') {
          const file = files[0]!;
          // Everything happens here, in the browser. The file itself is never uploaded.
          const parsed = await readFile(file);
          if (parsed.legs) {
            // A multisport FIT: switch to several routes, one part per leg.
            const incoming = toLegs(parsed, file.name);
            setRouteMode('meer');
            setMultiKind('onderdelen');
            addLegs(incoming, 'onderdelen', []);
            setNotice(`Dit bestand bevat ${incoming.length} onderdelen. We zetten ze elk apart op je poster.`);
            return;
          }
          const processed = processRaw(parsed.points);
          setSource({ kind: 'file', full: processed.full, facts: processed.facts, parsed, fileName: file.name });
          const fromFile = sportFromFile(parsed.sport);
          setSport(fromFile);
          setOptions((o) => optionsForSport(o, sport, fromFile));
          startTexts(parsed.name || sportTitle(fromFile), processed.facts.date);
          return;
        }
        const incoming: LoadedLeg[] = [];
        for (const file of files) {
          try {
            incoming.push(...toLegs(await readFile(file), file.name));
          } catch (e) {
            setError(`${file.name}: ${e instanceof RouteError ? e.message : 'dit bestand konden we niet lezen.'}`);
          }
        }
        addLegs(incoming, multiKind, legs);
      } catch (e) {
        setError(e instanceof RouteError ? e.message : 'Dit bestand konden we niet lezen. Probeer een ander GPX- of FIT-bestand.');
      } finally {
        setBusy(false);
        if (fileInput.current) fileInput.current.value = '';
      }
    },
    [routeMode, multiKind, legs, sport, addLegs, startTexts],
  );

  const useDemo = () => {
    setError(null);
    setNotice(null);
    setSource({ kind: 'demo' });
    setSport(null);
    setOptions((o) => optionsForSport(o, sport, null));
    setLegs([]);
    setTexts({ ...DEMO.texts });
    setStorySource('sjabloon');
  };

  const changeRouteMode = (m: RouteMode) => {
    setRouteMode(m);
    setError(null);
    setNotice(null);
    // The single file becomes the first part, so nothing gets lost.
    if (m === 'meer' && legs.length === 0 && source.kind === 'file') {
      try {
        const first = toLegs(source.parsed, source.fileName).map((l) => (sport ? { ...l, sport } : l));
        setLegs(applyDefaults(first, multiKind));
      } catch {
        /* the file was readable before; nothing to add if it is not now */
      }
    }
  };

  const changeSport = (s: PosterSport) => {
    setSport(s);
    setOptions((o) => optionsForSport(o, sport, s));
    setTexts((t) => (isProposedTitle(t.title) ? { ...t, title: sportTitle(s) } : t));
    // An AI story was written for the previous sport ("liep je"); the customer's own text stays.
    if (storySource === 'ai') setStorySource('sjabloon');
  };

  const changeKind = (k: MultiKind) => {
    setMultiKind(k);
    setLegs((l) => applyDefaults(l, k));
  };

  const changeTone = (t: Tone) => {
    setTone(t);
    // Only replace the story when the customer has not written their own.
    if (storySource !== 'klant') setStorySource('sjabloon');
  };

  const suggestStory = async () => {
    if (etalage) {
      // Showcase: no server call at all, only the template story from the computed facts.
      setStorySource('sjabloon');
      setAiNotice('Dit is het standaardverhaal op basis van je cijfers. Pas gerust aan.');
      return;
    }
    setAiBusy(true);
    setAiNotice(null);
    try {
      // Only computed facts go to the server (with several routes: per leg name, sport and facts). Never a file or route.
      const res = await fetch('/api/verhaal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facts, tone, place: texts.sub, note, ...(route.sport ? { sport: route.sport } : {}), ...(storyMulti ? { multi: storyMulti } : {}) }),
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
  // In "several routes" the price is that of several routes, also while the files are still being added.
  const choice = useMemo(
    () => (physical ? { ...productFor({ format: product.format as Format, paper: product.paper, frame: product.frame }, config), multiRoute: routeMode === 'meer' || !!route.multi } : null),
    [physical, product, config, routeMode, route.multi],
  );
  const priceCents = choice ? unitPriceOrNull(choice) : PRICES.digital;
  const ownRoute = !route.demo && (routeMode === 'een' || legs.length >= 2);
  const zone3Blocked = zone3On && !elevationOk;
  const sportMissing = routeMode === 'een' && !route.demo && !sport;
  // Same measurements as the poster itself: what was shortened, and whether everything fits at all.
  const fitFormat: Format = physical ? (product.format as Format) : '30x40';
  const fit = useMemo(() => layoutFor(config, fitFormat), [config, fitFormat]);
  // Only computed when it does not fit: then also whether the grid would (one extra layout, no rendering).
  const tooMuch = useMemo(() => posterFitProblem(config, fitFormat, fit), [config, fitFormat, fit]);
  const shortened = shortenedNotices(fit);
  const canOrder = !etalage && !orderStop && ownRoute && !sportMissing && physical && priceCents !== null && !route.error && !zone3Blocked && !tooMuch;

  // dataLayer: editor opened, with the poster as chosen at that moment (only product and price, never route or texts).
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current || !choice || priceCents === null) return;
    viewed.current = true;
    pushEvent(viewItemEvent(choice, priceCents));
  }, [choice, priceCents]);

  const order = () => {
    if (!canOrder) return;
    saveDesign({ config, product: { format: product.format as Format, paper: product.paper, frame: product.frame } });
    router.push('/bestellen');
  };

  const fontLabel = zone3On ? 'strak' : STYLE_INFO[options.style].font;
  const legWord = multiKind === 'onderdelen' ? 'onderdelen' : 'etappes';
  const stepCtx = { zone3On, multi: !!route.multi, orientation, chooseCollection };
  const show = visibleOptions(stepCtx);
  const steps = editorSteps(stepCtx);
  const step = (id: StepId) => steps.find((s) => s.id === id);
  /** Heading with number and one line of explanation; numbers follow the steps that are shown. */
  const heading = (id: StepId) => {
    const s = step(id)!;
    return (
      <>
        <h2 id={`h-${id}`} className="text-lg">
          {s.number}. {s.title}
        </h2>
        <p className="muted mb-3.5 mt-1 text-[13px]">{s.hint}</p>
      </>
    );
  };

  return (
    <div className="band pt-[clamp(28px,4vw,56px)]">
      <div className="wrap">
        <h1 className="text-[clamp(34px,4.4vw,52px)]">Maak je poster</h1>
        <p className="muted mt-2.5 max-w-[54ch]">Upload je route, kies een stijl en lees je verhaal na. Alles wat je aanpast, zie je meteen op de poster.</p>

        <div className="mt-7 grid items-start gap-[clamp(20px,3vw,48px)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-[84px]">
            <div className="grid place-items-center rounded-2xl bg-muur p-[clamp(18px,3.6vw,48px)]">
              <div ref={previewRef} className={orientation === 'liggend' ? 'w-[min(100%,640px)]' : 'w-[min(100%,500px)]'} data-testid="poster-preview" data-orientation={orientation} data-collection={collection}>
                <Poster config={config} format={physical ? (product.format as Format) : '30x40'} frame={physical ? product.frame : 'geen'} label={`Voorbeeld van je poster: ${texts.title}`} />
              </div>
            </div>
            <p className="muted mt-2.5 text-center text-[13px]" data-testid="bron">
              {route.demo
                ? 'Voorbeeldrit met verzonnen gegevens.'
                : route.multi
                  ? `Jouw eigen bestanden (${route.multi.legs.length} ${legWord}). Ze verlieten je browser niet.`
                  : `Jouw eigen bestand. Het verliet je browser niet. ${route.trimmedM ? `Start en einde zijn ${route.trimmedM} m ingekort.` : 'Start en einde zijn niet ingekort.'}`}
            </p>
            {shortened.length > 0 && (
              <p role="status" className="muted mt-1.5 text-center text-[13px]" data-testid="ingekort">
                {shortened.join(' ')}
              </p>
            )}
            {tooMuch && (
              <p role="alert" className="err mx-auto mt-2 max-w-[54ch] text-center" data-testid="past-niet">
                {tooMuch}
              </p>
            )}
          </div>

          <div className="grid gap-3.5">
            <section className="blk" aria-labelledby="h-route" data-stap="route">
              {heading('route')}
              <Chips
                label="Aantal routes"
                testId="routekeuze"
                value={routeMode}
                onChange={changeRouteMode}
                items={[
                  { v: 'een', label: 'Eén route' },
                  { v: 'meer', label: 'Meerdere routes' },
                ]}
              />
              {routeMode === 'meer' && (
                <div className="mt-3 grid gap-3">
                  <Chips
                    label="Soort"
                    value={multiKind}
                    onChange={changeKind}
                    items={[
                      { v: 'onderdelen', label: 'Onderdelen van één wedstrijd' },
                      { v: 'etappes', label: 'Etappes' },
                    ]}
                  />
                  <small className="muted text-[13px]">
                    {multiKind === 'onderdelen'
                      ? 'Bijvoorbeeld een triatlon of duatlon: elk onderdeel krijgt een eigen kleur. Eén FIT-bestand met alle onderdelen kan ook.'
                      : 'Bijvoorbeeld een meerdaagse tocht: elke etappe krijgt een eigen kleur.'}
                  </small>
                  {multiKind === 'etappes' && !zone3On && (
                    <div>
                      <div className="lab mb-2">Opmaak</div>
                      <Chips
                        label="Opmaak etappes"
                        value={layout}
                        onChange={setLayout}
                        items={[
                          { v: 'kaart', label: 'Eén kaart, etappes na elkaar' },
                          { v: 'raster', label: GRID_LABEL },
                        ]}
                      />
                    </div>
                  )}
                </div>
              )}
              <label
                className={`relative mt-3.5 grid cursor-pointer gap-1 rounded-xl border-[1.5px] border-dashed p-4 text-center ${over ? 'border-geel bg-geel/10' : 'border-muted'}`}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes('Files')) return;
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  if (!e.dataTransfer.files.length) return;
                  e.preventDefault();
                  setOver(false);
                  void loadFiles(Array.from(e.dataTransfer.files));
                }}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept=".gpx,.fit,application/gpx+xml"
                  multiple={routeMode === 'meer'}
                  className="absolute h-px w-px opacity-0"
                  data-testid="bestand"
                  onChange={(e) => void loadFiles(Array.from(e.target.files ?? []))}
                />
                <span>
                  <strong>{busy ? 'Bezig met lezen…' : routeMode === 'meer' ? `Kies je GPX- of FIT-bestanden (max. ${MAX_LEGS})` : 'Kies je GPX- of FIT-bestand'}</strong> of sleep{' '}
                  {routeMode === 'meer' ? 'ze' : 'het'} hierheen
                </span>
                <small className="muted text-[13px]">{routeMode === 'meer' ? 'De bestanden worden' : 'Het bestand wordt'} alleen in je browser gelezen en nooit verstuurd of bewaard.</small>
              </label>
              <p className="m-0 mt-1 text-sm">
                <Link href="/je-route-exporteren" data-testid="hoe-bestand" className="inline-flex min-h-11 items-center">
                  Hoe krijg ik mijn bestand?
                </Link>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button className="chip" type="button" disabled>
                  Koppel Strava (volgt)
                </button>
                <button className="chip" type="button" onClick={useDemo} aria-pressed={route.demo}>
                  Voorbeeldrit
                </button>
              </div>
              {error && (
                <p role="alert" className="err mt-2">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="muted mt-2 text-sm" data-testid="melding">
                  {notice}
                </p>
              )}
              {routeMode === 'een' && !route.demo && (
                <div className="mt-4" data-testid="sportkeuze">
                  <div className="lab mb-2">Sport</div>
                  <Chips label="Sport" value={sport} onChange={changeSport} items={POSTER_SPORTS.map((s) => ({ v: s, label: SPORT_LABELS[s] }))} />
                  <p className="muted mb-0 mt-2 text-[13px]" role="status">
                    {sport ? 'Je sport bepaalt de cijfers op je poster en de woorden in je verhaal.' : 'We herkenden de sport niet in je bestand. Kies ze hier.'}
                  </p>
                </div>
              )}
              {routeMode === 'meer' && legs.length > 0 && (
                <RouteLegs
                  legs={legs}
                  kind={multiKind}
                  trimM={trimM}
                  transitions={transitions}
                  onChange={(id, patch) => setLegs((l) => applyDefaults(l.map((x) => (x.id === id ? { ...x, ...patch } : x)), multiKind))}
                  onMove={(from, to) => setLegs((l) => applyDefaults(moveLeg(l, from, to), multiKind))}
                  onRemove={(id) => setLegs((l) => applyDefaults(l.filter((x) => x.id !== id), multiKind))}
                />
              )}
              {routeMode === 'meer' && legs.length === 1 && <p className="muted mt-2 text-sm">Voeg minstens nog één bestand toe.</p>}
              <div className="fld mb-0 mt-4">
                <label htmlFor="trim">Privacyzone: start en einde inkorten</label>
                <select id="trim" value={trimM} onChange={(e) => setTrimM(Number(e.target.value))} disabled={route.demo}>
                  {TRIM_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? 'Niet inkorten' : `${m} m`}
                    </option>
                  ))}
                </select>
                <small>
                  {routeMode === 'meer'
                    ? `Standaard alleen aan het begin van het eerste en het einde van het laatste ${multiKind === 'onderdelen' ? 'onderdeel' : 'etappe'}. Per bestand aan te passen.`
                    : 'Zo staat je thuisadres niet op de poster. Het bolletje "Start" staat waar de ingekorte route begint.'}{' '}
                  Je cijfers blijven die van de volledige route.
                </small>
                {route.error && <small className="err">{route.error}</small>}
              </div>
            </section>

            <section className="blk" aria-labelledby="h-stijl" data-stap="stijl">
              {heading('stijl')}
              {chooseCollection && (
                <Chips
                  label="Collectie"
                  testId="collectie"
                  value={collection}
                  onChange={setCollection}
                  items={[
                    { v: 'zone2', label: 'Zone 2: je route op de kaart' },
                    { v: 'zone3', label: 'Zone 3: hoogtelijnen' },
                  ]}
                />
              )}
              <div className={chooseCollection ? 'mt-4' : ''}>
                {zone3On ? (
                  zone3Blocked ? (
                    <div role="alert" className="concept-mark grid gap-2" data-testid="geen-hoogte">
                      <p className="m-0">
                        {routeMode === 'meer' ? 'Je bestanden bevatten' : 'Dit bestand bevat'} geen hoogtegegevens. Zone 3 tekent het hoogteprofiel, dus dat lukt hier
                        niet. Zone 2 werkt wel met je route.
                      </p>
                      <button type="button" className="btn btn-alt btn-sm justify-self-start" onClick={() => setCollection('zone2')}>
                        Kies Zone 2
                      </button>
                    </div>
                  ) : (
                    <Zone3Controls value={zone3} onChange={setZone3} flat={!route.demo && isFlatRoute(facts)} />
                  )
                ) : (
                  <>
                    <div className="lab mb-2">Stijl</div>
                    <Chips
                      label="Stijl"
                      value={options.style}
                      onChange={(v) => setOpt('style', v)}
                      items={POSTER_STYLES.map((s) => ({ v: s, label: STYLE_INFO[s].label, swatch: PALETTES[s].paper }))}
                    />
                  </>
                )}
              </div>
              <div className="lab mb-2 mt-4">Lettertype</div>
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
              {show.texture && (
                <>
                  <div className="lab mb-2 mt-4">Kaartachtergrond</div>
                  <Chips
                    label="Kaartachtergrond"
                    value={options.texture}
                    onChange={(v) => setOpt('texture', v)}
                    items={[{ v: 'auto', label: 'Bij de stijl' }, { v: 'punten', label: 'Puntjes' }, { v: 'lijnen', label: 'Hoogtelijnen' }, { v: 'raster', label: 'Raster' }, { v: 'leeg', label: 'Leeg' }]}
                  />
                </>
              )}
            </section>

            <section className="blk blk-hl" aria-labelledby="h-verhaal" data-stap="verhaal">
              {heading('verhaal')}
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
                  value={story}
                  onChange={(e) => {
                    setText('story', e.target.value);
                    setStorySource('klant');
                  }}
                />
                <small>
                  {story.length}/{MAX_STORY_LENGTH} tekens. Pas elk woord aan zoals jij wil.
                </small>
                {fit.shortened.story !== 'nee' && (
                  <small data-testid="verhaal-ingekort">
                    {fit.shortened.story === 'ingekort' ? 'Niet het hele verhaal past: de laatste zinnen staan niet op de poster.' : 'Het verhaal past niet meer op de poster. Kort je andere teksten in om het terug te krijgen.'}
                  </small>
                )}
              </div>
              <Toggle label="Verhaal op de poster tonen" checked={options.showStory} onChange={(v) => setOpt('showStory', v)} />
            </section>

            <section className="blk" aria-labelledby="h-teksten" data-stap="teksten">
              {heading('teksten')}
              <TextField id="title" label="Titel" max={40} value={texts.title} onChange={(v) => setText('title', v)} />
              <TextField id="sub" label="Datum en plaats" max={70} value={texts.sub} onChange={(v) => setText('sub', v)} placeholder="Bv. Zondag 15 maart 2026 · Gent" />
              <TextField id="name" label="Naam van de sporter" max={40} value={texts.name} onChange={(v) => setText('name', v)} placeholder="Bv. Lotte" />
              <TextField id="msg" label="Persoonlijke boodschap" max={90} value={texts.msg} onChange={(v) => setText('msg', v)} placeholder="Bv. Op naar de volgende!" hint="Handig als de poster een cadeau is." />
              <div className="lab">Cijfers op de poster</div>
              <div className="grid grid-cols-2 gap-x-3" role="group" aria-label="Cijfers op de poster">
                <Toggle label="Afstand" checked={options.showDist} onChange={(v) => setOpt('showDist', v)} />
                <Toggle label="Tijd" checked={options.showTime} onChange={(v) => setOpt('showTime', v)} />
                {show.pace && <Toggle label="Tempo of snelheid" checked={options.showPace} onChange={(v) => setOpt('showPace', v)} />}
                <Toggle label="Hoogtemeters" checked={options.showGain} onChange={(v) => setOpt('showGain', v)} />
              </div>
            </section>

            {step('kaart') && (
              <section className="blk" aria-labelledby="h-kaart" data-stap="kaart">
                {heading('kaart')}
                <div className="grid gap-4">
                  {show.colour && (
                    <div>
                      <div className="lab mb-2">Kleur van de route</div>
                      <Chips label="Kleur van de route" value={options.colour} onChange={(v) => setOpt('colour', v)} items={[{ v: 'tempo', label: 'Volgens tempo' }, { v: 'hoogte', label: 'Volgens hoogte' }, { v: 'effen', label: 'Eén kleur' }]} />
                    </div>
                  )}
                  {show.width && (
                    <div>
                      <div className="lab mb-2">Lijndikte</div>
                      <Chips label="Lijndikte" value={options.width} onChange={(v) => setOpt('width', v)} items={[{ v: 'fijn', label: 'Fijn' }, { v: 'normaal', label: 'Normaal' }, { v: 'dik', label: 'Dik' }]} />
                    </div>
                  )}
                  {show.marks && (
                    <div>
                      <div className="lab">Op de route</div>
                      <Toggle label={route.multi ? `Nummers bij de start van elk${multiKind === 'onderdelen' ? ' onderdeel' : 'e etappe'}` : route.sport === 'wandelen' ? 'Markeringen: start en zwaarste km' : 'Markeringen: start, snelste en zwaarste km'} checked={options.marks} onChange={(v) => setOpt('marks', v)} />
                      {show.kms && <Toggle label="Kilometermarkers" checked={options.kms} onChange={(v) => setOpt('kms', v)} />}
                      {show.profile && <Toggle label="Hoogteprofiel" checked={options.profile} onChange={(v) => setOpt('profile', v)} />}
                    </div>
                  )}
                  {show.titlePos && (
                    <div>
                      <div className="lab mb-2">Plaats van de titel</div>
                      <Chips label="Plaats van de titel" value={options.titlePos} onChange={(v) => setOpt('titlePos', v)} items={[{ v: 'boven', label: 'Bovenaan' }, { v: 'onder', label: 'Onder de kaart' }]} />
                    </div>
                  )}
                </div>
              </section>
            )}

            <section className="blk" aria-labelledby="h-formaat" data-stap="formaat">
              {heading('formaat')}
              <div className="lab mb-2">Formaat</div>
              <Chips
                label="Formaat"
                value={product.format}
                onChange={(v) => setProduct((p) => ({ ...p, format: v }))}
                items={[
                  ...(Object.keys(FORMATS) as Format[]).map((f) => ({ v: f, label: FORMATS[f].label })),
                  // Hidden while the digital version has no price (price brief 14 December 2026: no "prijs volgt").
                  ...(PRICES.digital === null ? [] : [{ v: 'digitaal' as const, label: 'Digitaal' }]),
                ]}
              />
              <div className="lab mb-2 mt-4">Richting</div>
              <Chips
                label="Richting"
                testId="richting"
                value={orientation}
                onChange={setOrientation}
                items={[
                  { v: 'staand', label: 'Staand' },
                  { v: 'liggend', label: 'Liggend' },
                ]}
              />
              {physical && (
                <>
                  <div className="lab mb-2 mt-4">Lijst</div>
                  <Chips
                    label="Lijst"
                    value={product.frame}
                    onChange={(v) => setProduct((p) => ({ ...p, frame: v }))}
                    items={(Object.keys(FRAMES) as Frame[]).map((f) => ({ v: f, label: FRAME_LABELS[f], swatch: FRAMES[f].colour ?? undefined }))}
                  />
                  {!zone3On && (
                    <p className="muted mb-0 mt-2 text-[13px]" data-testid="lijst-meerprijs">
                      Een lijst kost {frameSurchargeText(product.format as Format)} bij {FORMATS[product.format as Format].label}.
                      {product.format === '50x70' && product.frame !== 'geen' && <> Groot formaat, klaar om op te hangen.</>}
                    </p>
                  )}
                  <div className="lab mb-2 mt-4">Papier</div>
                  <Chips
                    label="Papier"
                    value={product.paper}
                    onChange={(v) => setProduct((p) => ({ ...p, paper: v }))}
                    items={[
                      { v: 'mat', label: 'Mat' },
                      { v: 'zijdeglans', label: PRICES.zijdeglansSurcharge > 0 ? `Zijdeglans (+${formatEuro(PRICES.zijdeglansSurcharge)})` : 'Zijdeglans' },
                    ]}
                  />
                </>
              )}
            </section>

            {orderStop && <OrderStopNotice message={orderStop} />}
            <div className="sticky bottom-[env(safe-area-inset-bottom)] flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-rule bg-card px-5 py-4 shadow-[0_-8px_24px_rgba(22,33,58,.06)]">
              <div>
                <b className="whitespace-nowrap font-titel text-4xl leading-none" data-testid="prijs">
                  {priceCents === null ? 'Prijs volgt' : formatEuro(priceCents)}
                </b>
                <small className="muted block text-[13px]">
                  {priceCents === null && physical
                    ? `${zone3On ? 'Zone 3' : 'Een poster'}${routeMode === 'meer' ? ' met meerdere routes' : ''}: ontwerpen kan al`
                    : (etalage ? 'voorlopige prijs, ' : '') + (physical ? 'incl. btw, verzending inbegrepen naar België en Nederland' : 'om zelf te printen')}
                </small>
                {/* Small screens: the poster scrolls out of view while you adjust it; one tap brings it back (phase 12). */}
                <button
                  type="button"
                  className="btn btn-alt btn-sm mt-2 lg:hidden"
                  data-testid="bekijk-poster"
                  onClick={() => previewRef.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                >
                  Bekijk poster
                </button>
              </div>
              <div className="grid justify-items-end gap-1">
                {priceCents === null && physical ? (
                  <small className="muted max-w-[32ch] text-right text-[13px]" data-testid="prijs-volgt-uitleg">
                    Bestellen kan zodra de prijs bekend is.
                  </small>
                ) : (
                  <>
                    <button className="btn" type="button" onClick={order} disabled={!canOrder}>
                      {etalage ? 'Bestellen kan binnenkort' : 'Bestellen'}
                    </button>
                    {tooMuch ? (
                      <small className="err max-w-[32ch] text-right" data-testid="past-niet-knop">
                        Je poster past niet. Kort je teksten in.
                      </small>
                    ) : etalage ? (
                      <small className="muted max-w-[32ch] text-right text-[13px]" data-testid="etalage-uitleg">
                        Dit is een testversie: ontwerpen kan al, bestellen nog niet.
                      </small>
                    ) : sportMissing ? (
                      <small className="muted text-[13px]" data-testid="kies-sport">
                        Kies eerst je sport, bij stap 1.
                      </small>
                    ) : (
                      !ownRoute && <small className="muted text-[13px]">{routeMode === 'meer' ? 'Upload eerst je eigen bestanden.' : 'Upload eerst je eigen route.'}</small>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
