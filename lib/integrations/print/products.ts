import type { Format, Frame, Paper } from '@/lib/pricing';

/**
 * Gelato product UIDs per combination. Principle (Martijn, 15 December 2026): everywhere the same Premium paper of
 * 200 gsm, matte or semi-glossy.
 * Which Gelato product each key means (price brief 14 December 2026, docs/opdrachten/prijzen-2026-12-14.md), so the
 * UIDs can be picked correctly on /beheer/drukker ("Drukker: productcodes"):
 * - `…-mat-geen-lijst`:        "Premium Matte Paper Poster"                      (200 gsm, 200-gsm-80lb-uncoated)
 * - `…-zijdeglans-geen-lijst`: "Premium Semi-Glossy Paper Poster"                (200 gsm, 200-gsm-80lb-coated-silk)
 * - `…-mat-<kleur>`:           "Premium Matte Paper Wooden Framed Poster"        (paper 200-gsm-uncoated)
 * - `…-zijdeglans-<kleur>`:    "Premium Semi-Glossy Paper Wooden Framed Poster"  (paper 200-gsm-coated-silk)
 * - framed always assembly Ready-to-hang = Gelato catalogue `mounted-framed-posters`, family
 *   `frame_and_poster_mounted_product_…`, wooden frame 12 × 22 mm, plexiglass
 * - frame colours: zwart = Black (`black`), wit = White (`white`), eik = Wood (`natural-wood`, NOT "Dark wood"; shown
 *   to customers as "naturel hout")
 * - portrait and landscape: the existing keys (landscape ends in `-liggend`, see below)
 * Zijdeglans with a frame is sold, at the same price as mat with a frame (lib/pricing.ts). Do not change UIDs that are
 * already filled in.
 *
 * The 8 unframed UIDs were supplied by Martijn on 15 December 2026. Of the 24 framed UIDs, only 30x40-mat-zwart and
 * 30x40-mat-eik (portrait) were confirmed on the preview (16 December 2026, "Code handmatig controleren", prices equal
 * to Gelato's Ready-to-hang CSV). The other 22 are COMPOSED from the same pattern and must be confirmed with
 * "Ingevulde codes controleren" on /beheer/drukker (exists, ProductStatus activated, price vs reference) before launch.
 *
 * Zone 2 and Zone 3 use the same posters, so they share these keys (phase 11). Landscape keys end in `-liggend`;
 * Gelato uses a separate UID for landscape (suffix _hor instead of _ver). The print file itself is already landscape
 * (lib/print/pdf.ts).
 */
type Orientation = 'staand' | 'liggend';
type PortraitKey = `${Format}-${Paper}-${'geen-lijst' | 'zwart' | 'eik' | 'wit'}`;
export type ProductKey = PortraitKey | `${PortraitKey}-liggend`;

export function productKey(format: Format, paper: Paper, frame: Frame, orientation: Orientation = 'staand'): ProductKey {
  const f = frame === 'geen' ? 'geen-lijst' : frame === 'eiken' ? 'eik' : frame;
  const key = `${format}-${paper}-${f}` as PortraitKey;
  return orientation === 'liggend' ? `${key}-liggend` : key;
}

export const GELATO_PRODUCT_UIDS: Record<ProductKey, string> = {
  '30x40-mat-geen-lijst': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_ver',
  // Confirmed by Martijn on the preview (16 December 2026).
  '30x40-mat-zwart':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  // Confirmed by Martijn on the preview (16 December 2026).
  '30x40-mat-eik':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  '30x40-mat-wit':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  '30x40-zijdeglans-geen-lijst': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-coated-silk_4-0_ver',
  '30x40-zijdeglans-zwart':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '30x40-zijdeglans-eik':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '30x40-zijdeglans-wit':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '50x70-mat-geen-lijst': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_ver',
  '50x70-mat-zwart':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  '50x70-mat-eik':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  '50x70-mat-wit':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
  '50x70-zijdeglans-geen-lijst': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-coated-silk_4-0_ver',
  '50x70-zijdeglans-zwart':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '50x70-zijdeglans-eik':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '50x70-zijdeglans-wit':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_ver',
  '30x40-mat-geen-lijst-liggend': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_hor',
  '30x40-mat-zwart-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '30x40-mat-eik-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '30x40-mat-wit-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '30x40-zijdeglans-geen-lijst-liggend': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-coated-silk_4-0_hor',
  '30x40-zijdeglans-zwart-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
  '30x40-zijdeglans-eik-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
  '30x40-zijdeglans-wit-liggend':
    'frame_and_poster_mounted_product_frs_300x400-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
  '50x70-mat-geen-lijst-liggend': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_hor',
  '50x70-mat-zwart-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '50x70-mat-eik-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '50x70-mat-wit-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_hor',
  '50x70-zijdeglans-geen-lijst-liggend': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-coated-silk_4-0_hor',
  '50x70-zijdeglans-zwart-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
  '50x70-zijdeglans-eik-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_natural-wood_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
  '50x70-zijdeglans-wit-liggend':
    'frame_and_poster_mounted_product_frs_500x700-mm_frc_white_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_500x700-mm_pt_200-gsm-coated-silk_cl_4-0_ct_none_prt_none_hor',
};

export function productUid(key: ProductKey): string | null {
  const v = GELATO_PRODUCT_UIDS[key];
  return v && v !== 'TODO' ? v : null;
}

/**
 * Reference purchase prices (Gelato product price, excluding shipping, for delivery in Belgium, in euro cent), as given
 * by Martijn on 15 and 16 December 2026 (framed: Ready-to-hang). ONLY used to compare with Gelato's own price lookup on
 * /beheer/drukker; these are not selling prices (those live only in lib/pricing.ts). Landscape costs the same as portrait.
 */
export const GELATO_REFERENCE_COST_BE_CENTS: Record<PortraitKey, number> = {
  '30x40-mat-geen-lijst': 1231,
  '50x70-mat-geen-lijst': 1602,
  '30x40-zijdeglans-geen-lijst': 1172,
  '50x70-zijdeglans-geen-lijst': 1527,
  '30x40-mat-zwart': 3161,
  '30x40-mat-wit': 3161,
  '30x40-mat-eik': 3326,
  '50x70-mat-zwart': 5917,
  '50x70-mat-wit': 5917,
  '50x70-mat-eik': 6315,
  '30x40-zijdeglans-zwart': 3102,
  '30x40-zijdeglans-wit': 3102,
  '30x40-zijdeglans-eik': 3267,
  '50x70-zijdeglans-zwart': 5845,
  '50x70-zijdeglans-wit': 5845,
  '50x70-zijdeglans-eik': 6244,
};

export function referenceCostCents(key: ProductKey): number {
  return GELATO_REFERENCE_COST_BE_CENTS[key.replace(/-liggend$/, '') as PortraitKey];
}
