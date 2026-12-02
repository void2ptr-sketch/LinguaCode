import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackFormDialogComponent } from './feedback-form-dialog.component';
import { FeedbackFormDialogService } from './feedback-form-dialog.service';
import type { FeedbackFormDialogResult } from './feedback-form-dialog.component';

describe('FeedbackFormDialogService', () => {
  function createService() {
    const afterClosed$ = new Subject<FeedbackFormDialogResult | undefined>();
    const dialog = {
      open: vi
        .fn()
        .mockName('MatDialog.open')
        .mockReturnValue({
          afterClosed: () => afterClosed$.asObservable(),
        } as unknown as ReturnType<MatDialog['open']>),
    };

    TestBed.configureTestingModule({
      providers: [FeedbackFormDialogService, { provide: MatDialog, useValue: dialog }],
    });

    return { service: TestBed.inject(FeedbackFormDialogService), dialog, afterClosed$ };
  }

  it('should open the dialog with the configured options', () => {
    const { service, dialog, afterClosed$ } = createService();

    void service.open();

    expect(dialog.open).toHaveBeenCalledWith(
      FeedbackFormDialogComponent,
      expect.objectContaining({
        panelClass: 'feedback-form-dialog',
        width: 'min(36rem, 96vw)',
        maxWidth: '96vw',
        maxHeight: '90vh',
        disableClose: true,
        autoFocus: 'first-titled-element',
      }),
    );

    afterClosed$.complete();
  });

  it('should resolve with the dialog result', async () => {
    const { service, afterClosed$ } = createService();

    const resultPromise = service.open();
    afterClosed$.next({ submitted: true });
    afterClosed$.complete();

    await expect(resultPromise).resolves.toEqual({ submitted: true });
  });

  it('should not open a second dialog while one is active', async () => {
    const { service, dialog, afterClosed$ } = createService();

    const first = service.open();
    const second = await service.open();

    expect(second).toBeUndefined();
    expect(dialog.open).toHaveBeenCalledTimes(1);

    afterClosed$.next(undefined);
    afterClosed$.complete();
    await expect(first).resolves.toBeUndefined();
  });

  it('should allow reopening after the previous dialog closed', async () => {
    const { service, dialog, afterClosed$ } = createService();

    const first = service.open();
    afterClosed$.next(undefined);
    afterClosed$.complete();
    await first;

    void service.open();

    expect(dialog.open).toHaveBeenCalledTimes(2);
  });
});
