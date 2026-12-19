import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { IpaGlossaryComponent } from './ipa-glossary.component';
import type { IpaGlossaryData } from './ipa-glossary.component';

/** Host component for testing. */
@Component({
  standalone: true,
  imports: [MatDialogModule, IpaGlossaryComponent],
  template: `<app-ipa-glossary />`,
})
class TestHostComponent {}

describe('IpaGlossaryComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent, MatDialogModule, IpaGlossaryComponent],
      providers: [{ provide: MAT_DIALOG_DATA, useValue: null }],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('should render with empty data', () => {
    const title = fixture.nativeElement.querySelector('h2');
    expect(title?.textContent).toBe('Глоссарий IPA');
  });

  it('should render search input', () => {
    const input = fixture.nativeElement.querySelector('input');
    expect(input).toBeTruthy();
    expect(input?.getAttribute('aria-label')).toBe('Поиск по глоссарию');
  });

  it('should render close button', () => {
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLElement[];
    const closeButton = buttons.find((b) => b.textContent?.trim() === 'Закрыть');
    expect(closeButton).toBeTruthy();
  });
});

describe('IpaGlossaryComponent with termId', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent, MatDialogModule, IpaGlossaryComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { termId: 'vowel-close-front-unrounded' } as IpaGlossaryData,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('should render with termId in data', () => {
    const glossary = fixture.nativeElement.querySelector('app-ipa-glossary');
    expect(glossary).toBeTruthy();
  });
});
