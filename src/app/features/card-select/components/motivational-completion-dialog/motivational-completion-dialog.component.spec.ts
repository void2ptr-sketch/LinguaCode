import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompletionSummary } from '../../types';
import { MotivationalCompletionDialogComponent } from './motivational-completion-dialog.component';

const SUMMARY: CompletionSummary = {
  maxLevel: 'lesson',
  levelBlocks: [
    {
      level: 'scenario',
      title: 'Greetings',
      answered: 10,
      total: 10,
      correct: 8,
      accuracyPercent: 80,
      progressPercent: 100,
    },
    {
      level: 'lesson',
      title: 'Lesson One',
      answered: 2,
      total: 2,
      correct: 16,
      accuracyPercent: 80,
      progressPercent: 100,
    },
  ],
  session: { answered: 10, correct: 8, accuracyPercent: 80 },
  attention: [
    { severity: 'high', title: 'Повторите сценарий', detail: 'Точность 60%.' },
    { severity: 'info', title: 'Отличный результат', detail: 'Ни одной ошибки.' },
  ],
  motivation: { headline: 'Урок завершён', body: 'Так держать!' },
  nextAction: { kind: 'next-lesson', lessonId: 'l2', label: 'Следующий урок: Lesson Two' },
};

describe('MotivationalCompletionDialogComponent', () => {
  let fixture: ComponentFixture<MotivationalCompletionDialogComponent>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    close = vi.fn();
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [MotivationalCompletionDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: { summary: SUMMARY } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MotivationalCompletionDialogComponent);
    fixture.detectChanges();
  });

  it('renders the headline, metrics, level blocks and attention items', () => {
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Урок завершён');
    expect(text).toContain('Так держать!');
    expect(text).toContain('80%');
    expect(text).toContain('Lesson One');
    expect(text).toContain('Повторите сценарий');
    expect(text).toContain('Отличный результат');
    expect(text).toContain('Следующий урок: Lesson Two');
  });

  it('closes with the next action when the primary CTA is clicked', () => {
    const buttons = [
      ...(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>),
    ];
    const primary = buttons.find((button) => button.textContent?.includes('Следующий урок'));

    primary?.click();

    expect(close).toHaveBeenCalledWith('next');
  });

  it('closes with restart', () => {
    const buttons = [
      ...(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>),
    ];
    buttons.find((button) => button.textContent?.includes('Начать заново'))?.click();

    expect(close).toHaveBeenCalledWith('restart');
  });

  it('closes with close', () => {
    const buttons = [
      ...(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>),
    ];
    buttons.find((button) => button.textContent?.trim() === 'Закрыть')?.click();

    expect(close).toHaveBeenCalledWith('close');
  });
});
