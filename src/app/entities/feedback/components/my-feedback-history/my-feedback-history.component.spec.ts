import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';

import { MyFeedbackHistoryComponent } from './my-feedback-history.component';
import { FeedbackStore } from '../../models/feedback.store';
import type { Feedback, FeedbackStatus } from '../../models/feedback.types';

/** Builds a feedback fixture with sensible defaults. */
function makeFeedback(id: number, overrides: Partial<Feedback> = {}): Feedback {
  const now = new Date().toISOString();
  return {
    id,
    userId: 100,
    entityType: 'CARD',
    entityId: String(id),
    feedbackType: 'WRONG_TEXT',
    severity: 'MEDIUM',
    description: `Отзыв ${id}`,
    status: 'NEW',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Creates a signal-backed FeedbackStore mock. */
function createMockStore(initial: Feedback[] = [], loading = false, error: string | null = null) {
  const myFeedbacks = signal<readonly Feedback[]>(initial);
  const filters = signal({
    status: [] as Feedback['status'][],
    severity: [] as Feedback['severity'][],
    feedbackType: [] as Feedback['feedbackType'][],
    entityType: [] as string[],
    entityId: [] as string[],
  });
  return {
    myFeedbacks,
    loading: signal(loading),
    error: signal(error),
    scope: signal<'my' | 'my-content' | 'all'>('my'),
    filters,
    page: signal(0),
    size: signal(20),
    loadMyFeedbacks: vi.fn().mockResolvedValue(undefined),
  };
}

function createFixture(store: ReturnType<typeof createMockStore>) {
  TestBed.configureTestingModule({
    imports: [MyFeedbackHistoryComponent],
    providers: [provideRouter([]), { provide: FeedbackStore, useValue: store }],
  });

  const fixture = TestBed.createComponent(MyFeedbackHistoryComponent);
  fixture.detectChanges();
  return fixture;
}

function countFor(fixture: ComponentFixture<MyFeedbackHistoryComponent>, status: FeedbackStatus) {
  return fixture.componentInstance.statusRows().find((row) => row.status === status)?.count;
}

describe('MyFeedbackHistoryComponent', () => {
  it('should request the user feedbacks on init', () => {
    const store = createMockStore();
    createFixture(store);

    expect(store.loadMyFeedbacks).toHaveBeenCalledWith(0, 20, {});
  });

  it('should reload when store filters change', () => {
    const store = createMockStore();
    const fixture = createFixture(store);
    store.loadMyFeedbacks.mockClear();

    store.filters.set({
      status: ['NEW'],
      severity: [],
      feedbackType: [],
      entityType: [],
      entityId: [],
    });
    fixture.detectChanges();

    expect(store.loadMyFeedbacks).toHaveBeenLastCalledWith(0, 20, { status: ['NEW'] });
  });

  it('should not load feedbacks when the scope is not my', () => {
    const store = createMockStore();
    const fixture = createFixture(store);
    store.loadMyFeedbacks.mockClear();

    store.scope.set('all');
    fixture.detectChanges();

    expect(store.loadMyFeedbacks).not.toHaveBeenCalled();
  });

  it('should show zero counters for every status by default', () => {
    const fixture = createFixture(createMockStore());
    const rows = fixture.componentInstance.statusRows();

    expect(rows.map((row) => row.status)).toEqual(['NEW', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']);
    expect(rows.every((row) => row.count === 0)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Всего:');
    expect(fixture.nativeElement.textContent).toContain('Новый:');
    expect(fixture.nativeElement.textContent).toContain('На рассмотрении:');
    expect(fixture.nativeElement.textContent).toContain('Разрешён:');
  });

  it('should count feedbacks by status', () => {
    const store = createMockStore([
      makeFeedback(1, { status: 'NEW' }),
      makeFeedback(2, { status: 'NEW' }),
      makeFeedback(3, { status: 'UNDER_REVIEW' }),
      makeFeedback(4, { status: 'RESOLVED' }),
    ]);
    const fixture = createFixture(store);

    expect(fixture.componentInstance.totalCount()).toBe(4);
    expect(countFor(fixture, 'NEW')).toBe(2);
    expect(countFor(fixture, 'UNDER_REVIEW')).toBe(1);
    expect(countFor(fixture, 'RESOLVED')).toBe(1);
    expect(countFor(fixture, 'REJECTED')).toBe(0);
  });

  it('should sort feedbacks by status and then by severity', () => {
    const store = createMockStore([
      makeFeedback(1, { status: 'RESOLVED', severity: 'LOW' }),
      makeFeedback(2, { status: 'NEW', severity: 'LOW' }),
      makeFeedback(3, { status: 'NEW', severity: 'CRITICAL' }),
      makeFeedback(4, { status: 'UNDER_REVIEW', severity: 'HIGH' }),
    ]);
    const fixture = createFixture(store);

    expect(fixture.componentInstance.feedbacks().map((fb) => fb.id)).toEqual([3, 2, 4, 1]);
  });

  it('should hide zero counters when showZeroCounts is false', () => {
    const store = createMockStore([makeFeedback(1, { status: 'NEW' })]);
    TestBed.configureTestingModule({
      imports: [MyFeedbackHistoryComponent],
      providers: [provideRouter([]), { provide: FeedbackStore, useValue: store }],
    });
    const fixture = TestBed.createComponent(MyFeedbackHistoryComponent);
    fixture.componentRef.setInput('showZeroCounts', false);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusRows().map((row) => row.status)).toEqual(['NEW']);
  });

  it('should render the empty state', () => {
    const fixture = createFixture(createMockStore());

    expect(fixture.nativeElement.textContent).toContain('Вы ещё не отправляли отзывы');
  });

  it('should render the error state', () => {
    const fixture = createFixture(createMockStore([], false, 'Не удалось загрузить отзывы'));

    expect(fixture.nativeElement.textContent).toContain('Не удалось загрузить отзывы');
  });

  it('should render a card per feedback', () => {
    const fixture = createFixture(
      createMockStore([makeFeedback(1), makeFeedback(2, { status: 'RESOLVED' })]),
    );

    expect(fixture.nativeElement.querySelectorAll('app-feedback-card').length).toBe(2);
  });
});
