// Barrel exports for all card-select page components

// ===== Components =====
export { CoursePickerSectionComponent } from './course-picker-section/course-picker-section.component';
export { LessonPickerSectionComponent } from './lesson-picker-section/lesson-picker-section.component';
export { ScenarioPickerSectionComponent } from './scenario-picker-section/scenario-picker-section.component';
export { LearningZoneComponent } from './learning-zone/learning-zone.component';
export {
  MotivationalCompletionDialogComponent,
  MotivationalCompletionDialogService,
} from './motivational-completion-dialog';

// ===== Existing components (keep for backward compatibility) =====
export {
  PracticeSessionBarComponent,
  type PracticeSessionSegment,
} from './practice-session-bar/practice-session-bar.component';
export {
  PracticeStepperComponent,
  type PracticeStepState,
} from './practice-stepper/practice-stepper.component';
