import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { vi, describe, it, expect } from 'vitest';
import { ScenarioEditorFormComponent } from './scenario-editor-form.component';
import type { ScenarioFormDraft } from '../../utils/scenario-form-draft.utils';

describe('ScenarioEditorFormComponent', () => {
  let component: ScenarioEditorFormComponent;
  let fixture: ComponentFixture<ScenarioEditorFormComponent>;

  const baseDraft: ScenarioFormDraft = {
    title: 'Test Scenario',
    description: 'Test description',
    published: false,
    languagePairId: 1,
    sourceMode: 'fixed',
    fixedCardIds: ['card-1', 'card-2'],
    criteria: {},
    criteriaLimit: 50,
    criteriaSort: 'updatedAt',
    criteriaSeed: '',
    scenarioOrder: 0,
    snapshotFrozenAt: null,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScenarioEditorFormComponent, NoopAnimationsModule],
    }).compileComponents();

    fixture = TestBed.createComponent(ScenarioEditorFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('draft', baseDraft);
    fixture.componentRef.setInput('courses', []);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeDefined();
  });

  describe('inputs', () => {
    it('should have required draft input', () => {
      expect(component.draft).toBeDefined();
    });

    it('should have readOnly input with default false', () => {
      expect(component.readOnly).toBeDefined();
      expect(component.readOnly()).toBe(false);
    });
  });

  describe('outputs', () => {
    it('should have draftChange output', () => {
      expect(component.draftChange).toBeDefined();
    });
  });

  describe('updateDraft', () => {
    it('should emit draftChange with merged patch', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.updateDraft({ title: 'Updated Title' });
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Updated Title',
          description: 'Test description',
        }),
      );
    });
  });

  describe('updatePublished', () => {
    it('should emit draftChange with updated published flag', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.updatePublished(true);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          published: true,
          title: 'Test Scenario',
        }),
      );
    });

    it('should emit draftChange with published set to false', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', { ...baseDraft, published: true });
      component.updatePublished(false);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          published: false,
        }),
      );
    });
  });

  describe('updateScenarioOrder', () => {
    it('should emit draftChange with updated scenarioOrder', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.updateScenarioOrder('5');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          scenarioOrder: 5,
          title: 'Test Scenario',
        }),
      );
    });
  });

  describe('scenarioOrderInvalid', () => {
    it('should return true when scenarioOrder is 0', () => {
      fixture.componentRef.setInput('draft', baseDraft);
      expect(component.scenarioOrderInvalid()).toBe(true);
    });

    it('should return true when scenarioOrder is negative', () => {
      fixture.componentRef.setInput('draft', { ...baseDraft, scenarioOrder: -1 });
      expect(component.scenarioOrderInvalid()).toBe(true);
    });

    it('should return false when scenarioOrder is positive', () => {
      fixture.componentRef.setInput('draft', { ...baseDraft, scenarioOrder: 5 });
      expect(component.scenarioOrderInvalid()).toBe(false);
    });
  });

  describe('onCourseIdChange', () => {
    it('should emit draftChange with courseId and reset program/lesson', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onCourseIdChange('course-1');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: 'course-1',
          programId: undefined,
          lessonId: undefined,
        }),
      );
    });

    it('should set courseId to undefined when null', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onCourseIdChange(null);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: undefined,
          programId: undefined,
          lessonId: undefined,
        }),
      );
    });
  });

  describe('onProgramIdChange', () => {
    it('should emit draftChange with programId and reset lesson', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onProgramIdChange('prog-1');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          programId: 'prog-1',
          lessonId: undefined,
        }),
      );
    });

    it('should set programId to undefined when null', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onProgramIdChange(null);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          programId: undefined,
          lessonId: undefined,
        }),
      );
    });
  });

  describe('onLessonIdChange', () => {
    it('should emit draftChange with lessonId', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onLessonIdChange('lesson-1');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          lessonId: 'lesson-1',
        }),
      );
    });

    it('should set lessonId to undefined when null', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onLessonIdChange(null);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          lessonId: undefined,
        }),
      );
    });
  });

  describe('onLanguagePairChange', () => {
    it('should emit draftChange with languagePairId', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onLanguagePairChange(42);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          languagePairId: 42,
        }),
      );
    });

    it('should set languagePairId to undefined when null', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onLanguagePairChange(null);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          languagePairId: undefined,
        }),
      );
    });
  });

  describe('onHierarchyChange', () => {
    it('should emit draftChange with hierarchy values', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onHierarchyChange({
        languagePairId: 1,
        courseId: 'c1',
        programId: 'p1',
        lessonId: 'l1',
      });
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          languagePairId: 1,
          courseId: 'c1',
          programId: 'p1',
          lessonId: 'l1',
        }),
      );
    });
  });

  describe('onRequiredTierChange', () => {
    it('should emit draftChange with requiredTier', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onRequiredTierChange('PREMIUM');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          requiredTier: 'PREMIUM',
        }),
      );
    });

    it('should set requiredTier to undefined when null', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.onRequiredTierChange(null);
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          requiredTier: undefined,
        }),
      );
    });
  });

  describe('updateAuthoringIdea', () => {
    it('should emit draftChange with updated authoringIdea', () => {
      const spy = vi.spyOn(component.draftChange, 'emit');
      fixture.componentRef.setInput('draft', baseDraft);
      component.updateAuthoringIdea('New idea');
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          authoringIdea: 'New idea',
        }),
      );
    });
  });

  describe('onActionRequested', () => {
    it('should emit actionRequested with the event', () => {
      const spy = vi.spyOn(component.actionRequested, 'emit');
      component.onActionRequested({ action: 'pdf-without-hints', entityKind: 'course' });
      expect(spy).toHaveBeenCalledWith({ action: 'pdf-without-hints', entityKind: 'course' });
    });
  });

  describe('tier labels', () => {
    it('should have Russian tier labels', () => {
      expect(component.tierLabels['FREE']).toBe('Бесплатный');
      expect(component.tierLabels['STARTER']).toBe('Стартовый');
      expect(component.tierLabels['GROWTH']).toBe('Рост');
      expect(component.tierLabels['PREMIUM']).toBe('Премиум');
    });
  });

  describe('tab structure', () => {
    it('should render mat-tab-group', () => {
      const tabGroups = fixture.nativeElement.querySelectorAll('mat-tab-group');
      expect(tabGroups.length).toBe(1);
    });

    it('should have tab labels', () => {
      const root = fixture.nativeElement;
      const text = root.textContent?.toLowerCase() || '';
      expect(text).toContain('основное');
      expect(text).toContain('идея сценария');
      expect(text).toContain('размещение');
      expect(text).toContain('публикация');
    });

    it('should render title and description fields', () => {
      const labels = fixture.nativeElement.querySelectorAll('mat-label');
      const labelTexts = Array.from(labels).map(
        (el: unknown) => (el as HTMLElement).textContent?.trim() ?? '',
      );
      expect(labelTexts).toContain('Название');
      expect(labelTexts).toContain('Описание');
    });

    it('should render order field', () => {
      const labels = fixture.nativeElement.querySelectorAll('mat-label');
      const labelTexts = Array.from(labels).map(
        (el: unknown) => (el as HTMLElement).textContent?.trim() ?? '',
      );
      expect(labelTexts).toContain('Порядок');
    });
  });
});
