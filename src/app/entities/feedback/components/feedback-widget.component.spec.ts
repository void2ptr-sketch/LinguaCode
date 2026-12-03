import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FormsModule } from '@angular/forms';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackWidgetComponent } from './feedback-widget.component';
import { FeedbackStore } from '../models/feedback.store';
import {
  FeedbackConflictError,
  type Feedback,
  type FeedbackType,
  type FeedbackSeverity,
} from '../models/feedback.types';

// ── Mock data ──

const MOCK_FEEDBACK: Feedback = {
  id: 1,
  userId: 100,
  entityType: 'CARD',
  entityId: 'card-1',
  feedbackType: 'WRONG_TEXT',
  severity: 'HIGH',
  description: 'Old feedback',
  status: 'NEW',
  createdAt: '2026-11-26T10:00:00Z',
  updatedAt: '2026-11-26T10:00:00Z',
  version: 1,
};

const MOCK_TYPES: FeedbackType[] = [
  'WRONG_TEXT',
  'TOO_DIFFICULT',
  'NEEDS_EXAMPLE',
  'NEEDS_CODE',
  'OTHER',
];
const MOCK_SEVERITIES: FeedbackSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function createMockStore(
  existingFeedbacks: Feedback[] = [],
  types: FeedbackType[] = MOCK_TYPES,
  severities: FeedbackSeverity[] = MOCK_SEVERITIES,
  createError: Error | null = null,
) {
  return {
    myFeedbacks: vi.fn(() => existingFeedbacks),
    myFeedbackForEntity: vi.fn(
      () => (entityType: string, entityId: string | null) =>
        existingFeedbacks.filter((fb) => fb.entityType === entityType && fb.entityId === entityId),
    ),
    types: vi.fn(() => types),
    severities: vi.fn(() => severities),
    createFeedback: vi.fn((request) => {
      if (createError) throw createError;
      return Promise.resolve({ ...MOCK_FEEDBACK, ...request } as Feedback);
    }),
    getActiveFeedback: vi.fn(
      async (params: { entityType: string; entityId: string | null }) =>
        existingFeedbacks.find(
          (fb) =>
            fb.entityType === params.entityType &&
            fb.entityId === params.entityId &&
            (fb.status === 'NEW' || fb.status === 'UNDER_REVIEW'),
        ) ?? null,
    ),
    getById: vi.fn(async (id: number) => existingFeedbacks.find((fb) => fb.id === id) ?? null),
    updateFeedback: vi.fn(async (id: number, request: Partial<Feedback>) => ({
      ...MOCK_FEEDBACK,
      ...request,
      id,
    })),
    addComment: vi.fn(async (feedbackId: number, body: string) => ({
      id: 1,
      feedbackId,
      authorId: 100,
      body,
      createdAt: '2026-12-01T10:00:00Z',
    })),
    loadComments: vi.fn(async () => []),
    loadMyFeedbacks: vi.fn(),
    loadTypes: vi.fn(),
    loadSeverities: vi.fn(),
  };
}

function createTestingModule(store: ReturnType<typeof createMockStore>) {
  return TestBed.configureTestingModule({
    imports: [
      FeedbackWidgetComponent,
      MatButtonModule,
      MatButtonToggleModule,
      MatCardModule,
      MatIconModule,
      MatInputModule,
      MatMenuModule,
      FormsModule,
    ],
    providers: [
      { provide: FeedbackStore, useValue: store },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  });
}

// ── Tests ──

describe('FeedbackWidgetComponent', () => {
  let fixture: ComponentFixture<FeedbackWidgetComponent>;
  let mockStore: ReturnType<typeof createMockStore>;

  beforeEach(() => {
    mockStore = createMockStore();
    createTestingModule(mockStore);
    fixture = TestBed.createComponent(FeedbackWidgetComponent);
    fixture.componentRef.setInput('entityType', 'CARD');
    fixture.componentRef.setInput('entityId', 'card-1');
    fixture.detectChanges();
  });

  // ── Initialization ──

  it('should create', () => {
    expect(fixture.componentInstance).toBeDefined();
  });

  it('should render trigger button when no existing feedback', () => {
    const trigger = fixture.nativeElement.querySelector('.feedback-widget__trigger');
    expect(trigger).toBeTruthy();
  });

  it('should render bug_report icon as trigger', () => {
    const icon = fixture.nativeElement.querySelector('.feedback-widget__trigger mat-icon');
    expect(icon).toBeTruthy();
    expect(icon.textContent).toBe('bug_report');
  });

  it('should have aria-label on trigger button', () => {
    const trigger = fixture.nativeElement.querySelector('.feedback-widget__trigger');
    expect(trigger.getAttribute('aria-label')).toBe('Отправить отзыв');
  });

  it('should show refine button when existing feedback exists', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const refineBtn = newFixture.nativeElement.querySelector('.feedback-widget__refine');
    expect(refineBtn).toBeTruthy();
    expect(refineBtn.textContent).toContain('Уточнить отзыв');
  });

  it('should open the feedback menu when refine button is clicked', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const refineBtn: HTMLElement = newFixture.nativeElement.querySelector(
      '.feedback-widget__refine',
    );
    refineBtn.click();
    newFixture.detectChanges();

    expect(newFixture.componentInstance.menuOpened()).toBe(true);
    expect(newFixture.componentInstance.draft().type).toBe('WRONG_TEXT');
    expect(document.querySelector('.mat-mdc-menu-panel')).toBeTruthy();
  });

  // ── Signal inputs ──

  it('should accept entityType input', () => {
    expect(fixture.componentInstance.entityType()).toBe('CARD');
  });

  it('should accept entityId input', () => {
    expect(fixture.componentInstance.entityId()).toBe('card-1');
  });

  // ── hasExistingFeedback ──

  it('should return false when no feedback exists for entity', () => {
    expect(mockStore.myFeedbackForEntity).toHaveBeenCalled();
    expect(fixture.componentInstance.hasExistingFeedback()).toBe(false);
  });

  it('should return true when feedback exists for entity', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    expect(newFixture.componentInstance.hasExistingFeedback()).toBe(true);
  });

  // ── lastFeedback ──

  it('should return null when no feedback exists', () => {
    expect(fixture.componentInstance.lastFeedback()).toBeNull();
  });

  it('should return last feedback when it exists', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const last = newFixture.componentInstance.lastFeedback();
    expect(last).not.toBeNull();
    expect(last!.feedbackType).toBe('WRONG_TEXT');
  });

  it('should pick the newest feedback, not the first array item', () => {
    const older: Feedback = {
      ...MOCK_FEEDBACK,
      id: 2,
      description: 'Older feedback',
      createdAt: '2026-11-20T10:00:00Z',
    };
    const newer: Feedback = {
      ...MOCK_FEEDBACK,
      id: 3,
      description: 'Newer feedback',
      feedbackType: 'OTHER',
      createdAt: '2026-12-01T10:00:00Z',
    };

    const storeWithFeedback = createMockStore([older, newer]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const last = newFixture.componentInstance.lastFeedback();
    expect(last).not.toBeNull();
    expect(last!.description).toBe('Newer feedback');
    expect(last!.feedbackType).toBe('OTHER');
  });

  it('should pre-fill the draft from the last feedback before the menu is opened', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    // The effect pre-fills the draft as soon as the feedback data is known, so
    // the "refine" menu does not open in "add new" mode.
    const draft = newFixture.componentInstance.draft();
    expect(draft.type).toBe('WRONG_TEXT');
    expect(draft.severity).toBe('HIGH');
    expect(draft.description).toBe('Old feedback');
  });

  // ── openMenu ──

  it('should set menuOpened to true', () => {
    fixture.componentInstance.openMenu();
    expect(fixture.componentInstance.menuOpened()).toBe(true);
  });

  it('should reset draft when no existing feedback', () => {
    fixture.componentInstance.openMenu();
    const draft = fixture.componentInstance.draft();
    expect(draft.type).toBeNull();
    expect(draft.severity).toBeNull();
    expect(draft.description).toBe('');
  });

  it('should pre-fill draft from existing feedback', () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    newFixture.componentInstance.openMenu();
    const draft = newFixture.componentInstance.draft();
    expect(draft.type).toBe('WRONG_TEXT');
    expect(draft.severity).toBe('HIGH');
    expect(draft.description).toBe('Old feedback');
  });

  // ── closeMenu ──

  it('should set menuOpened to false', () => {
    fixture.componentInstance.openMenu();
    expect(fixture.componentInstance.menuOpened()).toBe(true);
    fixture.componentInstance.closeMenu();
    expect(fixture.componentInstance.menuOpened()).toBe(false);
  });

  it('should close the menu overlay when the cancel button is clicked', () => {
    const trigger: HTMLElement = fixture.nativeElement.querySelector('.feedback-widget__trigger');
    trigger.click();
    fixture.detectChanges();
    expect(document.querySelector('.mat-mdc-menu-panel')).toBeTruthy();

    const cancelBtn = document.querySelector(
      '.feedback-widget__actions button',
    ) as HTMLButtonElement | null;
    expect(cancelBtn).toBeTruthy();
    expect(cancelBtn!.textContent).toContain('Отмена');

    cancelBtn!.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.menuOpened()).toBe(false);
    // The overlay is removed after the closing animation, so assert the
    // trigger state instead of the DOM node.
    expect(fixture.componentInstance.menuTrigger()?.menuOpen).toBe(false);
  });

  // ── submitFeedback ──

  it('should not submit when type is null', async () => {
    await fixture.componentInstance.submitFeedback();
    expect(mockStore.createFeedback).not.toHaveBeenCalled();
  });

  it('should update an active NEW feedback instead of creating a new one', async () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    newFixture.componentInstance.updateDescription('Updated text');
    await newFixture.componentInstance.submitFeedback();

    expect(storeWithFeedback.updateFeedback).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ description: 'Updated text' }),
    );
    expect(storeWithFeedback.createFeedback).not.toHaveBeenCalled();
  });

  it('should add a clarification comment for an UNDER_REVIEW feedback', async () => {
    const underReview: Feedback = { ...MOCK_FEEDBACK, status: 'UNDER_REVIEW' };
    const storeWithFeedback = createMockStore([underReview]);
    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const component = newFixture.componentInstance;
    expect(component.isEditable()).toBe(false);

    component.updateComment('Уточнение по проблеме');
    await component.submitFeedback();

    expect(storeWithFeedback.addComment).toHaveBeenCalledWith(1, 'Уточнение по проблеме');
    expect(storeWithFeedback.updateFeedback).not.toHaveBeenCalled();
    expect(storeWithFeedback.createFeedback).not.toHaveBeenCalled();
  });

  it('should switch to the existing feedback after a 409 conflict', async () => {
    const conflictStore = createMockStore([MOCK_FEEDBACK]);
    conflictStore.createFeedback = vi.fn(async () => {
      throw new FeedbackConflictError('Уже есть активное обращение', 1);
    });
    TestBed.resetTestingModule();
    createTestingModule(conflictStore);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    const component = newFixture.componentInstance;
    // Simulate a missing active lookup so the create path is taken.
    component.activeFeedback.set(null);
    component.draft.set({ type: 'WRONG_TEXT', severity: 'HIGH', description: '' });

    await component.submitFeedback();

    expect(component.conflictMessage()).toBe('Уже есть активное обращение');
    expect(component.activeFeedback()?.id).toBe(1);
  });

  // ── updateType ──

  it('should update draft type', () => {
    fixture.componentInstance.updateType('TOO_DIFFICULT');
    expect(fixture.componentInstance.draft().type).toBe('TOO_DIFFICULT');
  });

  it('should not affect other draft fields when updating type', () => {
    fixture.componentInstance.draft.set({ type: null, severity: 'LOW', description: 'test' });
    fixture.componentInstance.updateType('NEEDS_EXAMPLE');
    expect(fixture.componentInstance.draft().type).toBe('NEEDS_EXAMPLE');
    expect(fixture.componentInstance.draft().severity).toBe('LOW');
    expect(fixture.componentInstance.draft().description).toBe('test');
  });

  // ── updateSeverity ──

  it('should update draft severity', () => {
    fixture.componentInstance.updateSeverity('CRITICAL');
    expect(fixture.componentInstance.draft().severity).toBe('CRITICAL');
  });

  it('should not affect other draft fields when updating severity', () => {
    fixture.componentInstance.draft.set({
      type: 'WRONG_TEXT',
      severity: null,
      description: 'test',
    });
    fixture.componentInstance.updateSeverity('MEDIUM');
    expect(fixture.componentInstance.draft().type).toBe('WRONG_TEXT');
    expect(fixture.componentInstance.draft().severity).toBe('MEDIUM');
    expect(fixture.componentInstance.draft().description).toBe('test');
  });

  // ── updateDescription ──

  it('should update draft description', () => {
    fixture.componentInstance.updateDescription('New description');
    expect(fixture.componentInstance.draft().description).toBe('New description');
  });

  it('should not affect other draft fields when updating description', () => {
    fixture.componentInstance.draft.set({ type: 'WRONG_TEXT', severity: 'HIGH', description: '' });
    fixture.componentInstance.updateDescription('Updated');
    expect(fixture.componentInstance.draft().type).toBe('WRONG_TEXT');
    expect(fixture.componentInstance.draft().severity).toBe('HIGH');
    expect(fixture.componentInstance.draft().description).toBe('Updated');
  });

  // ── computed signals ──

  it('should compute descriptionLength from draft description', () => {
    expect(fixture.componentInstance.descriptionLength()).toBe(0);
    fixture.componentInstance.updateDescription('Hello');
    expect(fixture.componentInstance.descriptionLength()).toBe(5);
  });

  it('should compute isDirty as false when draft is empty', () => {
    expect(fixture.componentInstance.isDirty()).toBe(false);
  });

  it('should compute isDirty as true when type is set', () => {
    fixture.componentInstance.updateType('WRONG_TEXT');
    expect(fixture.componentInstance.isDirty()).toBe(true);
  });

  it('should compute isDirty as true when severity is set', () => {
    fixture.componentInstance.updateSeverity('HIGH');
    expect(fixture.componentInstance.isDirty()).toBe(true);
  });

  it('should compute isDirty as true when description is non-empty', () => {
    fixture.componentInstance.updateDescription('Some text');
    expect(fixture.componentInstance.isDirty()).toBe(true);
  });

  it('should expose types from store', () => {
    expect(fixture.componentInstance.types()).toEqual(MOCK_TYPES);
  });

  it('should expose severities from store', () => {
    expect(fixture.componentInstance.severities()).toEqual(MOCK_SEVERITIES);
  });

  it('should expose typeLabels', () => {
    expect(fixture.componentInstance.typeLabels['WRONG_TEXT']).toBe('Неправильный текст');
  });

  it('should expose sevLabels', () => {
    expect(fixture.componentInstance.sevLabels['HIGH']).toBe('Высокий');
  });

  it('should expose descriptionMaxLength', () => {
    expect(fixture.componentInstance.descriptionMaxLength).toBe(500);
  });

  // ── Different entity types ──

  it('should work with SCENARIO entity type', () => {
    const s = createMockStore();
    TestBed.resetTestingModule();
    createTestingModule(s);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'SCENARIO');
    newFixture.componentRef.setInput('entityId', 'scenario-1');
    newFixture.detectChanges();
    expect(newFixture.componentInstance.entityType()).toBe('SCENARIO');
    expect(newFixture.componentInstance.entityId()).toBe('scenario-1');
  });

  it('should work with null entityId (APP-level feedback)', () => {
    const s = createMockStore();
    TestBed.resetTestingModule();
    createTestingModule(s);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'APP');
    newFixture.componentRef.setInput('entityId', null);
    newFixture.detectChanges();
    expect(newFixture.componentInstance.entityId()).toBeNull();
  });

  // ── Error handling ──

  it('should not throw when createFeedback rejects', async () => {
    const errorStore = createMockStore([], MOCK_TYPES, MOCK_SEVERITIES, new Error('Network error'));
    errorStore.createFeedback = vi.fn(async () => {
      throw new Error('Network error');
    });
    TestBed.resetTestingModule();
    createTestingModule(errorStore);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();

    newFixture.componentInstance.draft.set({
      type: 'WRONG_TEXT',
      severity: 'HIGH',
      description: '',
    });
    newFixture.componentInstance.openMenu();
    await expect(newFixture.componentInstance.submitFeedback()).resolves.toBeUndefined();
  });

  // ── Version conflicts ──

  it('should retry with a fresh version on 409 STALE_VERSION and close the menu', async () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    const fresh: Feedback = { ...MOCK_FEEDBACK, version: 2 };
    storeWithFeedback.getById.mockResolvedValue(fresh);
    storeWithFeedback.updateFeedback = vi
      .fn()
      .mockRejectedValueOnce(new FeedbackConflictError('stale', null, 'STALE_VERSION', 2))
      .mockResolvedValueOnce({ ...fresh, description: 'Updated text' });

    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();
    const component = newFixture.componentInstance;

    component.updateDescription('Updated text');
    await component.submitFeedback();

    expect(storeWithFeedback.getById).toHaveBeenCalledWith(1);
    expect(storeWithFeedback.updateFeedback).toHaveBeenCalledTimes(2);
    expect(storeWithFeedback.updateFeedback).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ description: 'Updated text', version: 2 }),
    );
    expect(component.menuOpened()).toBe(false);
    expect(component.conflictMessage()).toBeNull();
  });

  it('should keep the menu open and show a message on repeated STALE_VERSION', async () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    storeWithFeedback.getById.mockResolvedValue({ ...MOCK_FEEDBACK, version: 2 });
    storeWithFeedback.updateFeedback = vi
      .fn()
      .mockRejectedValue(new FeedbackConflictError('stale', null, 'STALE_VERSION', 2));

    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();
    const component = newFixture.componentInstance;

    component.openMenu();
    component.updateDescription('Updated text');
    await component.submitFeedback();

    expect(storeWithFeedback.updateFeedback).toHaveBeenCalledTimes(2);
    expect(component.menuOpened()).toBe(true);
    expect(component.conflictMessage()).toContain('другой сессии');
  });

  it('should switch to the clarification mode when the feedback is not editable', async () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    const underReview: Feedback = { ...MOCK_FEEDBACK, status: 'UNDER_REVIEW', version: 2 };
    storeWithFeedback.getById.mockResolvedValue(underReview);
    storeWithFeedback.updateFeedback = vi
      .fn()
      .mockRejectedValue(
        new FeedbackConflictError('not editable', null, 'FEEDBACK_NOT_EDITABLE', 2),
      );

    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();
    const component = newFixture.componentInstance;

    component.updateDescription('Нужно уточнить');
    await component.submitFeedback();

    expect(component.isUnderReview()).toBe(true);
    expect(component.isEditable()).toBe(false);
    expect(component.commentDraft()).toBe('Нужно уточнить');
    expect(component.conflictMessage()).toContain('на рассмотрении');
  });

  it('should show a message and keep the draft when the update fails', async () => {
    const storeWithFeedback = createMockStore([MOCK_FEEDBACK]);
    storeWithFeedback.updateFeedback = vi.fn().mockRejectedValue(new Error('Network error'));

    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();
    const component = newFixture.componentInstance;

    component.openMenu();
    component.updateDescription('Updated text');
    await component.submitFeedback();

    expect(component.menuOpened()).toBe(true);
    expect(component.conflictMessage()).toBeTruthy();
    expect(component.draft().description).toBe('Updated text');
  });

  it('should fetch the latest version before saving when the snapshot has none', async () => {
    const withoutVersion: Feedback = { ...MOCK_FEEDBACK, version: undefined };
    const storeWithFeedback = createMockStore([withoutVersion]);
    storeWithFeedback.getById.mockResolvedValue({ ...withoutVersion, version: 5 });

    TestBed.resetTestingModule();
    createTestingModule(storeWithFeedback);
    const newFixture = TestBed.createComponent(FeedbackWidgetComponent);
    newFixture.componentRef.setInput('entityType', 'CARD');
    newFixture.componentRef.setInput('entityId', 'card-1');
    newFixture.detectChanges();
    const component = newFixture.componentInstance;

    component.updateDescription('Updated text');
    await component.submitFeedback();

    expect(storeWithFeedback.getById).toHaveBeenCalledWith(1);
    expect(storeWithFeedback.updateFeedback).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ version: 5 }),
    );
  });
});
