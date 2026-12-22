import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import { Editor } from '@/components/editor/Editor';
import { publicSettings } from '@/lib/settings/public';
import { orderStopMessage } from '@/lib/settings/schema';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = pageMetadata('/maak');

export default async function MaakPage() {
  const { bestelstop } = await publicSettings();
  return <Editor orderStop={bestelstop.enabled ? orderStopMessage(bestelstop) : null} etalage={isEtalage()} />;
}
