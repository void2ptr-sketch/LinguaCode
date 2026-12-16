import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { IpaToolsDeniedPageComponent } from './ipa-tools-denied-page.component';

describe('IpaToolsDeniedPageComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows the no-access state without any request', () => {
    TestBed.configureTestingModule({
      imports: [IpaToolsDeniedPageComponent],
      providers: [provideNoopAnimations()],
    });

    const fixture = TestBed.createComponent(IpaToolsDeniedPageComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Нет доступа');
  });
});
