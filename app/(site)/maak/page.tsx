import type { Metadata } from 'next';
import { Editor } from '@/components/editor/Editor';
import { publicSettings } from '@/lib/settings/public';
import { orderStopMessage } from '@/lib/settings/schema';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = {
  title: 'Maak je poster',
  description: 'Upload je GPX- of FIT-bestand, kies een stijl en lees je verhaal na. Je bestand blijft in je browser.',
};

export default async function MaakPage() {
  const { bestelstop } = await publicSettings();
  return <Editor orderStop={bestelstop.enabled ? orderStopMessage(bestelstop) : null} etalage={isEtalage()} />;
}
