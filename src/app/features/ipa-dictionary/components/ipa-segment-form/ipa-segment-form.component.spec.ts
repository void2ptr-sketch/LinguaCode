import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { IpaSegmentFormComponent, normalizeIpaSegmentInput } from './ipa-segment-form.component';

describe('normalizeIpaSegmentInput', () => {
  it('trims plain input', () => {
    expect(normalizeIpaSegmentInput('  ʃiːp  ')).toBe('ʃiːp');
  });

  it('strips square brackets', () => {
    expect(normalizeIpaSegmentInput('[ˈʃiːp]')).toBe('ˈʃiːp');
  });

  it('strips slash brackets', () => {
    expect(normalizeIpaSegmentInput('/ʃiːp/')).toBe('ʃiːp');
  });

  it('strips brackets with inner spaces', () => {
    expect(normalizeIpaSegmentInput('[ ʃiːp ]')).toBe('ʃiːp');
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeIpaSegmentInput('   ')).toBe('');
    expect(normalizeIpaSegmentInput('[]')).toBe('');
  });

  it('returns the value when regex does not match (no surrounding brackets)', () => {
    expect(normalizeIpaSegmentInput('ʃiːp')).toBe('ʃiːp');
  });
});

describe('IpaSegmentFormComponent', () => {
  let fixture: ComponentFixture<IpaSegmentFormComponent>;
  let component: IpaSegmentFormComponent;
  let inputEl: HTMLInputElement;
  let submitBtn: HTMLButtonElement;
  let submittedSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IpaSegmentFormComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(IpaSegmentFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    inputEl = fixture.nativeElement.querySelector('input');
    submitBtn = fixture.nativeElement.querySelector('button');
    submittedSpy = vi.spyOn(component.submitted, 'emit');
  });

  it('should render with default empty value', () => {
    expect(inputEl.value).toBe('');
  });

  it('should display the bound value', () => {
    fixture.componentRef.setInput('value', '[ˈʃiːp]');
    fixture.detectChanges();
    expect(inputEl.value).toBe('[ˈʃiːp]');
  });

  it('should emit valueChange on input', () => {
    const changeSpy = vi.spyOn(component.valueChange, 'emit');

    inputEl.value = 'test';
    inputEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(changeSpy).toHaveBeenCalledWith('test');
  });

  it('should emit submitted with normalized value when not empty', () => {
    fixture.componentRef.setInput('value', '[ˈʃiːp]');
    fixture.detectChanges();

    submitBtn.click();
    fixture.detectChanges();

    expect(submittedSpy).toHaveBeenCalledWith('ˈʃiːp');
  });

  it('should not emit submitted when normalized value is empty', () => {
    fixture.componentRef.setInput('value', '   ');
    fixture.detectChanges();

    submitBtn.click();
    fixture.detectChanges();

    expect(submittedSpy).not.toHaveBeenCalled();
  });

  it('should disable submit button when value is empty', () => {
    expect(submitBtn.disabled).toBe(true);
  });

  it('should enable submit button when value is not empty', () => {
    fixture.componentRef.setInput('value', 'test');
    fixture.detectChanges();

    expect(submitBtn.disabled).toBe(false);
  });
});
