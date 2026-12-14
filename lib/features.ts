/**
 * Product switches. Deliberately constants in code, not environment variables: they are product choices, not settings
 * per environment, so a change goes through Git and review.
 *
 * ZONE3_ENABLED (phase 11b, decision Martijn 14 December 2026): Zone 3 is parked. Its code and tests stay, but nothing
 * of it is visible or usable for visitors: no page, menu item, collection choice or order. To bring it back: set this to
 * `true`, run all tests, and check docs/beslissingen.md ("Zone 3 geparkeerd") for what else to look at.
 */
export const ZONE3_ENABLED = false;
