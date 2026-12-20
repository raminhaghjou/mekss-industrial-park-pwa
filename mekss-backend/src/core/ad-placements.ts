/**
 * Where a super-admin banner can appear. DASHBOARD is the original carousel; the ASSEMBLY_* slots
 * are advertising places in the general-assemblies (voting) section, switched on and off in
 * Settings → تبلیغات.
 */
export const AD_PLACEMENTS = ['DASHBOARD', 'ASSEMBLY_LIST', 'ASSEMBLY_PAGE', 'ASSEMBLY_HALL'] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];
export const ASSEMBLY_AD_SLOTS = ['ASSEMBLY_LIST', 'ASSEMBLY_PAGE', 'ASSEMBLY_HALL'] as const;
export type AssemblyAdSlot = (typeof ASSEMBLY_AD_SLOTS)[number];

export const isAssemblyAdSlot = (value: unknown): value is AssemblyAdSlot =>
  typeof value === 'string' && (ASSEMBLY_AD_SLOTS as readonly string[]).includes(value);

/** Distinct, known placements; an empty or missing list means the dashboard (the old behaviour). */
export const normalizePlacements = (value: unknown): AdPlacement[] => {
  if (!Array.isArray(value)) return ['DASHBOARD'];
  const known = [...new Set(value.filter((item): item is AdPlacement => (AD_PLACEMENTS as readonly string[]).includes(item)))];
  return known.length ? known : ['DASHBOARD'];
};
