import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { FeedbackCommentsComponent } from './feedback-comments.component';
import type { FeedbackComment } from '../../models/feedback.types';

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
  comments: readonly FeedbackComment[] = [],
  canComment = true,
): ComponentFixture<FeedbackCommentsComponent> {
  TestBed.configureTestingModule({ imports: [FeedbackCommentsComponent] });

  const fixture = TestBed.createComponent(FeedbackCommentsComponent);
  fixture.componentRef.setInput('comments', comments);
  fixture.componentRef.setInput('canComment', canComment);
  fixture.detectChanges();
  return fixture;
}

describe('FeedbackCommentsComponent', () => {
  it('should render the comment thread', () => {
    const fixture = createFixture([makeComment()]);
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Уточните, пожалуйста');
    expect(text).toContain('Добавить уточнение');
  });

  it('should hide the form when commenting is not allowed', () => {
    const fixture = createFixture([makeComment()], false);
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });

  it('should disable the submit button for an empty draft', () => {
    const fixture = createFixture();
    const button = fixture.nativeElement.querySelector(
      '.feedback-comments__submit',
    ) as HTMLButtonElement;

    expect(button.disabled).toBe(true);

    fixture.componentInstance.draft.set('Текст');
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
  });

  it('should emit the trimmed comment and clear the draft', () => {
    const fixture = createFixture();
    const emitted: string[] = [];
    fixture.componentInstance.addComment.subscribe((body) => emitted.push(body));

    fixture.componentInstance.draft.set('  Есть детали  ');
    fixture.detectChanges();
    fixture.componentInstance.submit();

    expect(emitted).toEqual(['Есть детали']);
    expect(fixture.componentInstance.draft()).toBe('');
  });
});
