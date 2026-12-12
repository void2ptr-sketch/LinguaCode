import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompletionSummary } from '../../types';
import { MotivationalCompletionDialogComponent } from './motivational-completion-dialog.component';
import { MotivationalCompletionDialogService } from './motivational-completion-dialog.service';

const SUMMARY: CompletionSummary = {
  maxLevel: 'scenario',
  levelBlocks: [],
  session: { answered: 1, correct: 1, accuracyPercent: 100 },
  attention: [],
  motivation: { headline: 'Сценарий завершён', body: 'Молодец!' },
  nextAction: { kind: 'catalog', label: 'Выбрать другой курс' },
};

describe('MotivationalCompletionDialogService', () => {
  let service: MotivationalCompletionDialogService;
  let open: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    open = vi.fn().mockReturnValue({ afterClosed: () => of('catalog') });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [MotivationalCompletionDialogService, { provide: MatDialog, useValue: { open } }],
    });
    service = TestBed.inject(MotivationalCompletionDialogService);
  });

  it('opens the dialog with the summary and responsive config', () => {
    const result$ = service.open(SUMMARY);
    const values: unknown[] = [];
    result$.subscribe((value) => values.push(value));

    expect(open).toHaveBeenCalledWith(
      MotivationalCompletionDialogComponent,
      expect.objectContaining({
        data: { summary: SUMMARY },
        width: '100%',
        maxWidth: '720px',
        panelClass: 'motivational-completion-dialog-panel',
        autoFocus: 'dialog',
      }),
    );
    expect(values).toEqual(['catalog']);
  });
});
