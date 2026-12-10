import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi, describe, it, expect, beforeEach } from 'vitest';

import { CardFormExportTabComponent } from './card-form-export-tab.component';
import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';
import { ImportService } from '../../../../shared/export/services/import.service';
import { ImportDialogService } from '../../../../shared/export/ui/import-dialog/import-dialog.service';

describe('CardFormExportTabComponent', () => {
  let component: CardFormExportTabComponent;
  let fixture: ComponentFixture<CardFormExportTabComponent>;
  let exportPdfSpy: ReturnType<typeof vi.fn>;
  let exportJsonSpy: ReturnType<typeof vi.fn>;
  let exportErrorSpy: ReturnType<typeof vi.fn>;
  let importCanSpy: ReturnType<typeof vi.fn>;
  let importPreviewSpy: ReturnType<typeof vi.fn>;
  let importConfirmSpy: ReturnType<typeof vi.fn>;
  let importErrorSpy: ReturnType<typeof vi.fn>;
  let importDialogOpen: ReturnType<typeof vi.fn>;
  let snackBarOpen: ReturnType<typeof vi.fn>;
  let loggerError: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    exportPdfSpy = vi.fn().mockResolvedValue({ format: 'pdf' });
    exportJsonSpy = vi.fn().mockResolvedValue({ format: 'json' });
    exportErrorSpy = vi.fn().mockReturnValue(null);
    importCanSpy = vi.fn().mockResolvedValue(true);
    importPreviewSpy = vi.fn().mockResolvedValue(null);
    importConfirmSpy = vi.fn().mockResolvedValue({
      successCount: 1,
      skippedCount: 0,
      errors: [],
      warnings: [],
    });
    importErrorSpy = vi.fn().mockReturnValue(null);
    importDialogOpen = vi.fn().mockResolvedValue({ confirmed: true });
    snackBarOpen = vi.fn();
    loggerError = vi.fn();

    await TestBed.configureTestingModule({
      imports: [CardFormExportTabComponent],
      providers: [
        {
          provide: ExportService,
          useValue: {
            exportEntityPdf: exportPdfSpy,
            exportEntityJson: exportJsonSpy,
            error: exportErrorSpy,
          },
        },
        {
          provide: ImportService,
          useValue: {
            canImport: importCanSpy,
            preview: importPreviewSpy,
            confirmImport: importConfirmSpy,
            error: importErrorSpy,
          },
        },
        { provide: ImportDialogService, useValue: { open: importDialogOpen } },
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

  it('should route panel actions to the matching export method', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', 'My Card');
    fixture.detectChanges();

    component.onActionRequested({ action: 'json' });
    await fixture.whenStable();

    expect(exportJsonSpy).toHaveBeenCalledWith('card', 'c1', {
      scope: { kind: 'card', id: 'c1', title: 'My Card' },
    });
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

  it('should ask to save an unsaved card before JSON export', async () => {
    fixture.componentRef.setInput('entityId', null);
    fixture.detectChanges();

    component.onExportJson();
    await fixture.whenStable();

    expect(exportJsonSpy).not.toHaveBeenCalled();
    expect(snackBarOpen).toHaveBeenCalledWith('Сначала сохраните карточку', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should export the card to JSON', async () => {
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.componentRef.setInput('documentTitle', 'My Card');
    fixture.detectChanges();

    component.onExportJson();
    await fixture.whenStable();

    expect(exportJsonSpy).toHaveBeenCalledWith('card', 'c1', {
      scope: { kind: 'card', id: 'c1', title: 'My Card' },
    });
    expect(snackBarOpen).toHaveBeenCalledWith('JSON пакет успешно выгружен', 'Закрыть', {
      duration: 3000,
    });
  });

  it('should report JSON export errors', async () => {
    exportJsonSpy.mockRejectedValue(new Error('boom'));
    exportErrorSpy.mockReturnValue('JSON недоступен');
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportJson();
    await fixture.whenStable();

    expect(loggerError).toHaveBeenCalledWith('Card JSON export failed', expect.any(Error));
    expect(snackBarOpen).toHaveBeenCalledWith('JSON недоступен', 'Закрыть', {
      duration: 5000,
    });
  });

  it('should stay silent when the user cancels the JSON save dialog', async () => {
    exportJsonSpy.mockRejectedValue(new ExportCancelledError());
    fixture.componentRef.setInput('entityId', 'c1');
    fixture.detectChanges();

    component.onExportJson();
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

  it('should import a CourseBundle into the parent scenario', async () => {
    const preview = {
      format: 'json' as const,
      entityCounts: { course: 1, program: 1, lesson: 1, scenario: 1, card: 1 },
      conflicts: [],
      totalEntities: 5,
      version: 4,
      rootKind: 'card' as const,
      rootTitle: 'Card',
      mode: 'attach' as const,
      warnings: [],
      dryRun: true,
    };
    importPreviewSpy.mockResolvedValue(preview);
    fixture.componentRef.setInput('scenarioId', 's1');
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.detectChanges();

    const file = new File(['{}'], 'bundle.json', { type: 'application/json' });
    component.onActionRequested({ action: 'import', file });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(importCanSpy).toHaveBeenCalledWith({ kind: 'card', scenarioId: 's1', courseId: 'c1' });
    expect(importPreviewSpy).toHaveBeenCalledWith(file, {
      kind: 'card',
      scenarioId: 's1',
      courseId: 'c1',
    });
    expect(importDialogOpen).toHaveBeenCalled();
    expect(importConfirmSpy).toHaveBeenCalledWith(preview);
  });

  it('should refuse import without a parent scenario', async () => {
    fixture.detectChanges();

    const file = new File(['{}'], 'bundle.json', { type: 'application/json' });
    component.onActionRequested({ action: 'import', file });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(importPreviewSpy).not.toHaveBeenCalled();
    expect(snackBarOpen).toHaveBeenCalledWith(
      'Не удалось определить сценарий для импорта карточки',
      'Закрыть',
      { duration: 5000 },
    );
  });
});
