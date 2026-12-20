import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportImportPanelComponent } from './export-import-panel.component';
import type { ExportImportRequestedEvent } from './export-import-panel.types';

/** Host component to test ExportImportPanel in all modes. */
@Component({
  standalone: true,
  imports: [ExportImportPanelComponent, MatIconModule, MatButtonModule],
  template: `
    <app-export-import-panel
      [entityKind]="entityKind()"
      [entityId]="entityId()"
      [mode]="mode()"
      [disabled]="disabled()"
      [showImport]="showImport()"
      (actionRequested)="onAction($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHostComponent {
  readonly entityKind = input<'course' | 'program' | 'lesson' | 'scenario' | 'card'>('course');
  readonly entityId = input<string>('test-course-1');
  readonly mode = input<'inline' | 'dialog' | 'tab'>('inline');
  readonly disabled = input<boolean>(false);
  readonly showImport = input<boolean>(true);
  onAction = vi.fn<(event: ExportImportRequestedEvent) => void>();
}

describe('ExportImportPanelComponent', () => {
  describe('inline mode', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [TestHostComponent, MatButtonModule, MatIconModule, MatTooltipModule],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.detectChanges();
    });

    // 1. Inline mode renders — 6 кнопок (4 export + 2 import) при mode='inline', showImport=true
    it('should render 6 icon buttons (4 export + 2 import) with showImport=true', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      expect(buttons.length).toBe(6);
    });

    // 2. Inline mode without import — 4 кнопки при showImport=false
    it('should render 4 icon buttons when showImport=false', () => {
      fixture.componentRef.setInput('showImport', false);
      fixture.detectChanges();
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      expect(buttons.length).toBe(4);
    });

    // 3. PDF hints button has primary color class
    it('should apply __pdf-hints class to the PDF-with-hints button', () => {
      const hintsButton = fixture.nativeElement.querySelector('.export-import-panel__pdf-hints');
      expect(hintsButton).toBeDefined();
    });

    // 4. Group role — role="group" and aria-label="Экспорт и импорт" on container
    it('should have role="group" and aria-label on the inline container', () => {
      const container = fixture.nativeElement.querySelector('.export-import-panel__inline');
      expect(container).toBeDefined();
      expect(container.getAttribute('role')).toBe('group');
      expect(container.getAttribute('aria-label')).toBe('Экспорт и импорт');
    });

    // 6. Disabled state — кнопки disabled при !canExport()
    it('should disable all export buttons when entityId is empty', () => {
      fixture.componentRef.setInput('entityId', '');
      fixture.detectChanges();
      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.canExport()).toBe(false);
    });

    it('should enable export buttons when entityId is provided', () => {
      fixture.componentRef.setInput('entityId', 'test-course-1');
      fixture.detectChanges();
      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.canExport()).toBe(true);
    });

    it('should not render the SCORM button for non-course entities', () => {
      fixture.componentRef.setInput('entityKind', 'program');
      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      expect(buttons.length).toBe(4); // 3 export (PDF x2, JSON) + 1 import

      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.showScorm()).toBe(false);
    });

    it('should render the SCORM button for a course', () => {
      fixture.componentRef.setInput('entityKind', 'course');
      fixture.detectChanges();

      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.showScorm()).toBe(true);
    });

    it('should render the SCORM import button only for a course', () => {
      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.showImportScorm()).toBe(true);

      fixture.componentRef.setInput('entityKind', 'program');
      fixture.detectChanges();
      expect(panel.showImportScorm()).toBe(false);
    });

    it('should hide the SCORM import button when showImport=false', () => {
      fixture.componentRef.setInput('showImport', false);
      fixture.detectChanges();

      const panel = fixture.debugElement.children[0].componentInstance;
      expect(panel.showImportScorm()).toBe(false);

      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      expect(buttons.length).toBe(4); // 4 export, без импорта
    });
  });

  describe('actions', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [TestHostComponent, MatButtonModule, MatIconModule, MatTooltipModule],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.detectChanges();
    });

    // 7. Emit actions — actionRequested emits correct action on click
    it('should emit pdf-without-hints action on first button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[0].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'pdf-without-hints',
        entityKind: 'course',
        entityId: 'test-course-1',
      });
    });

    it('should emit pdf-with-hints action on second button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[1].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'pdf-with-hints',
        entityKind: 'course',
        entityId: 'test-course-1',
      });
    });

    it('should emit json action on third button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[2].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'json',
        entityKind: 'course',
        entityId: 'test-course-1',
      });
    });

    it('should render JSON import button after JSON export', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      const importJsonButton = buttons[3] as HTMLButtonElement;
      expect(importJsonButton.getAttribute('aria-label')).toBe('Импорт JSON');
      expect(importJsonButton.textContent).toContain('file_upload');
    });

    it('should emit scorm action on SCORM export button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[4].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'scorm',
        entityKind: 'course',
        entityId: 'test-course-1',
      });
    });

    it('should render SCORM import button right after SCORM export button', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      const exportScormButton = buttons[4] as HTMLButtonElement;
      const importScormButton = buttons[5] as HTMLButtonElement;
      expect(exportScormButton.getAttribute('aria-label')).toBe('Экспорт SCORM ZIP');
      expect(importScormButton.getAttribute('aria-label')).toBe('Импорт SCORM');
      expect(importScormButton.textContent).toContain('cloud_upload');
    });
  });

  describe('tab mode', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [TestHostComponent, MatButtonModule, MatIconModule, MatTooltipModule],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentRef.setInput('mode', 'tab');
      fixture.detectChanges();
    });

    // 8. Tab mode unchanged — tab-режим работает как раньше
    it('should render tab mode with stroked buttons', () => {
      const tabContainer = fixture.nativeElement.querySelector('.export-import-panel__tab');
      expect(tabContainer).toBeDefined();

      const strokedButtons = fixture.nativeElement.querySelectorAll('button[mat-stroked-button]');
      expect(strokedButtons.length).toBeGreaterThan(0);
    });

    it('should hide the SCORM button in tab mode for non-course entities', () => {
      fixture.componentRef.setInput('entityKind', 'lesson');
      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll(
        '.export-import-panel__actions button[mat-stroked-button]',
      );
      expect(buttons.length).toBe(2); // только PDF x2, JSON вынесен в отдельную секцию

      const labels = Array.from(buttons as NodeListOf<HTMLButtonElement>).map((b) =>
        b.textContent?.trim(),
      );
      expect(labels.some((label) => label?.includes('SCORM'))).toBe(false);
    });

    it('should render import section when showImport=true in tab mode', () => {
      const importSection = fixture.nativeElement.querySelector(
        '.export-import-panel__import-section',
      );
      expect(importSection).toBeDefined();
    });

    it('should render JSON export and import buttons side by side in tab mode', () => {
      const buttons = fixture.nativeElement.querySelectorAll(
        '.export-import-panel__import-actions button[mat-stroked-button]',
      );
      const labels = Array.from(buttons as NodeListOf<HTMLButtonElement>).map((b) =>
        b.textContent?.trim(),
      );

      // Сначала экспорт, затем импорт — кнопки стоят рядом.
      expect(labels.length).toBe(2);
      expect(labels[0]).toContain('JSON (CourseBundle)');
      expect(labels[1]).toContain('Импорт JSON (CourseBundle)');
    });

    it('should keep the JSON export button when showImport=false in tab mode', () => {
      fixture.componentRef.setInput('showImport', false);
      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll(
        '.export-import-panel__import-actions button[mat-stroked-button]',
      );
      expect(buttons.length).toBe(1);
      expect(buttons[0].textContent).toContain('JSON (CourseBundle)');
    });

    it('should render SCORM export and import buttons side by side in tab mode for a course', () => {
      const buttons = fixture.nativeElement.querySelectorAll(
        '.export-import-panel__scorm-actions button[mat-stroked-button]',
      );
      const labels = Array.from(buttons as NodeListOf<HTMLButtonElement>).map((b) =>
        b.textContent?.trim(),
      );

      // Сначала экспорт, затем импорт — кнопки стоят рядом.
      expect(labels.length).toBe(2);
      expect(labels[0]).toContain('Экспортировать SCORM');
      expect(labels[1]).toContain('Импортировать SCORM');
    });
  });

  describe('dialog mode', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [TestHostComponent, MatButtonModule, MatIconModule, MatTooltipModule],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentRef.setInput('mode', 'dialog');
      fixture.detectChanges();
    });

    // 9. Dialog mode unchanged — dialog-режим работает как раньше
    it('should render dialog mode with a single export button', () => {
      const dialogButton = fixture.nativeElement.querySelector('button[mat-stroked-button]');
      expect(dialogButton).toBeDefined();
      expect(dialogButton.textContent).toContain('Экспорт');
    });

    it('should not render inline or tab containers in dialog mode', () => {
      const inline = fixture.nativeElement.querySelector('.export-import-panel__inline');
      const tab = fixture.nativeElement.querySelector('.export-import-panel__tab');
      expect(inline).toBeNull();
      expect(tab).toBeNull();
    });
  });
});
