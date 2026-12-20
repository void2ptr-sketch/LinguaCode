import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi, describe, it, expect, beforeEach } from 'vitest';

import { FeedbackListComponent } from './feedback-list.component';
import { FeedbackStore } from '../models/feedback.store';
import type { Feedback, FeedbackComment } from '../models/feedback.types';

const makeFeedback = (overrides: Partial<Feedback> = {}): Feedback =>
  ({
    id: 1,
    userId: 100,
    entityType: 'CARD',
    entityId: '42',
    feedbackType: 'OTHER',
    severity: 'MEDIUM',
    status: 'NEW',
    description: 'Card feedback',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
    ...overrides,
  }) as Feedback;

describe('FeedbackListComponent', () => {
  let fixture: ComponentFixture<FeedbackListComponent>;
  let component: FeedbackListComponent;
  let store: {
    allFeedbacks: ReturnType<typeof signal<readonly Feedback[]>>;
    currentFeedbacks: ReturnType<typeof signal<readonly Feedback[]>>;
    commentsByFeedback: ReturnType<typeof signal<ReadonlyMap<number, readonly FeedbackComment[]>>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    loadAllFeedbacks: ReturnType<typeof vi.fn>;
    loadCommentsFor: ReturnType<typeof vi.fn>;
    commentsFor: ReturnType<typeof vi.fn>;
    changeStatus: ReturnType<typeof vi.fn>;
    addCommentTo: ReturnType<typeof vi.fn>;
  };
  let snackBar: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    store = {
      allFeedbacks: signal<readonly Feedback[]>([]),
      currentFeedbacks: signal<readonly Feedback[]>([]),
      commentsByFeedback: signal<ReadonlyMap<number, readonly FeedbackComment[]>>(new Map()),
      loading: signal(false),
      error: signal<string | null>(null),
      loadAllFeedbacks: vi.fn().mockResolvedValue(undefined),
      loadCommentsFor: vi.fn().mockResolvedValue([]),
      commentsFor: vi.fn().mockReturnValue([]),
      changeStatus: vi.fn().mockResolvedValue(makeFeedback()),
      addCommentTo: vi.fn().mockResolvedValue({ id: 1 }),
    };
    snackBar = { open: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [FeedbackListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: FeedbackStore, useValue: store },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeedbackListComponent);
    component = fixture.componentInstance;
  });

  it('should not load feedbacks when no entity type is provided', () => {
    fixture.detectChanges();
    expect(store.loadAllFeedbacks).not.toHaveBeenCalled();
  });

  it('should load feedbacks for the given entity type', () => {
    fixture.componentRef.setInput('entityType', 'CARD');
    fixture.detectChanges();

    expect(store.loadAllFeedbacks).toHaveBeenCalledWith({
      pageable: { page: 0, size: 100 },
      entityType: 'CARD',
    });
  });

  it('should filter feedbacks by entity type and id', () => {
    store.allFeedbacks.set([
      makeFeedback({ id: 1, entityType: 'CARD', entityId: '42' }),
      makeFeedback({ id: 2, entityType: 'CARD', entityId: '7' }),
      makeFeedback({ id: 3, entityType: 'LESSON', entityId: '42' }),
    ]);
    fixture.componentRef.setInput('entityType', 'CARD');
    fixture.componentRef.setInput('entityId', '42');
    fixture.detectChanges();

    expect(component.feedbacks().map((fb) => fb.id)).toEqual([1]);
  });

  it('should expose the store error', () => {
    store.error.set('Не удалось загрузить отзывы');
    fixture.detectChanges();
    expect(component.error()).toBe('Не удалось загрузить отзывы');
  });

  it('should render the current store selection when scope is provided', () => {
    store.currentFeedbacks.set([makeFeedback({ id: 9 })]);
    fixture.componentRef.setInput('scope', 'my');
    fixture.detectChanges();

    expect(component.feedbacks().map((fb) => fb.id)).toEqual([9]);
  });

  it('should load clarification threads for active feedbacks only', () => {
    store.allFeedbacks.set([
      makeFeedback({ id: 1, status: 'NEW' }),
      makeFeedback({ id: 2, status: 'RESOLVED' }),
    ]);
    fixture.componentRef.setInput('entityType', 'CARD');
    fixture.detectChanges();

    expect(store.loadCommentsFor).toHaveBeenCalledWith(1);
    expect(store.loadCommentsFor).not.toHaveBeenCalledWith(2);
  });

  it('should route a card status change through store.changeStatus', async () => {
    const feedback = makeFeedback({ id: 5, status: 'NEW', version: 2 });
    store.allFeedbacks.set([feedback]);
    fixture.componentRef.setInput('entityType', 'CARD');
    fixture.componentRef.setInput('reviewable', true);
    fixture.detectChanges();

    await component.onStatusChange(feedback, { status: 'RESOLVED' });

    expect(store.changeStatus).toHaveBeenCalledWith(5, 'RESOLVED', undefined, 2);
    expect(snackBar.open).toHaveBeenCalledWith('Статус обновлён', 'OK', { duration: 3000 });
  });

  it('should show a localized error when a status change fails', async () => {
    const feedback = makeFeedback({ id: 5, status: 'NEW' });
    store.changeStatus.mockRejectedValueOnce(new Error('boom'));

    await component.onStatusChange(feedback, { status: 'REJECTED' });

    expect(snackBar.open).toHaveBeenCalledWith('Не удалось обновить статус', 'OK', {
      duration: 4000,
    });
  });
});
