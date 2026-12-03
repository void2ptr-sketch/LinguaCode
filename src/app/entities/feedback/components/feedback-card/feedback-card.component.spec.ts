import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { FeedbackCardComponent } from './feedback-card.component';
import type { Feedback, FeedbackComment } from '../../models/feedback.types';

/** Builds a feedback fixture with sensible defaults. */
function makeFeedback(overrides: Partial<Feedback> = {}): Feedback {
  const now = new Date().toISOString();
  return {
    id: 1,
    userId: 100,
    entityType: 'CARD',
    entityId: '42',
    entityName: '你好',
    feedbackType: 'WRONG_TEXT',
    severity: 'HIGH',
    description: 'Неверный перевод',
    status: 'UNDER_REVIEW',
    authorReply: 'Спасибо, проверяем',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Builds a comment fixture. */
function makeComment(overrides: Partial<FeedbackComment> = {}): FeedbackComment {
  return {
    id: 1,
    feedbackId: 1,
    authorId: 100,
    body: 'Уточните, пожалуйста',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function createFixture(
  feedback: Feedback,
  canReview = false,
  extras: { comments?: readonly FeedbackComment[]; canComment?: boolean } = {},
): ComponentFixture<FeedbackCardComponent> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [FeedbackCardComponent],
    providers: [provideRouter([])],
  });

  const fixture = TestBed.createComponent(FeedbackCardComponent);
  fixture.componentRef.setInput('feedback', feedback);
  fixture.componentRef.setInput('canReview', canReview);
  fixture.componentRef.setInput('comments', extras.comments ?? []);
  fixture.componentRef.setInput('canComment', extras.canComment ?? false);
  fixture.detectChanges();
  return fixture;
}

/** Finds a review action button by its label. */
function findReviewButton(
  fixture: ComponentFixture<FeedbackCardComponent>,
  label: string,
): HTMLButtonElement {
  const buttons = fixture.nativeElement.querySelectorAll(
    '.feedback-card__review button',
  ) as NodeListOf<HTMLButtonElement>;
  return Array.from(buttons).find((button) => button.textContent?.includes(label))!;
}

describe('FeedbackCardComponent', () => {
  it('should render status, type, severity, description and author reply', () => {
    const fixture = createFixture(makeFeedback());
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('На рассмотрении');
    expect(text).toContain('WRONG_TEXT');
    expect(text).toContain('HIGH');
    expect(text).toContain('Неверный перевод');
    expect(text).toContain('Спасибо, проверяем');
    expect(text).toContain('Отправлен:');
  });

  it('should link to the related entity', () => {
    const fixture = createFixture(makeFeedback());
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/learn/card/42');
    expect(link.textContent).toContain('Карточка');
    expect(link.textContent).toContain('你好');
  });

  it('should render app-level feedback without an entity link', () => {
    const fixture = createFixture(
      makeFeedback({ entityType: 'APP', entityId: null, entityName: undefined }),
    );
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('общий отзыв');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });

  it('should show the resolution date when resolved', () => {
    const fixture = createFixture(
      makeFeedback({ status: 'RESOLVED', resolvedAt: new Date().toISOString() }),
    );
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Разрешён');
    expect(text).toContain('Решён:');
  });

  it('should render status-specific review actions', () => {
    const newFixture = createFixture(makeFeedback({ status: 'NEW' }), true);
    const newText = newFixture.nativeElement.textContent as string;
    expect(newText).toContain('Взять в работу');
    expect(newText).toContain('Решить');
    expect(newText).toContain('Отклонить');

    const reviewFixture = createFixture(makeFeedback({ status: 'UNDER_REVIEW' }), true);
    expect(findReviewButton(reviewFixture, 'Решить')).toBeTruthy();
    expect(findReviewButton(reviewFixture, 'Отклонить')).toBeTruthy();
    expect(findReviewButton(reviewFixture, 'Нужны уточнения')).toBeTruthy();
  });

  it('should not render review actions when the user cannot review', () => {
    const fixture = createFixture(makeFeedback({ status: 'NEW' }), false);
    expect(fixture.nativeElement.querySelector('.feedback-card__review')).toBeNull();
  });

  it('should send the feedback back for clarification with an optional reply', () => {
    const fixture = createFixture(makeFeedback({ status: 'UNDER_REVIEW' }), true);
    const events: { status: string; authorReply?: string }[] = [];
    fixture.componentInstance.statusChange.subscribe((event) => events.push(event));

    findReviewButton(fixture, 'Нужны уточнения').click();
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector(
      '.feedback-card__reply-field textarea',
    ) as HTMLTextAreaElement;
    expect(textarea.placeholder).toBe('Что нужно уточнить?');

    const save = fixture.nativeElement.querySelector(
      '.feedback-card__review-confirm',
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    save.click();

    expect(events).toEqual([{ status: 'NEW' }]);
  });

  it('should allow resolving without a reply', () => {
    const fixture = createFixture(makeFeedback({ status: 'NEW' }), true);
    const events: { status: string; authorReply?: string }[] = [];
    fixture.componentInstance.statusChange.subscribe((event) => events.push(event));

    findReviewButton(fixture, 'Решить').click();
    fixture.detectChanges();

    const save = fixture.nativeElement.querySelector(
      '.feedback-card__review-confirm',
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    save.click();

    expect(events).toEqual([{ status: 'RESOLVED' }]);
  });

  it('should require a reason before rejecting', () => {
    const fixture = createFixture(makeFeedback({ status: 'UNDER_REVIEW' }), true);
    const events: { status: string; authorReply?: string }[] = [];
    fixture.componentInstance.statusChange.subscribe((event) => events.push(event));

    findReviewButton(fixture, 'Отклонить').click();
    fixture.detectChanges();

    const save = fixture.nativeElement.querySelector(
      '.feedback-card__review-confirm',
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fixture.componentInstance.reviewReply.set('Не воспроизводится');
    fixture.detectChanges();
    expect(save.disabled).toBe(false);

    save.click();
    expect(events).toEqual([{ status: 'REJECTED', authorReply: 'Не воспроизводится' }]);
  });

  it('should render the clarification thread and emit new comments', () => {
    const fixture = createFixture(makeFeedback(), false, {
      comments: [makeComment()],
      canComment: true,
    });
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Уточните, пожалуйста');
    expect(text).toContain('Отправить');

    const emitted: string[] = [];
    fixture.componentInstance.addComment.subscribe((body) => emitted.push(body));

    fixture.componentInstance.onAddComment('Новый комментарий');
    expect(emitted).toEqual(['Новый комментарий']);
  });

  it('should hide the comment form for a closed feedback', () => {
    const fixture = createFixture(makeFeedback({ status: 'RESOLVED' }), false, {
      comments: [makeComment()],
      canComment: true,
    });
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Уточните, пожалуйста');
    expect(text).not.toContain('Отправить');
  });
});
