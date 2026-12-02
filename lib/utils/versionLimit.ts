/**
 * A job, an assessment and an AI interview each have at most 5 versions
 * (v1–v5). Version filter dropdowns offer only that range, so a stray value in
 * the data (or in a server options list) never shows up as v6, v7 …
 */
export const MAX_ENTITY_VERSIONS = 5;

/** True for a version number the product can have: 1 – MAX_ENTITY_VERSIONS. */
export function isAllowedVersion(value: unknown): boolean {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_ENTITY_VERSIONS;
}
