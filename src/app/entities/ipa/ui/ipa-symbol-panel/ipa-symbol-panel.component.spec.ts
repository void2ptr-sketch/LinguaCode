import { TestBed } from '@angular/core/testing';

import { IpaSymbolPanelComponent } from './ipa-symbol-panel.component';
import type { IpaSymbolDetails } from '../../model';

const mockDetails: IpaSymbolDetails = {
  symbol: 'i',
  ipaNumber: 1,
  xsampa: 'i',
  phonemeType: 'Гласный',
  letterClass: 'vowel',
  phoneticNotes: 'Передний ряд',
};

const mockMinimalDetails: IpaSymbolDetails = {
  symbol: 'x',
  ipaNumber: null,
  xsampa: '',
  phonemeType: '',
  letterClass: '',
  phoneticNotes: '',
};

describe('IpaSymbolPanelComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IpaSymbolPanelComponent],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders nothing when details is null', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.ipa-symbol-panel');
    expect(panel).toBeNull();
  });

  it('renders panel when details are provided', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.ipa-symbol-panel');
    expect(panel).toBeTruthy();
  });

  it('displays the symbol', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const symbolEl = fixture.nativeElement.querySelector('.ipa-symbol-panel__symbol');
    expect(symbolEl?.textContent).toBe('i');
  });

  it('displays transcription', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const transcription = fixture.nativeElement.querySelector('.ipa-symbol-panel__transcription');
    expect(transcription?.textContent).toBe('[i]');
  });

  it('shows simple description in simple mode', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.componentRef.setInput('mode', 'simple');
    fixture.detectChanges();

    const simple = fixture.nativeElement.querySelector('.ipa-symbol-panel__simple');
    expect(simple).toBeTruthy();
    expect(simple.textContent).toContain('Простыми словами');
  });

  it('shows detailed info in pro mode', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.componentRef.setInput('mode', 'pro');
    fixture.detectChanges();

    const details = fixture.nativeElement.querySelector('.ipa-symbol-panel__details');
    expect(details).toBeTruthy();

    const dts = details!.querySelectorAll('dt');
    expect(dts[0]?.textContent).toContain('Номер IPA');
    expect(dts[1]?.textContent).toContain('X-SAMPA');
    expect(dts[2]?.textContent).toContain('Тип');
    expect(dts[3]?.textContent).toContain('Класс глифа');
  });

  it('shows phonetic notes when present', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const notes = fixture.nativeElement.querySelector('.ipa-symbol-panel__notes');
    expect(notes).toBeTruthy();
    expect(notes.textContent).toBe('Передний ряд');
  });

  it('hides phonetic notes when empty', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockMinimalDetails);
    fixture.detectChanges();

    const notes = fixture.nativeElement.querySelector('.ipa-symbol-panel__notes');
    expect(notes).toBeNull();
  });

  it('shows copy button', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const copyButton = fixture.nativeElement.querySelector('button[mat-flat-button]');
    expect(copyButton).toBeTruthy();
    expect(copyButton.textContent).toContain('Копировать');
  });

  it('copies symbol to clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
    });

    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    await component.copy('i');

    expect(component.copied()).toBe('Скопировано');
  });

  it('shows copied message then clears it', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
    });

    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    await component.copy('i');

    expect(component.copied()).toBe('Скопировано');

    // Wait for the timeout to clear the message
    await new Promise((resolve) => setTimeout(resolve, 2100));
    expect(component.copied()).toBe('');
  });

  it('shows error message when copy fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('Clipboard error')) },
      writable: true,
    });

    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    await component.copy('i');

    expect(component.copied()).toBe('Не удалось скопировать');
  });

  it('emits closed when close button is clicked', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const closedSpy = vi.spyOn(component.closed, 'emit');

    const closeButton = fixture.nativeElement.querySelector('button[aria-label="Закрыть панель"]');
    closeButton.click();

    expect(closedSpy).toHaveBeenCalled();
  });

  it('emits similarSelected when similar symbol is clicked', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.componentRef.setInput('similar', ['i', 'ɪ', 'e']);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const similarSelectedSpy = vi.spyOn(component.similarSelected, 'emit');

    const similarButtons = fixture.nativeElement.querySelectorAll(
      '.ipa-symbol-panel__similar-item',
    );
    similarButtons[0].click();

    expect(similarSelectedSpy).toHaveBeenCalledWith('i');
  });

  it('hides similar section when no similar symbols', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.componentRef.setInput('similar', []);
    fixture.detectChanges();

    const similarSection = fixture.nativeElement.querySelector('.ipa-symbol-panel__similar');
    expect(similarSection).toBeNull();
  });

  it('shows similar section when there are similar symbols', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.componentRef.setInput('similar', ['i', 'ɪ']);
    fixture.detectChanges();

    const similarSection = fixture.nativeElement.querySelector('.ipa-symbol-panel__similar');
    expect(similarSection).toBeTruthy();
  });

  it('shows "—" for null ipaNumber', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockMinimalDetails);
    fixture.componentRef.setInput('mode', 'pro');
    fixture.detectChanges();

    const dds = fixture.nativeElement.querySelectorAll('.ipa-symbol-panel__details dd');
    expect(dds[0]?.textContent).toBe('—');
  });

  it('shows "—" for empty xsampa', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockMinimalDetails);
    fixture.componentRef.setInput('mode', 'pro');
    fixture.detectChanges();

    const dds = fixture.nativeElement.querySelectorAll('.ipa-symbol-panel__details dd');
    expect(dds[1]?.textContent).toBe('—');
  });

  it('shows "—" for empty phonemeType', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockMinimalDetails);
    fixture.componentRef.setInput('mode', 'pro');
    fixture.detectChanges();

    const dds = fixture.nativeElement.querySelectorAll('.ipa-symbol-panel__details dd');
    expect(dds[2]?.textContent).toBe('—');
  });

  it('shows simple description for vowel letter class', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.detectChanges();

    const description = fixture.componentInstance.simpleDescription({
      symbol: 'a',
      letterClass: 'vowel',
      ipaNumber: null,
      xsampa: '',
      phonemeType: '',
      phoneticNotes: '',
    });

    expect(description).toContain('Глиф класса');
    expect(description).toContain('vowel');
  });

  it('shows simple description for phonemeType when no letterClass', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.detectChanges();

    const description = fixture.componentInstance.simpleDescription({
      symbol: 'i',
      ipaNumber: 1,
      xsampa: 'i',
      phonemeType: 'Гласный',
      letterClass: '',
      phoneticNotes: '',
    });

    expect(description).toContain('Тип: Гласный');
  });

  it('shows generic description when no letterClass or phonemeType', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.detectChanges();

    const description = fixture.componentInstance.simpleDescription({
      symbol: 'x',
      ipaNumber: null,
      xsampa: '',
      phonemeType: '',
      letterClass: '',
      phoneticNotes: '',
    });

    expect(description).toContain('Символ международного фонетического алфавита');
  });

  it('closes panel on Escape key', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const closedSpy = vi.spyOn(component.closed, 'emit');

    // Trigger the HostListener
    component.onEscape();

    expect(closedSpy).toHaveBeenCalled();
  });

  it('does not close panel on Escape when details is null', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', null);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const closedSpy = vi.spyOn(component.closed, 'emit');

    component.onEscape();

    expect(closedSpy).not.toHaveBeenCalled();
  });

  it('has correct aria-label on panel', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.ipa-symbol-panel');
    expect(panel.getAttribute('aria-label')).toBe('Детали символа');
  });

  it('has role="dialog" on panel', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.ipa-symbol-panel');
    expect(panel.getAttribute('role')).toBe('dialog');
  });

  it('has aria-modal="false" on panel', () => {
    const fixture = TestBed.createComponent(IpaSymbolPanelComponent);
    fixture.componentRef.setInput('details', mockDetails);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.ipa-symbol-panel');
    expect(panel.getAttribute('aria-modal')).toBe('false');
  });
});
