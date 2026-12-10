/** Shown as long as SHOP_MODE is not live (lib/env.ts). */
export function TestBanner() {
  return (
    <div role="note" data-testid="testbanner" className="bg-inkt-vast px-4 py-[7px] text-center text-sm text-white">
      Testversie: er wordt nog niets verkocht. Prijzen zijn voorlopig.
    </div>
  );
}
