import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';

import { RoleService } from '../../../entities/auth';
import { IpaDictionaryStore, IpaHelpStore } from '../../../features/ipa-dictionary';
import { IpaShellComponent, selectActiveSubTab, SUBTABS } from './ipa-shell.component';

/** Маршрут-заглушка, чтобы навигация в тестах матчилась. */
const TEST_ROUTES = [{ path: '**', children: [] }];

type Harness = {
  fixture: ComponentFixture<IpaShellComponent>;
  element: HTMLElement;
};

const createHarness = async (url: string, canCreateContent: boolean): Promise<Harness> => {
  const canCreate = signal(canCreateContent);
  const store = {
    mode: signal<'simple' | 'pro'>('simple'),
    symbolDetails: signal(null),
    similarSymbols: signal([]),
    selectedSymbol: signal<string | null>(null),
    clearSymbol: vi.fn(),
    selectSymbol: vi.fn(),
    setMode: vi.fn(),
  };
  const help = {
    activeTermId: signal<string | null>(null),
    open: vi.fn(),
    close: vi.fn(),
  };

  TestBed.configureTestingModule({
    imports: [IpaShellComponent],
    providers: [
      provideRouter(TEST_ROUTES),
      { provide: IpaDictionaryStore, useValue: store },
      { provide: IpaHelpStore, useValue: help },
      { provide: RoleService, useValue: { canCreateContent: canCreate } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
    ],
  });

  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);

  const fixture = TestBed.createComponent(IpaShellComponent);
  fixture.detectChanges();

  return { fixture, element: fixture.nativeElement as HTMLElement };
};

const subtabLabels = (element: HTMLElement): string[] =>
  Array.from(element.querySelectorAll('.ipa-shell__subtab')).map((item) =>
    (item.textContent ?? '').trim(),
  );

describe('selectActiveSubTab', () => {
  it('picks the longest matching path', () => {
    const tabs = SUBTABS.tools;
    expect(selectActiveSubTab('/dictionary/ipa/tools/check/summary', tabs)).toBe(
      'tools/check/summary',
    );
    expect(selectActiveSubTab('/dictionary/ipa/tools/check', tabs)).toBe('tools/check');
    expect(selectActiveSubTab('/dictionary/ipa/tools/check/coverage', tabs)).toBe(
      'tools/check/coverage',
    );
  });

  it('ignores query params and hashes', () => {
    expect(
      selectActiveSubTab('/dictionary/ipa/consonants/other?mode=pro', SUBTABS.consonants),
    ).toBe('consonants/other');
    expect(selectActiveSubTab('/dictionary/ipa/consonants/grid#top', SUBTABS.consonants)).toBe(
      'consonants/grid',
    );
  });

  it('returns null for unknown paths', () => {
    expect(selectActiveSubTab('/dictionary/ipa/unknown', SUBTABS.vowels)).toBeNull();
    expect(selectActiveSubTab('/dictionary/ipa/vowels/pivot', [])).toBeNull();
  });
});

describe('IpaShellComponent sub-navigation', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders vowel subtabs', async () => {
    const { element } = await createHarness('/dictionary/ipa/vowels/pivot', false);

    expect(subtabLabels(element)).toEqual(['Настенная таблица', 'Сетка']);
  });

  it('renders consonant subtabs', async () => {
    const { element } = await createHarness('/dictionary/ipa/consonants/pivot', false);

    expect(subtabLabels(element)).toEqual([
      'Настенная таблица',
      'Сетка',
      'Прочие знаки',
      'Непульмонические',
    ]);
  });

  it('renders catalog subtabs', async () => {
    const { element } = await createHarness('/dictionary/ipa/inventory', false);

    expect(subtabLabels(element)).toEqual(['Все фонемы', 'Инвентарь', 'Сегментация']);
  });

  it('does not render subtabs for suprasegmental', async () => {
    const { element } = await createHarness('/dictionary/ipa/suprasegmental', true);

    expect(element.querySelector('.ipa-shell__subnav')).toBeNull();
  });

  it('renders tools subtabs for authors', async () => {
    const { element } = await createHarness('/dictionary/ipa/tools/check', true);

    expect(subtabLabels(element)).toEqual(['Сверка', 'Сводка', 'Вне инвентаря', 'Покрытие']);
  });

  it('hides tools subtabs without the author role', async () => {
    const { element } = await createHarness('/dictionary/ipa/tools/check', false);

    expect(element.querySelector('.ipa-shell__subnav')).toBeNull();
  });

  it('marks only the longest matching subtab as active', async () => {
    const { element } = await createHarness('/dictionary/ipa/tools/check/summary', true);

    const active = Array.from(element.querySelectorAll('.ipa-shell__subtab.is-active')).map(
      (item) => (item.textContent ?? '').trim(),
    );

    expect(active).toEqual(['Сводка']);
    const summary = Array.from(element.querySelectorAll('.ipa-shell__subtab')).find(
      (item) => (item.textContent ?? '').trim() === 'Сводка',
    );
    expect(summary?.getAttribute('aria-current')).toBe('page');
  });
});
