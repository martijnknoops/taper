import type { Metadata } from 'next';
import { Editor } from '@/components/editor/Editor';

export const metadata: Metadata = {
  title: 'Maak je poster',
  description: 'Upload je GPX- of FIT-bestand, kies een stijl en lees je verhaal na. Je bestand blijft in je browser.',
};

export default function MaakPage() {
  return <Editor />;
}
