import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { vi, describe, it, expect, beforeEach } from 'vitest';

import { FeedbackListComponent } from './feedback-list.component';
import { FeedbackStore } from '../models/feedback.store';
import type { Feedback } from '../models/feedback.types';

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
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    loadAllFeedbacks: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    store = {
      allFeedbacks: signal<readonly Feedback[]>([]),
      loading: signal(false),
      error: signal<string | null>(null),
      loadAllFeedbacks: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [FeedbackListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: FeedbackStore, useValue: store },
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
});
