import type { Orientation } from '@/lib/poster/types';

/**
 * Which steps and options the editor shows (phase 13: "Meer opties" is gone, every option sits in a step that is
 * always open). The hiding rules are the old ones: Zone 3 has no map options, several routes have no colouring by
 * pace, no km markers, no elevation profile and no pace; landscape has no title position. A step that ends up empty is
 * hidden and the numbers after it move up.
 */
export interface StepContext {
  zone3On: boolean;
  multi: boolean;
  orientation: Orientation;
  chooseCollection: boolean;
}

export type StepId = 'route' | 'stijl' | 'verhaal' | 'teksten' | 'kaart' | 'formaat';

export interface Step {
  id: StepId;
  number: number;
  title: string;
  /** One line under the heading. */
  hint: string;
}

export function visibleOptions({ zone3On, multi, orientation }: StepContext) {
  return {
    texture: !zone3On,
    colour: !zone3On && !multi,
    width: !zone3On,
    marks: !zone3On,
    kms: !zone3On && !multi,
    profile: !zone3On && !multi,
    titlePos: !zone3On && orientation === 'staand',
    pace: !multi,
  };
}

export function editorSteps(ctx: StepContext): Step[] {
  const o = visibleOptions(ctx);
  const kaart = o.colour || o.width || o.marks || o.kms || o.profile || o.titlePos;
  const all: (Omit<Step, 'number'> & { show: boolean })[] = [
    { id: 'route', title: 'Je route', hint: 'Je GPX- of FIT-bestand, of probeer het eerst met de voorbeeldrit.', show: true },
    {
      id: 'stijl',
      title: ctx.chooseCollection ? 'Collectie en stijl' : 'Stijl',
      hint: ctx.zone3On ? 'De vorm van je poster en het lettertype.' : 'Kleuren, lettertype en de achtergrond van de kaart.',
      show: true,
    },
    { id: 'verhaal', title: 'Je verhaal', hint: 'Het hart van je poster: een paar zinnen over hoe het ging.', show: true },
    { id: 'teksten', title: 'Teksten', hint: 'Titel, datum, naam, boodschap en de cijfers op je poster.', show: true },
    { id: 'kaart', title: 'Kaart en route', hint: 'Hoe je route getekend wordt en wat erbij staat.', show: kaart },
    { id: 'formaat', title: 'Formaat en afwerking', hint: 'Formaat, richting, lijst en papier. De prijs staat onderaan.', show: true },
  ];
  return all.filter((s) => s.show).map((s, i) => ({ id: s.id, number: i + 1, title: s.title, hint: s.hint }));
}
