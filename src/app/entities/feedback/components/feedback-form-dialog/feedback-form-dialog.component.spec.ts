import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialogRef } from '@angular/material/dialog';
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackFormDialogComponent } from './feedback-form-dialog.component';
import { FeedbackStore } from '../../models/feedback.store';
import type { Feedback, FeedbackSeverity, FeedbackType } from '../../models/feedback.types';

/** Builds a created-feedback fixture. */
function makeFeedback(): Feedback {
  const now = new Date().toISOString();
  return {
    id: 1,
    userId: 100,
    entityType: 'APP',
    entityId: null,
    feedbackType: 'OTHER',
    severity: 'LOW',
    description: 'Текст',
    status: 'NEW',
    createdAt: now,
    updatedAt: now,
  };
}

/** Creates a signal-backed FeedbackStore mock. */
function createMockStore(created: Feedback | null = makeFeedback()) {
  return {
    types: signal<readonly FeedbackType[]>(['WRONG_TEXT', 'TOO_DIFFICULT', 'OTHER']),
    severities: signal<readonly FeedbackSeverity[]>(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    loadReferences: vi.fn().mockResolvedValue(undefined),
    createFeedback: vi.fn().mockResolvedValue(created),
  };
}

function createFixture(store: ReturnType<typeof createMockStore>) {
  const close = vi.fn();

  TestBed.configureTestingModule({
    imports: [FeedbackFormDialogComponent],
    providers: [
      provideNoopAnimations(),
      { provide: FeedbackStore, useValue: store },
      { provide: MatDialogRef, useValue: { close } },
    ],
  });

  const fixture = TestBed.createComponent(FeedbackFormDialogComponent);
  fixture.detectChanges();

  return { fixture, close, store };
}

/** Finds a button by its visible text. */
function findButton(
  fixture: ComponentFixture<FeedbackFormDialogComponent>,
  text: string,
): HTMLButtonElement | undefined {
  return [...fixture.nativeElement.querySelectorAll('button')].find((button) =>
    (button as HTMLButtonElement).textContent?.includes(text),
  ) as HTMLButtonElement | undefined;
}

describe('FeedbackFormDialogComponent', () => {
  it('should load reference data on create', () => {
    const { store } = createFixture(createMockStore());

    expect(store.loadReferences).toHaveBeenCalledTimes(1);
  });

  it('should render the form fields', () => {
    const { fixture } = createFixture(createMockStore());
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Обратная связь');
    expect(text).toContain('Расскажите о проблеме или предложите улучшение');
    expect(text).toContain('Тип проблемы');
    expect(text).toContain('Серьёзность');
    expect(text).toContain('Экран');
    expect(text).toContain('Описание');
  });

  it('should disable submit until a type is selected', () => {
    const { fixture } = createFixture(createMockStore());

    expect(findButton(fixture, 'Отправить')?.disabled).toBe(true);
  });

  it('should set the default severity when a type is selected', () => {
    const { fixture } = createFixture(createMockStore());

    fixture.componentInstance.updateType('WRONG_TEXT');

    expect(fixture.componentInstance.draft().type).toBe('WRONG_TEXT');
    expect(fixture.componentInstance.draft().severity).toBe('HIGH');
    fixture.detectChanges();
    expect(findButton(fixture, 'Отправить')?.disabled).toBe(false);
  });

  it('should keep an explicitly selected severity when the type changes', () => {
    const { fixture } = createFixture(createMockStore());
    const component = fixture.componentInstance;

    component.updateSeverity('CRITICAL');
    component.updateType('NEEDS_CODE');

    expect(component.draft().severity).toBe('CRITICAL');
  });

  it('should submit APP feedback and close with a result', async () => {
    const { fixture, close, store } = createFixture(createMockStore());
    const component = fixture.componentInstance;

    component.updateType('OTHER');
    component.updateSeverity('LOW');
    component.updateDescription('Что-то сломалось');
    component.updateScreen('home');

    await component.submitFeedback();

    expect(store.createFeedback).toHaveBeenCalledWith({
      entityType: 'APP',
      entityId: null,
      feedbackType: 'OTHER',
      severity: 'LOW',
      description: 'Что-то сломалось',
      suggestedFix: 'Экран: home',
    });
    expect(close).toHaveBeenCalledWith({ submitted: true });
  });

  it('should keep the dialog open when submission fails', async () => {
    const { fixture, close } = createFixture(createMockStore(null));
    const component = fixture.componentInstance;

    component.updateType('OTHER');
    await component.submitFeedback();

    expect(close).not.toHaveBeenCalled();
    expect(component.submitting()).toBe(false);
  });

  it('should reset the draft', () => {
    const { fixture } = createFixture(createMockStore());
    const component = fixture.componentInstance;

    component.updateType('OTHER');
    component.updateDescription('Текст');
    component.resetDraft();

    expect(component.draft()).toEqual({
      type: null,
      severity: null,
      description: '',
      screen: '',
    });
  });

  it('should close with undefined on cancel', () => {
    const { fixture, close } = createFixture(createMockStore());

    fixture.componentInstance.cancel();

    expect(close).toHaveBeenCalledWith(undefined);
  });
});
