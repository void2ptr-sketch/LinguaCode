import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MenuHelpComponent } from './menu-help.component';

describe('MenuHelpComponent', () => {
  let fixture: ComponentFixture<MenuHelpComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MenuHelpComponent, MatButtonModule, MatIconModule, MatMenuModule],
      providers: [provideRouter([]), provideNoopAnimations()],
    });
    fixture = TestBed.createComponent(MenuHelpComponent);
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeDefined();
  });

  it('should render menu component', () => {
    fixture.detectChanges();
    const menu = fixture.nativeElement.querySelector('app-menu-help');
    expect(menu).toBeDefined();
  });

  it('should render feedback item linking to /help/feedback', () => {
    fixture.detectChanges();

    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('.menu-help__trigger');
    trigger.click();
    fixture.detectChanges();

    const links = Array.from(
      document.querySelectorAll<HTMLAnchorElement>('.cdk-overlay-container a'),
    );
    const feedbackLink = links.find((link) => link.textContent?.includes('Обратная связь'));

    expect(feedbackLink).toBeDefined();
    expect(feedbackLink?.getAttribute('href')).toBe('/help/feedback');
  });
});
