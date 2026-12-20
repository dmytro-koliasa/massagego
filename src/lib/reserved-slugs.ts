/**
 * Slugs that must never be given to a masseur (#235).
 *
 * The public profile is `/masseur/<slug>`, next to the cabinet pages under the
 * same folder. A static page wins over the dynamic `[slug]` segment, so a
 * masseur with the slug of a page would get a public link that opens that
 * page instead. `tests/unit/reserved-slugs.test.ts` reads the folders under
 * `src/app/(portal)/masseur/` and fails when a page is added without being
 * listed here.
 *
 * When adding a page under `/masseur`: add its folder name here, check the
 * `User.slug` column for that value and migrate any clash.
 */
export const RESERVED_SLUGS: readonly string[] = [
  "login",
  "dashboard",
  "notifications",
  "preview",
];

export function isReservedSlug(slug: string) {
  return RESERVED_SLUGS.includes(slug);
}
