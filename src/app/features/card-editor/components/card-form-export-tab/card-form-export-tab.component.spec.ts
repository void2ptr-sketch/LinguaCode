import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi, describe, it, expect, beforeEach } from 'vitest';

import { CardFormExportTabComponent } from './card-form-export-tab.component';
import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';

describe('CardFormExportTabComponent', () => {
  let component: CardFormExportTabComponent;
  let fixture: ComponentFixture<CardFormExportTabComponent>;
  let exportPdfSpy: ReturnType<typeof vi.fn>;
  let exportScormSpy: ReturnType<typeof vi.fn>;
  let exportErrorSpy: ReturnType<typeof vi.fn>;
  let snackBarOpen: ReturnType<typeof vi.fn>;
  let loggerError: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    exportPdfSpy = vi.fn().mockResolvedValue({ format: 'pdf' });
    exportScormSpy = vi.fn().mockResolvedValue({ format: 'json' });
    exportErrorSpy = vi.fn().mockReturnValue(null);
    snackBarOpen = vi.fn();
    loggerError = vi.fn();

    await TestBed.configureTestingModule({
      imports: [CardFormExportTabComponent],
      providers: [
        {
          provide: ExportService,
          useValue: {
            exportEntityPdf: exportPdfSpy,
            exportScorm: exportScormSpy,
            error: exportErrorSpy,
          },
        },
        { provide: MatSnackBar, useValue: { open: snackBarOpen } },
        { provide: AppLoggerService, useValue: { error: loggerError } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CardFormExportTabComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeDefined();
  });

  it('should ask to save an unsaved card instead of exporting', async () => {
    fixture.componentRef.setInput('entityId', null);
    fixture.componentRef.setInput('documentTitle', 'Draft');
    fixture.detectChanges();

    component.onExportPdfWithoutHints();
    await fixture.whenStable();

    expect(exportPdfSpy).not.toHaveBeenCalled();
    expect(snackBarOpen).toHaveBeenCalledWith('Сначала сохраните карточку', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should export the card to PDF without hints', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', 'My Card');
    fixture.detectChanges();

    component.onExportPdfWithoutHints();
    await fixture.whenStable();

    expect(exportPdfSpy).toHaveBeenCalledWith('card', 'c1', false, 'My Card');
    expect(snackBarOpen).toHaveBeenCalledWith('PDF успешно выгружен', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should export the card to PDF with answers', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', 'My Card');
    fixture.detectChanges();

    component.onExportPdfWithAnswers();
    await fixture.whenStable();

    expect(exportPdfSpy).toHaveBeenCalledWith('card', 'c1', true, 'My Card');
  });

  it('should omit an empty title so the file name falls back to loaded data', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', '   ');
    fixture.detectChanges();

    component.onExportPdfWithoutHints();
    await fixture.whenStable();

    expect(exportPdfSpy).toHaveBeenCalledWith('card', 'c1', false, undefined);
  });

  it('should stay silent when the user cancels the save dialog', async () => {
    exportPdfSpy.mockRejectedValue(new ExportCancelledError());
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportPdfWithoutHints();
    await fixture.whenStable();

    expect(snackBarOpen).not.toHaveBeenCalled();
    expect(loggerError).not.toHaveBeenCalled();
  });

  it('should ask to save an unsaved card before SCORM export', async () => {
    fixture.componentRef.setInput('entityId', null);
    fixture.detectChanges();

    component.onExportScorm();
    await fixture.whenStable();

    expect(exportScormSpy).not.toHaveBeenCalled();
    expect(snackBarOpen).toHaveBeenCalledWith('Сначала сохраните карточку', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should export the card to SCORM through the backend', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', 'My Card');
    fixture.detectChanges();

    component.onExportScorm();
    await fixture.whenStable();

    expect(exportScormSpy).toHaveBeenCalledWith('card', 'c1', {
      scope: { kind: 'card', id: 'c1', title: 'My Card' },
    });
    expect(snackBarOpen).toHaveBeenCalledWith('SCORM пакет успешно выгружен', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should report SCORM export errors', async () => {
    exportScormSpy.mockRejectedValue(new Error('boom'));
    exportErrorSpy.mockReturnValue('SCORM недоступен');
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportScorm();
    await fixture.whenStable();

    expect(loggerError).toHaveBeenCalledWith('Card SCORM export failed', expect.any(Error));
    expect(snackBarOpen).toHaveBeenCalledWith('SCORM недоступен', 'Закрыть', {
      duration: 5000,
    });
  });

  it('should stay silent when the user cancels the SCORM save dialog', async () => {
    exportScormSpy.mockRejectedValue(new ExportCancelledError());
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportScorm();
    await fixture.whenStable();

    expect(snackBarOpen).not.toHaveBeenCalled();
    expect(loggerError).not.toHaveBeenCalled();
  });

  it('should report export errors', async () => {
    exportPdfSpy.mockRejectedValue(new Error('boom'));
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportPdfWithoutHints();
    await fixture.whenStable();

    expect(loggerError).toHaveBeenCalledWith('Card PDF export failed', expect.any(Error));
    expect(snackBarOpen).toHaveBeenCalledWith('Ошибка при выгрузке PDF', 'Закрыть', {
      duration: 5000,
    });
  });
});
