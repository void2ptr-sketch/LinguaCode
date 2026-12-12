import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CardSelectPageComponent } from './card-select-page.component';
import type { Card } from '../../../entities/card/model';
import { CardSelectStore } from '../../../features/card-select/services/card-select.store';
import { CardSelectService } from '../../../features/card-select/services/card-select.service';
import { CardSelectFlowService } from '../../../features/card-select/services/card-select-flow.service';
import { CourseSearchService } from '../../../entities/course';
import { CardSearchService } from '../../../entities/card';
import { ScenarioSearchService } from '../../../entities/scenario';
import { LearningResultsStore } from '../../../entities/learning/model/learning-results.store';
import { LearningResultRecorderService } from '../../../entities/learning/services/learning-result-recorder.service';
import { CompletionSummaryService } from '../../../features/card-select/services/completion-summary.service';
import { MotivationalCompletionDialogService } from '../../../features/card-select/components/motivational-completion-dialog';
import type { CompletionSummary } from '../../../features/card-select/types';
import { UserStore } from '../../../entities/user/model/user.store';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { cardsApiMockInterceptor } from '../../../entities/card/api/mock/cards-api.mock.interceptor';
import { coursesApiMockInterceptor } from '../../../entities/course/api/mock/courses-api.mock.interceptor';
import { scenariosApiMockInterceptor } from '../../../entities/scenario/api/mock/scenarios-api.mock.interceptor';
import { CardHostComponent } from '../../../entities/card/ui/card-host';
import { CoursePickerComponent } from '../../../entities/course/ui/course-picker';
import { LessonPickerComponent } from '../../../entities/lesson/ui/lesson-picker';
import { ScenarioPickerComponent } from '../../../entities/scenario/ui/scenario-picker';
import { PracticeSessionBarComponent } from '../../../features/card-select/components/practice-session-bar/practice-session-bar.component';
import { PracticeStepperComponent } from '../../../features/card-select/components/practice-stepper/practice-stepper.component';

@Component({
  standalone: true,
  imports: [CardSelectPageComponent],
  template: `<app-card-select-page />`,
})
class TestHostComponent {}

const COMPLETION_SUMMARY: CompletionSummary = {
  maxLevel: 'scenario',
  levelBlocks: [],
  session: { answered: 1, correct: 1, accuracyPercent: 100 },
  attention: [],
  motivation: { headline: 'Сценарий завершён', body: 'Молодец!' },
  nextAction: null,
};

describe('CardSelectPageComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: CardSelectPageComponent;
  let openCompletionDialog: ReturnType<typeof vi.fn>;
  let recordResult: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    openCompletionDialog = vi.fn().mockReturnValue(of('close'));
    recordResult = vi.fn();
    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        CardSelectPageComponent,
        MatButtonModule,
        MatButtonToggleModule,
        MatCardModule,
        MatChipsModule,
        MatIconModule,
        MatProgressBarModule,
        MatProgressSpinnerModule,
        MatTabsModule,
        CardHostComponent,
        CoursePickerComponent,
        LessonPickerComponent,
        ScenarioPickerComponent,
        PracticeSessionBarComponent,
        PracticeStepperComponent,
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            cardsApiMockInterceptor,
            coursesApiMockInterceptor,
            scenariosApiMockInterceptor,
          ]),
        ),
        CardSelectStore,
        CardSelectService,
        CardSelectFlowService,
        { provide: LearningResultRecorderService, useValue: { record: recordResult } },
        {
          provide: CompletionSummaryService,
          useValue: { build: vi.fn().mockResolvedValue(COMPLETION_SUMMARY) },
        },
        {
          provide: MotivationalCompletionDialogService,
          useValue: { open: openCompletionDialog },
        },
        CourseSearchService,
        CardSearchService,
        ScenarioSearchService,
        LearningResultsStore,
        UserStore,
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
      ],
    });

    localStorage.clear();
    sessionStorage.clear();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    // Let UserStore finish async init so the flow's resetOnActivePairChange
    // effect fires before a scenario is started (it would otherwise reset the store mid-test).
    await fixture.whenStable();
    fixture.detectChanges();
    component = fixture.debugElement.children[0].componentInstance as CardSelectPageComponent;
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeDefined();
  });

  it('should have CardSelectStore injected', () => {
    expect(component.store).toBeDefined();
  });

  it('should have CardSelectFlowService injected', () => {
    expect(component.flow).toBeDefined();
  });

  it('should have difficultyLabels', () => {
    expect(component.difficultyLabels).toBeDefined();
  });

  it('should have difficultyLevels', () => {
    expect(component.difficultyLevels).toEqual(['beginner', 'intermediate', 'advanced']);
  });

  it('should have selectedCourseId signal', () => {
    expect(component.selectedCourseId()).toBe('');
  });

  it('should have selectedLessonId signal', () => {
    expect(component.selectedLessonId()).toBe('');
  });

  it('should have currentCourse signal', () => {
    expect(component.currentCourse()).toBeNull();
  });

  it('should have showDirectionToggle computed', () => {
    expect(component.showDirectionToggle()).toBe(false);
  });

  it('should have cardProgressPercent computed', () => {
    expect(component.cardProgressPercent()).toBe(0);
  });

  it('should have canStartPractice computed', () => {
    expect(component.canStartPractice()).toBe(false);
  });

  it('should have nextStepHint computed', () => {
    expect(component.nextStepHint()).toBe('Выберите программу, чтобы продолжить');
  });

  it('should have sessionSegments computed', () => {
    const segments = component.sessionSegments();
    expect(segments).toHaveLength(3);
    expect(segments[0].label).toBe('Программа');
    expect(segments[1].label).toBe('Урок');
    expect(segments[2].label).toBe('Сценарий');
  });

  it('should have practiceSteps computed', () => {
    const steps = component.practiceSteps();
    expect(steps).toHaveLength(4);
    expect(steps[0].label).toBe('Программа');
    expect(steps[1].label).toBe('Урок');
    expect(steps[2].label).toBe('Сценарий');
    expect(steps[3].label).toBe('Обучение');
  });

  it('should have courseCompleted computed', () => {
    expect(component.courseCompleted()).toBe(false);
  });

  it('should have showCourseCertificate computed', () => {
    expect(component.showCourseCertificate()).toBe(false);
  });

  it('should have hasNextLessonScenario computed', () => {
    expect(component.hasNextLessonScenario()).toBe(false);
  });

  it('should have allowedScenarioIdsForPicker returning null when no scenarios', () => {
    expect(component.allowedScenarioIdsForPicker()).toBeNull();
  });

  // ─── goToTab ──────────────────────────────────────────────────────────

  it('should navigate to lessons tab when course is selected', () => {
    component.selectedCourseId.set('test-course');
    component.goToTab(1);
    expect(component.activeTabIndex()).toBe(1);
  });

  it('should not navigate to lessons tab when no course is selected', () => {
    component.selectedCourseId.set('');
    component.activeTabIndex.set(0);
    component.goToTab(1);
    expect(component.activeTabIndex()).toBe(0);
  });

  it('should navigate to learning tab when scenario is selected', () => {
    component.selectedScenarioId.set('test-scenario');
    component.goToTab(3);
    expect(component.activeTabIndex()).toBe(3);
  });

  it('should not navigate to learning tab when no scenario is selected', () => {
    component.selectedScenarioId.set('');
    component.activeTabIndex.set(2);
    component.goToTab(3);
    expect(component.activeTabIndex()).toBe(2);
  });

  it('should navigate to course tab', () => {
    component.activeTabIndex.set(2);
    component.goToTab(0);
    expect(component.activeTabIndex()).toBe(0);
  });

  it('should navigate to scenarios tab', () => {
    component.activeTabIndex.set(1);
    component.goToTab(2);
    expect(component.activeTabIndex()).toBe(2);
  });

  // ─── advanceFromCurrentTab ────────────────────────────────────────────

  it('should start practice from scenarios tab', () => {
    component.selectedScenarioId.set('test-scenario');
    component.activeTabIndex.set(2);
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(3);
  });

  it('should not start practice from scenarios tab when no scenario selected', () => {
    component.selectedScenarioId.set('');
    component.activeTabIndex.set(2);
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(2);
  });

  it('should advance from course tab to lessons tab', () => {
    component.selectedCourseId.set('test-course');
    component.activeTabIndex.set(0);
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(1);
  });

  it('should advance from course tab to scenarios tab for open practice without lesson requirement', () => {
    component.selectedCourseId.set('test-course');
    component.activeTabIndex.set(0);
    component.currentCourse.set({
      id: 'test',
      title: 'Test',
      slug: 'test',
      programs: [],
      programIds: ['lesson-1'],
      description: 'Test course',
      authorId: 'u1',
      published: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
      languagePair: { known: 'ru', learning: 'en' },
      practiceSettings: {
        mode: 'open',
        allowDifficultyFilter: true,
        enforceLessonPrerequisites: true,
        requireLessonForScenarios: false,
      },
    });
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(2);
  });

  it('should advance from lessons tab to scenarios tab', () => {
    component.selectedCourseId.set('test-course');
    component.selectedLessonId.set('test-lesson');
    component.activeTabIndex.set(1);
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(2);
  });

  it('should not advance from lessons tab when no lesson selected', () => {
    component.selectedCourseId.set('test-course');
    component.selectedLessonId.set('');
    component.activeTabIndex.set(1);
    component.advanceFromCurrentTab();
    expect(component.activeTabIndex()).toBe(1);
  });

  // ─── startPractice ────────────────────────────────────────────────────

  it('should start practice when scenario is selected', () => {
    component.selectedScenarioId.set('test-scenario');
    component.activeTabIndex.set(2);
    component.startPractice();
    expect(component.activeTabIndex()).toBe(3);
  });

  it('should not start practice when no scenario is selected', () => {
    component.selectedScenarioId.set('');
    component.activeTabIndex.set(2);
    component.startPractice();
    expect(component.activeTabIndex()).toBe(2);
  });

  // ─── onCourseLabelChange ──────────────────────────────────────────────

  it('should extract course title from label with separator', () => {
    component.onCourseLabelChange('My Course · Part 2');
    expect(component.courseTitle()).toBe('My Course');
  });

  it('should use full label when no separator present', () => {
    component.onCourseLabelChange('My Course');
    expect(component.courseTitle()).toBe('My Course');
  });

  // ─── onLessonChange ───────────────────────────────────────────────────

  it('should reset scenario and store on lesson change', async () => {
    component.selectedScenarioId.set('old-scenario');
    component.scenarioTitle.set('Old Scenario');
    component.scenarioSourceLabel.set('Old Source');
    component.store.setScenario('old-scenario', []);
    await component.onLessonChange('new-lesson');
    expect(component.selectedLessonId()).toBe('new-lesson');
    expect(component.selectedScenarioId()).toBe('');
    expect(component.scenarioTitle()).toBe('');
    expect(component.scenarioSourceLabel()).toBe('');
  });

  // ─── onLessonPick ─────────────────────────────────────────────────────

  it('should set lesson title and scenario IDs on pick', async () => {
    await component.onLessonPick({
      lessonId: 'l1',
      title: 'Test Lesson',
      scenarioIds: ['s1', 's2'],
    });
    expect(component.lessonTitle()).toBe('Test Lesson');
    expect(component.lessonScenarioIds()).toEqual(['s1', 's2']);
  });

  // ─── onScenarioChange ─────────────────────────────────────────────────

  it('should reset state when scenario is deselected', async () => {
    component.scenarioTitle.set('Old Title');
    component.scenarioSourceLabel.set('Old Source');
    component.store.setScenario('old-scenario', []);
    await component.onScenarioChange('');
    expect(component.selectedScenarioId()).toBe('');
    expect(component.scenarioTitle()).toBe('');
    expect(component.scenarioSourceLabel()).toBe('');
  });

  // ─── onScenarioLabelChange ────────────────────────────────────────────

  it('should extract source label from label with separator', () => {
    component.onScenarioLabelChange('Scenario Name · 10 cards');
    expect(component.scenarioSourceLabel()).toBe('10 cards');
  });

  it('should use full label when no separator present', () => {
    component.onScenarioLabelChange('No Separator');
    expect(component.scenarioSourceLabel()).toBe('No Separator');
  });

  // ─── onDifficultyChange ───────────────────────────────────────────────

  it('should reset scenario and store on difficulty change', async () => {
    component.selectedScenarioId.set('old-scenario');
    component.scenarioTitle.set('Old Title');
    component.scenarioSourceLabel.set('Old Source');
    component.store.setScenario('old-scenario', []);
    component.onDifficultyChange('beginner');
    expect(component.selectedDifficulty()).toBe('beginner');
    expect(component.selectedScenarioId()).toBe('');
    expect(component.scenarioTitle()).toBe('');
    expect(component.scenarioSourceLabel()).toBe('');
  });

  it('should clear difficulty filter when null', () => {
    component.selectedDifficulty.set('beginner');
    component.onDifficultyChange(null);
    expect(component.selectedDifficulty()).toBeNull();
  });

  // ─── goToNextLessonScenario ───────────────────────────────────────────

  it('should advance to next scenario and load cards', async () => {
    component.selectedCourseId.set('test-course');
    component.selectedLessonId.set('test-lesson');
    component.flow.onLessonPick({
      lessonId: 'test-lesson',
      title: 'Test Lesson',
      scenarioIds: ['s1', 's2', 's3'],
    });
    component.selectedScenarioId.set('s1');
    component.store.setScenario('s1', []);

    vi.spyOn(component, 'loadCards').mockResolvedValue(undefined);
    await component.goToNextLessonScenario();

    expect(component.activeTabIndex()).toBe(3);
    expect(component.selectedScenarioId()).toBe('s2');
    expect(component.loadCards).toHaveBeenCalled();
  });

  it('should not advance when no next scenario exists', async () => {
    component.flow.onLessonPick({
      lessonId: 'test-lesson',
      title: 'Test Lesson',
      scenarioIds: ['s1'],
    });
    component.selectedScenarioId.set('s1');

    vi.spyOn(component, 'loadCards').mockResolvedValue(undefined);
    await component.goToNextLessonScenario();

    expect(component.activeTabIndex()).toBe(0);
    expect(component.loadCards).not.toHaveBeenCalled();
  });

  // ─── Scenario completion → motivational dialog ───────────────────────

  it('opens the completion dialog when a course scenario completes', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.selectedCourseId.set('course-1');
    await startSingleCardScenario();
    await completeSingleCardScenario();

    expect(component.store.completed()).toBe(true);
    expect(openCompletionDialog).toHaveBeenCalledWith(COMPLETION_SUMMARY);
    // No automatic navigation — the dialog owns the next step.
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('keeps the completion screen for free practice when the dialog is dismissed', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await startSingleCardScenario();
    await completeSingleCardScenario();

    expect(component.store.completed()).toBe(true);
    expect(openCompletionDialog).toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('restarts the session when the restart action is chosen', async () => {
    openCompletionDialog.mockReturnValue(of('restart'));
    await startSingleCardScenario();
    const loadCardsSpy = vi.spyOn(component, 'loadCards').mockResolvedValue(undefined);

    await completeSingleCardScenario();

    expect(loadCardsSpy).toHaveBeenCalled();
  });

  it('records answers through the learning result recorder', async () => {
    await startSingleCardScenario();
    component.store.setFlipKnown(true);
    component.checkAnswer();

    expect(recordResult).toHaveBeenCalledWith(
      expect.objectContaining({ cardId: 'c1', scenarioId: 'scenario-1', correct: true }),
    );
  });

  /** Answers the single card and advances, completing the session. */
  async function completeSingleCardScenario(): Promise<void> {
    component.store.setFlipKnown(true);
    component.store.checkAnswer();
    await component.store.nextCard();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /**
   * Starts a one-card scenario: mocks `loadPageByIds` (pagination) and waits
   * until the first card is loaded into the store.
   */
  async function startSingleCardScenario(): Promise<void> {
    const card: Card = {
      id: 'c1',
      kind: 'flip',
      title: 'Test 1',
      appearance: { theme: 'azure-blue', fontSize: 'md' },
      front: 'Front',
      back: 'Back',
    };
    const cardSelectService = TestBed.inject(CardSelectService);
    vi.spyOn(cardSelectService, 'loadPageByIds').mockResolvedValue([card]);

    await component.store.setScenario('scenario-1', ['c1']);
    expect(component.store.currentCard()).not.toBeNull();
  }
});
