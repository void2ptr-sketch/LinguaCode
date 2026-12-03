import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { FeedbackCardComponent } from './feedback-card.component';
import type { Feedback } from '../../models/feedback.types';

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

function createFixture(
  feedback: Feedback,
  canReview = false,
): ComponentFixture<FeedbackCardComponent> {
  TestBed.configureTestingModule({
    imports: [FeedbackCardComponent],
    providers: [provideRouter([])],
  });

  const fixture = TestBed.createComponent(FeedbackCardComponent);
  fixture.componentRef.setInput('feedback', feedback);
  fixture.componentRef.setInput('canReview', canReview);
  fixture.detectChanges();
  return fixture;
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

  it('should not render review actions when the user cannot review', () => {
    const fixture = createFixture(makeFeedback({ status: 'NEW' }));
    expect(fixture.nativeElement.querySelector('.feedback-card__review')).toBeNull();
  });

  it('should emit a status change when a review action is clicked', () => {
    const fixture = createFixture(makeFeedback({ status: 'NEW' }), true);
    const events: { status: string }[] = [];
    fixture.componentInstance.statusChange.subscribe((event) => events.push(event));

    const buttons = fixture.nativeElement.querySelectorAll(
      '.feedback-card__review button',
    ) as NodeListOf<HTMLButtonElement>;
    const takeToWork = Array.from(buttons).find((button) =>
      button.textContent?.includes('Взять в работу'),
    );
    takeToWork!.click();

    expect(events).toEqual([{ status: 'UNDER_REVIEW' }]);
  });

  it('should require a reason before rejecting', () => {
    const fixture = createFixture(makeFeedback({ status: 'UNDER_REVIEW' }), true);
    const events: { status: string; authorReply?: string }[] = [];
    fixture.componentInstance.statusChange.subscribe((event) => events.push(event));

    const rejectButton = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.feedback-card__review button',
      ) as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Отклонить'));
    rejectButton!.click();
    fixture.detectChanges();

    const confirm = fixture.nativeElement.querySelector(
      '.feedback-card__reject-confirm',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);

    fixture.componentInstance.rejectReply.set('Не воспроизводится');
    fixture.detectChanges();
    expect(confirm.disabled).toBe(false);

    confirm.click();
    expect(events).toEqual([{ status: 'REJECTED', authorReply: 'Не воспроизводится' }]);
  });
});
