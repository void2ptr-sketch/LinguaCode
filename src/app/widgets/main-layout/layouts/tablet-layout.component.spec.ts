import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { signal } from '@angular/core';
import { TabletLayoutComponent } from './tablet-layout.component';
import { LayoutStore } from '../../../entities/layout/services/layout.store';
import { MODES } from '../../../entities/layout/models/modes';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { UserStore } from '../../../entities/user/model/user.store';
import { LastVisitedUrlService } from '../../../entities/auth/services/last-visited-url.service';
import { vi } from 'vitest';

describe('TabletLayoutComponent', () => {
  let component: TabletLayoutComponent;
  let fixture: ComponentFixture<TabletLayoutComponent>;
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
      isMobile: signal(false),
      isTablet: signal(false),
      isDesktop: signal(true),
      focusMode: signal(false),
      availableModes: signal([...MODES]),
      activeMode: signal(MODES[0]),
      activeNavItem: signal(null),
      activeModeCode: signal('learning'),
      toggleRail: vi.fn(),
      togglePanel: vi.fn(),
      toggleFocusMode: vi.fn(),
      navigateToItem: vi.fn(),
      navigateToModeDefault: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [
        TabletLayoutComponent,
        RouterTestingModule,
        MatIconModule,
        MatTooltipModule,
        MatMenuModule,
        MatButtonModule,
        MatDividerModule,
      ],
      providers: [
        { provide: LayoutStore, useValue: store },
        { provide: AuthStore, useValue: mockAuthStore },
        { provide: UserStore, useValue: mockUserStore },
        { provide: LastVisitedUrlService, useValue: mockLastVisitedUrl },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TabletLayoutComponent);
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

  it('should render rail with aria-label', () => {
    const rail = fixture.nativeElement.querySelector('nav[aria-label="Режимы приложения"]');
    expect(rail).toBeTruthy();
  });

  it('should render main with id and tabindex', () => {
    const main = fixture.nativeElement.querySelector('main#main-content');
    expect(main).toBeTruthy();
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('should render context panel with aria-label', () => {
    const panel = fixture.nativeElement.querySelector('nav[aria-label]');
    expect(panel).toBeTruthy();
  });

  it('should toggle rail on click collapse button', () => {
    const collapseBtn = fixture.nativeElement.querySelector('.rail__collapse-btn');
    collapseBtn.click();
    expect(store.toggleRail).toHaveBeenCalled();
  });

  it('should toggle panel on click collapse button', () => {
    const collapseBtn = fixture.nativeElement.querySelector('.context-panel__collapse-btn');
    collapseBtn.click();
    expect(store.togglePanel).toHaveBeenCalled();
  });

  it('should handle keyboard shortcuts', () => {
    const tabletLayout = fixture.nativeElement.querySelector('.tablet-layout');

    const keyDownEvent = new KeyboardEvent('keydown', { key: '[' });
    tabletLayout.dispatchEvent(keyDownEvent);
    expect(store.toggleRail).toHaveBeenCalled();

    vi.clearAllMocks();

    const keyDownEvent2 = new KeyboardEvent('keydown', { key: ']' });
    tabletLayout.dispatchEvent(keyDownEvent2);
    expect(store.togglePanel).toHaveBeenCalled();
  });

  it('should not handle keyboard shortcuts when in input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const tabletLayout = fixture.nativeElement.querySelector('.tablet-layout');
    const keyDownEvent = new KeyboardEvent('keydown', { key: '[' });
    tabletLayout.dispatchEvent(keyDownEvent);
    expect(store.toggleRail).not.toHaveBeenCalled();

    document.body.removeChild(input);
  });
});
