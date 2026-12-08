export type NavSection = 'ranch' | 'inventory' | 'stable' | 'codex';

export type StableSubView = 'roster' | 'collection';

export const DEFAULT_NAV_SECTION: NavSection = 'ranch';

export interface PrimaryNavItem {
  id: NavSection;
  label: string;
  ariaLabel: string;
}

export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  {
    id: 'ranch',
    label: 'Ranch',
    ariaLabel: 'Ranch section',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    ariaLabel: 'Inventory section',
  },
  {
    id: 'stable',
    label: 'Stable',
    ariaLabel: 'Stable section',
  },
  {
    id: 'codex',
    label: 'Codex',
    ariaLabel: 'Codex section',
  },
];

export function isNavSection(value: unknown): value is NavSection {
  return (
    value === 'ranch' ||
    value === 'inventory' ||
    value === 'stable' ||
    value === 'codex'
  );
}

export function resolveNextNavSection(
  current: NavSection,
  requested: unknown
): NavSection {
  if (isNavSection(requested)) {
    return requested;
  }
  return isNavSection(current) ? current : DEFAULT_NAV_SECTION;
}

export function getNavigationResetState(): {
  activeSection: NavSection;
  stableSubView: StableSubView;
} {
  return {
    activeSection: DEFAULT_NAV_SECTION,
    stableSubView: 'roster',
  };
}
