// ===== Repositories =====
export { ContentSeedRepository } from './content-seed.repository';

// ===== Persistence (IndexedDB) =====
export {
  loadContentSeedSnapshot,
  saveContentSeedSnapshot,
  clearContentSeedSnapshot,
  type ContentSeedSnapshot,
} from './content-seed.idb';

// ===== Types =====
export type {
  ContentManifest,
  ScenariosSeedFixture,
  CoursesSeedFixture,
  CardsSeedFixture,
} from './content-seed.types';

// ===== Utils =====
export { getCardSeedCache } from './content-seed.cache';
export {
  seedTestContentCache,
  getTestDefaultCourseCatalog,
  getTestDefaultScenarios,
  getTestZhCourseCatalog,
  getTestZhScenarios,
  getTestPerlCourseCatalog,
  getTestDemoCourseWithLessons,
} from './content-seed.test-utils';

// ===== Legacy ID Migration =====
export { LEGACY_SEED_ID_MAP } from './legacy-seed-id-map';
export { migrateLegacySeedIds } from './legacy-seed-id-migration';
