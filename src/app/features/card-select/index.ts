// Barrel exports for card-select feature

// ===== Components =====
export { CoursePickerSectionComponent } from './components/course-picker-section/course-picker-section.component';
export { LessonPickerSectionComponent } from './components/lesson-picker-section/lesson-picker-section.component';
export { ScenarioPickerSectionComponent } from './components/scenario-picker-section/scenario-picker-section.component';
export { LearningZoneComponent } from './components/learning-zone/learning-zone.component';
export {
  MotivationalCompletionDialogComponent,
  MotivationalCompletionDialogService,
} from './components/motivational-completion-dialog';
export { CompletionSummaryService } from './services/completion-summary.service';
export type {
  AttentionItem,
  CompletionDialogAction,
  CompletionLevel,
  CompletionLevelBlock,
  CompletionNextAction,
  CompletionSummary,
} from './types';
export {
  PracticeSessionBarComponent,
  type PracticeSessionSegment,
} from './components/practice-session-bar/practice-session-bar.component';
export {
  PracticeStepperComponent,
  type PracticeStepState,
} from './components/practice-stepper/practice-stepper.component';

// ===== Types =====
export type { DrawAnswerPayload } from '../../entities/chinese/model/draw-answer.types';
