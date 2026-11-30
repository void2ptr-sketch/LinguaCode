import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { signal } from '@angular/core';
import { MobileLayoutComponent } from './mobile-layout.component';
import { LayoutStore } from '../../../entities/layout/services/layout.store';
import { MODES } from '../../../entities/layout/models/modes';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { UserStore } from '../../../entities/user/model/user.store';
import { LastVisitedUrlService } from '../../../entities/auth/services/last-visited-url.service';
import { vi } from 'vitest';

describe('MobileLayoutComponent', () => {
  let component: MobileLayoutComponent;
  let fixture: ComponentFixture<MobileLayoutComponent>;
  let store: Partial<LayoutStore>;

  beforeEach(async () => {
    const mockAuthStore = {
      user: signal(null),
      isAuthenticated: signal(false),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    const mockUserStore = {
      displayName: signal(''),
    };

    const mockLastVisitedUrl = {
      remember: vi.fn(),
    };

    store = {
      railCollapsed: signal(false),
      railWidth: signal(216),
      panelCollapsed: signal(false),
      panelWidth: signal(240),
      isMobile: signal(true),
      isTablet: signal(false),
      isDesktop: signal(false),
      focusMode: signal(false),
      availableModes: signal([...MODES]),
      activeMode: signal(MODES[0]),
      activeNavItem: signal(MODES[0].items[0]),
      activeModeCode: signal('learning'),
      toggleRail: vi.fn(),
      togglePanel: vi.fn(),
      toggleFocusMode: vi.fn(),
      navigateToItem: vi.fn(),
      navigateToModeDefault: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [
        MobileLayoutComponent,
        RouterTestingModule,
        MatIconModule,
        MatTooltipModule,
        MatMenuModule,
        MatButtonModule,
      ],
      providers: [
        { provide: LayoutStore, useValue: store },
        { provide: AuthStore, useValue: mockAuthStore },
        { provide: UserStore, useValue: mockUserStore },
        { provide: LastVisitedUrlService, useValue: mockLastVisitedUrl },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MobileLayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render skip-link', () => {
    const skipLink = fixture.nativeElement.querySelector('.skip-link');
    expect(skipLink).toBeTruthy();
    expect(skipLink.getAttribute('href')).toBe('#main-content');
  });

  it('should render top bar with aria-label', () => {
    const topBar = fixture.nativeElement.querySelector('header[aria-label="Режимы приложения"]');
    expect(topBar).toBeTruthy();
  });

  it('should render main with id and tabindex', () => {
    const main = fixture.nativeElement.querySelector('main#main-content');
    expect(main).toBeTruthy();
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('should render bottom nav with aria-label', () => {
    const bottomNav = fixture.nativeElement.querySelector('nav[aria-label="Навигация раздела"]');
    expect(bottomNav).toBeTruthy();
  });

  it('should render logo link', () => {
    const logo = fixture.nativeElement.querySelector('.top-bar__logo');
    expect(logo).toBeTruthy();
    expect(logo.getAttribute('aria-label')).toBe('LinguaCode — главная');
  });

  it('should render mode buttons in top bar', () => {
    const modeButtons = fixture.nativeElement.querySelectorAll('.top-bar__mode');
    expect(modeButtons.length).toBeGreaterThan(0);
  });

  it('should render bottom nav items', () => {
    const navItems = fixture.nativeElement.querySelectorAll('.bottom-nav__item');
    expect(navItems.length).toBeGreaterThan(0);
  });

  it('should mark active nav item', () => {
    const activeItem = fixture.nativeElement.querySelector('.bottom-nav__item--active');
    expect(activeItem).toBeTruthy();
    expect(activeItem.getAttribute('aria-current')).toBe('page');
  });

  it('should navigate to mode default on top bar mode click', () => {
    const modeButtons = fixture.nativeElement.querySelectorAll('.top-bar__mode');
    if (modeButtons.length > 0) {
      modeButtons[0].click();
      expect(store.navigateToModeDefault).toHaveBeenCalled();
    }
  });

  it('should navigate to item on bottom nav click', () => {
    const navItems = fixture.nativeElement.querySelectorAll('.bottom-nav__item');
    if (navItems.length > 0) {
      navItems[0].click();
      expect(store.navigateToItem).toHaveBeenCalled();
    }
  });

  it('should toggle focus mode', () => {
    component.toggleFocusMode();
    expect(store.toggleFocusMode).toHaveBeenCalled();
  });

  it('should not hide bottom nav when not scrolling', () => {
    expect(component.isBottomNavHidden).toBe(false);
  });
});
