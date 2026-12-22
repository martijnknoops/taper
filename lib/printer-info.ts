import { env, type PrintPartner } from '@/lib/env';

/**
 * THE ONLY PLACE with what the site says about a printer: name, paper, frame and print file. /formaten, the FAQ, the short
 * facts, the structured data and the privacy page read it, always for the printer that is active on this deployment
 * (production: Gelato). Server only: client components get what they need as a prop.
 *
 * Printumo, only what its own pages say (read on 22 December 2026 through a search engine, printumo.com is not reachable
 * from this container): 230 gsm matte fine art paper in Europe, wooden frames with plexiglass made in Italy, and clips on
 * the back "making it easy to mount the print in the frame yourself". So no "ready to hang" for Printumo.
 * https://printumo.com/product/fine-art-paper-print
 */
export interface PrinterInfo {
  name: string;
  /** Fits after "op", e.g. "Elke poster wordt gedrukt op …". */
  paper: string;
  /** Fits after "een houten lijst". */
  frame: string;
  /** The framed poster arrives ready to hang (Gelato's Ready-to-hang products). false = not confirmed. */
  readyToHang: boolean;
  /** Gelato gets a vector PDF with bleed, Printumo an image at 300 dpi without bleed (lib/print/service.ts). */
  printFile: 'vector' | 'image';
  /** The printer returns an expected delivery period per address. */
  quotesDelivery: boolean;
}

export const PRINTER_INFO: Record<PrintPartner, PrinterInfo> = {
  gelato: {
    name: 'Gelato',
    paper: 'mat Premium-papier van 200 g/m²',
    frame: 'met plexiglas, klaar om op te hangen',
    readyToHang: true,
    printFile: 'vector',
    quotesDelivery: true,
  },
  printumo: {
    name: 'Printumo',
    paper: '230 g/m² mat fine-art papier',
    frame: 'met plexiglas, gemaakt in Italië',
    readyToHang: false,
    printFile: 'image',
    quotesDelivery: false,
  },
};

/** The printer of this deployment. */
export const activePrinter = (): PrinterInfo => PRINTER_INFO[env().printPartner];

/** Shown with 50 × 70 in a frame. */
export const largeFormatText = (readyToHang: boolean) => (readyToHang ? 'Groot formaat, klaar om op te hangen.' : 'Groot formaat.');
