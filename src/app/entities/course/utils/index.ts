export {
  buildScenarioDifficultyMap,
  collectCourseScenarioIds,
  filterScenarioIdsByDifficulty,
  isOpenPracticeCourse,
  resolveCoursePracticeSettings,
  resolveScenarioDifficulty,
  scenarioCardIds,
} from './course-practice.utils';
export {
  collectCourseBundle,
  validateCourseBundle,
  validateCourseBundleV4,
} from './course-bundle.utils';
export { importCourseBundleV4 } from './course-bundle-v4-import';
export type {
  CourseBundleV4ImportOptions,
  CourseBundleV4ImportResult,
} from './course-bundle-v4-import';
export type {
  CardNodeV4,
  CourseBundle,
  CourseBundleValidation,
  CourseBundleError,
  CourseBundleV1,
  CourseBundleV4,
  CourseBundleTyped,
  CourseNodeV4,
  ExternalReferenceV4,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioCardSourceV4,
  ScenarioNodeV4,
  ProgramBundle,
  LessonBundle,
  ScenarioBundle,
  CardBundle,
} from './course-bundle.types';
export {
  COURSE_IDEA_MAX_LENGTH,
  emptyCourseAuthoring,
  isCourseAuthoringStatus,
  normalizeCourseAuthoring,
  courseAuthoringWithIdea,
  sameCourseAuthoring,
} from './course-authoring.utils';
export {
  appendScenarioToLessonPayload,
  courseWithProgramsToWritePayload,
  removeScenarioFromLessonPayload,
} from './course-write-payload.utils';
export {
  normalizeStoredCourse,
  normalizeStoredLesson,
  mergeStoredCourse,
  mergeStoredLesson,
  normalizeStoredCourseCatalog,
  cloneCourseCatalog,
} from './course-catalog-state';
export type { CourseCatalogState } from './course-catalog-state';
