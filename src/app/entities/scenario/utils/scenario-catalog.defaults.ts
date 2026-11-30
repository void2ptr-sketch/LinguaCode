import type { LanguagePair } from '../../language-pair/model/language-pair.types';
import type { Scenario } from '../model';

import { getScenarioSeedCache } from '../../content-seed/content-seed.cache';
import { LEGACY_SEED_ID_MAP } from '../../content-seed/legacy-seed-id-map';
import { isObsoleteRadicalsCatalogItem } from '../../chinese/lib/tones/radicals-course.defaults';
import { migrateUserContentOverlayIfNeeded } from '../../user/overlay/user-content-overlay.migration';
import { resolveScenarios } from '../../user/overlay/user-content-overlay.resolver';
import { readUserContentOverlay } from '../../user/overlay/user-content-overlay.storage';

/**
 * Default Russian-to-Chinese language pair used across the scenarios catalog.
 */
export const RU_ZH_LANGUAGE_PAIR: LanguagePair = {
  known: 'ru',
  learning: 'zh',
};

/**
 * Returns the full set of default scenarios, including seeded and user-overridden scenarios.
 * Applies content overlay migration before resolving the final list.
 */
export function getDefaultScenarios(): readonly Scenario[] {
  migrateUserContentOverlayIfNeeded();
  return resolveScenarios(getScenarioSeedCache(), readUserContentOverlay());
}

/** @deprecated Use getDefaultScenarios() after content seed preload. */
export const DEFAULT_SCENARIOS: readonly Scenario[] = [];

export function mergeScenariosWithDefaults(
  stored: readonly Scenario[],
  defaults: readonly Scenario[] = getDefaultScenarios(),
): Scenario[] {
  const byId = new Map<string, Scenario>();

  for (const scenario of defaults) {
    byId.set(scenario.id, scenario);
  }

  for (const scenario of stored) {
    if (isObsoleteRadicalsCatalogItem(scenario.id)) {
      continue;
    }

    const id = LEGACY_SEED_ID_MAP[scenario.id] ?? scenario.id;
    const defaultScenario = byId.get(id);
    byId.set(id, mergeStoredScenario({ ...scenario, id }, defaultScenario));
  }

  return [...byId.values()];
}

function mergeStoredScenario(stored: Scenario, defaultScenario?: Scenario): Scenario {
  if (!defaultScenario) {
    return stored;
  }

  return {
    ...defaultScenario,
    ...stored,
    languagePair: defaultScenario.languagePair,
    cardSource: defaultScenario.cardSource,
  };
}
