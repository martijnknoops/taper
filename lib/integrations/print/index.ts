import { env, type PrintPartner } from '@/lib/env';
import type { OrderStatus } from '@/lib/orders/status';
import { PRINTER_INFO } from '@/lib/printer-info';
import { mapGelatoStatus, quoteMethods, type ShipmentMethod } from './gelato-body';
import { createGelatoPrint } from './live';
import { mockPrintProvider } from './mock';
import { createPrintumoPrint, mockPrintumoProvider } from './printumo';
import { mapPrintumoStatus } from './printumo-body';
import type { PrintProvider } from './types';

export type { PrintProvider, PrintOrderInput, PrintCall, PrintItem, QuoteInput } from './types';

export const PARTNER_NAMES: Record<PrintPartner, string> = { gelato: PRINTER_INFO.gelato.name, printumo: PRINTER_INFO.printumo.name };

/** The printer new orders go to (PRINT_PARTNER). */
export function printProvider(): PrintProvider {
  return printProviderFor(env().printPartner);
}

/** A given printer, e.g. the one an existing order was sent to, also when another one is active now. */
export function printProviderFor(partner: PrintPartner): PrintProvider {
  const e = env();
  const mode = e.printModes[partner];
  if (partner === 'printumo') return mode !== 'mock' && e.PRINTUMO_API_KEY ? createPrintumoPrint(e.PRINTUMO_API_KEY, mode) : mockPrintumoProvider;
  return mode !== 'mock' && e.GELATO_API_KEY ? createGelatoPrint(e.GELATO_API_KEY, mode) : mockPrintProvider;
}

/** print_jobs.partner is free text in the database. */
export function asPartner(v: string): PrintPartner {
  return v === 'printumo' ? 'printumo' : 'gelato';
}

export function mapPrinterStatus(partner: PrintPartner, status: string): OrderStatus | null {
  return partner === 'printumo' ? mapPrintumoStatus(status) : mapGelatoStatus(status);
}

/** Shipping methods with delivery dates. Printumo gives none, so the general delivery time is shown. */
export function shipmentMethods(partner: PrintPartner, response: unknown): ShipmentMethod[] {
  return partner === 'printumo' ? [] : quoteMethods(response);
}
