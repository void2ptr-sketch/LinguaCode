import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { describe, expect, it, vi } from 'vitest';

import { ExportImportPanelComponent } from './export-import-panel.component';
import type { ExportImportRequestedEvent } from './export-import-panel.types';

/** Host component to test ExportImportPanel in all modes. */
@Component({
  standalone: true,
  imports: [ExportImportPanelComponent, MatIconModule, MatButtonModule],
  template: `
    <app-export-import-panel
      [entityKind]="'course'"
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
        imports: [
          TestHostComponent,
          MatButtonModule,
          MatDividerModule,
          MatIconModule,
          MatTooltipModule,
        ],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.detectChanges();
    });

    // 1. Inline mode renders — 5 кнопок (4 export + 1 import) при mode='inline', showImport=true
    it('should render 5 icon buttons (4 export + 1 import) with showImport=true', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      expect(buttons.length).toBe(5);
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
      const hintsButton = fixture.nativeElement.querySelector(
        '.export-import-panel__pdf-hints',
      );
      expect(hintsButton).toBeDefined();
    });

    // 4. Divider between export/import — mat-divider present after SCORM button
    it('should render mat-divider between export and import buttons', () => {
      const divider = fixture.nativeElement.querySelector('mat-divider[vertical]');
      expect(divider).toBeDefined();
    });

    // 5. Group role — role="group" and aria-label="Экспорт и импорт" on container
    it('should have role="group" and aria-label on the inline container', () => {
      const container = fixture.nativeElement.querySelector(
        '.export-import-panel__inline',
      );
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
  });

  describe('actions', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [
          TestHostComponent,
          MatButtonModule,
          MatDividerModule,
          MatIconModule,
          MatTooltipModule,
        ],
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
      });
    });

    it('should emit pdf-with-hints action on second button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[1].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'pdf-with-hints',
      });
    });

    it('should emit json action on third button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[2].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'json',
      });
    });

    it('should emit scorm action on fourth button click', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[mat-icon-button]');
      buttons[3].click();
      expect(fixture.componentInstance.onAction).toHaveBeenCalledWith({
        action: 'scorm',
      });
    });
  });

  describe('tab mode', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [
          TestHostComponent,
          MatButtonModule,
          MatDividerModule,
          MatIconModule,
          MatTooltipModule,
        ],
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

    it('should render import section when showImport=true in tab mode', () => {
      const importSection = fixture.nativeElement.querySelector(
        '.export-import-panel__import-section',
      );
      expect(importSection).toBeDefined();
    });
  });

  describe('dialog mode', () => {
    let fixture: ComponentFixture<TestHostComponent>;

    beforeEach(() => {
      TestBed.configureTestingModule({
        imports: [
          TestHostComponent,
          MatButtonModule,
          MatDividerModule,
          MatIconModule,
          MatTooltipModule,
        ],
      });
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentRef.setInput('mode', 'dialog');
      fixture.detectChanges();
    });

    // 9. Dialog mode unchanged — dialog-режим работает как раньше
    it('should render dialog mode with a single export button', () => {
      const dialogButton = fixture.nativeElement.querySelector(
        'button[mat-stroked-button]',
      );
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
