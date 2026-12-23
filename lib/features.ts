/**
 * Product switches. Deliberately constants in code, not environment variables: they are product choices, not settings
 * per environment, so a change goes through Git and review.
 *
 * ZONE3_ENABLED (phase 11b, decision Martijn 14 December 2026): Zone 3 is parked. Its code and tests stay, but nothing
 * of it is visible or usable for visitors: no page, menu item, collection choice or order. To bring it back: set this to
 * `true`, run all tests, and check docs/beslissingen.md ("Zone 3 geparkeerd") for what else to look at.
 */
export const ZONE3_ENABLED = false;

/**
 * SEARCH_ENGINES_ALLOWED (phase 16, soft launch): `noindex` stays on every page, also with SHOP_MODE=live, while testers
 * order on the public site. Set this to `true` for the real launch (docs/lancering.md, "Live").
 */
export const SEARCH_ENGINES_ALLOWED: boolean = false;

/**
 * HOME_HERO (23 December 2026): the top of the homepage. 'klassiek' = the text block and the poster between two mood photos,
 * exactly as before; 'scene' = a photo of a room in the light of the visitor's own hour, with a poster whose route replays.
 * A test on the preview: Martijn decides which one goes live.
 */
export const HOME_HERO: 'klassiek' | 'scene' = 'scene' as 'klassiek' | 'scene';
