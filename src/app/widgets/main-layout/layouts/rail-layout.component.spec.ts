import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { signal } from '@angular/core';
import { RailLayoutComponent } from './rail-layout.component';
import { LayoutStore } from '../../../entities/layout/services/layout.store';
import { MODES } from '../../../entities/layout/models/modes';

describe('RailLayoutComponent', () => {
  let component: RailLayoutComponent;
  let fixture: ComponentFixture<RailLayoutComponent>;
  let store: Partial<LayoutStore>;

  beforeEach(async () => {
    store = {
      railCollapsed: signal(false),
      railWidth: signal(216),
      panelCollapsed: signal(false),
      panelWidth: signal(240),
      isMobile: signal(false),
      isTablet: signal(false),
      isDesktop: signal(true),
      focusMode: signal(false),
      availableModes: signal(MODES),
      activeMode: signal(MODES[0]),
      activeNavItem: signal(null),
      activeModeCode: signal('learning'),
      topModes: signal(MODES.filter((m) => m.group === 'top')),
      bottomModes: signal(MODES.filter((m) => m.group === 'bottom')),
      toggleRail: jasmine.createSpy(),
      togglePanel: jasmine.createSpy(),
      toggleFocusMode: jasmine.createSpy(),
      navigateToItem: jasmine.createSpy(),
      navigateToModeDefault: jasmine.createSpy(),
    };

    await TestBed.configureTestingModule({
      imports: [RailLayoutComponent, RouterTestingModule, MatIconModule, MatTooltipModule],
      providers: [{ provide: LayoutStore, useValue: store }],
    }).compileComponents();

    fixture = TestBed.createComponent(RailLayoutComponent);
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

  it('should toggle panel on click panel-tab', () => {
    store.panelCollapsed!.set(true);
    fixture.detectChanges();

    const tab = fixture.nativeElement.querySelector('.panel-tab');
    expect(tab).toBeTruthy();
    tab.click();
    expect(store.togglePanel).toHaveBeenCalled();
  });

  it('should handle keyboard shortcuts', () => {
    const railLayout = fixture.nativeElement.querySelector('.rail-layout');

    const keyDownEvent = new KeyboardEvent('keydown', { key: '[' });
    railLayout.dispatchEvent(keyDownEvent);
    expect(store.toggleRail).toHaveBeenCalled();

    (store.toggleRail as jasmine.Spy).calls.reset();

    const keyDownEvent2 = new KeyboardEvent('keydown', { key: ']' });
    railLayout.dispatchEvent(keyDownEvent2);
    expect(store.togglePanel).toHaveBeenCalled();
  });

  it('should not handle keyboard shortcuts when in input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const railLayout = fixture.nativeElement.querySelector('.rail-layout');
    const keyDownEvent = new KeyboardEvent('keydown', { key: '[' });
    railLayout.dispatchEvent(keyDownEvent);
    expect(store.toggleRail).not.toHaveBeenCalled();

    document.body.removeChild(input);
  });
});
