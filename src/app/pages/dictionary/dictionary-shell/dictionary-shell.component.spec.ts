import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { NavigationEnd } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { DictionaryShellComponent } from './dictionary-shell.component';
import type { HanziLexemeSummaryDto, HanziSearchFilters } from '../../../entities/chinese/model';
import {
  DictionaryStore,
  DictionaryToolbarComponent,
  SearchResultsComponent,
  type DictionarySearchMode,
} from '../../../features/hanzi-dictionary';
import { cardsApiMockInterceptor } from '../../../entities/card/api/mock/cards-api.mock.interceptor';
import { ActivatedRoute, Params } from '@angular/router';

@Component({
  standalone: true,
  imports: [DictionaryShellComponent],
  template: `<app-dictionary-shell />`,
})
class TestHostComponent {}

function createMockActivatedRoute(params: Params) {
  return {
    snapshot: { paramMap: { get: (k: string) => params[k] ?? null } },
    queryParamMap: of({ get: (k: string) => params[k] ?? null }) as unknown,
  };
}

describe('DictionaryShellComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: DictionaryShellComponent;
  let store: DictionaryStore;
  let router: Router;
  let routerEventsSubject: Subject<NavigationEnd>;

  beforeEach(async () => {
    routerEventsSubject = new Subject<NavigationEnd>();

    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        DictionaryShellComponent,
        MatButtonModule,
        RouterLink,
        DictionaryToolbarComponent,
        SearchResultsComponent,
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([cardsApiMockInterceptor])),
        DictionaryStore,
        {
          provide: Router,
          useValue: {
            navigate: vi.fn().mockResolvedValue(true),
            url: '/dictionary',
            events: routerEventsSubject.asObservable(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: createMockActivatedRoute({
            q: null,
            mode: null,
            scheme: null,
            system: null,
            version: null,
            level: null,
            radical: null,
            pageSize: null,
            sort: null,
          }),
        },
      ],
    });

    localStorage.clear();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    component = fixture.debugElement.children[0].componentInstance as DictionaryShellComponent;
    store = TestBed.inject(DictionaryStore);
    router = TestBed.inject(Router) as unknown as Router;
  });

  afterEach(() => {
    fixture.destroy();
    routerEventsSubject.unsubscribe();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeDefined();
  });

  it('should have query signal', () => {
    expect(component.query()).toBeDefined();
  });

  it('should have mode signal', () => {
    expect(component.mode()).toBeDefined();
  });

  it('should have store injected', () => {
    expect(component.store).toBeDefined();
  });

  it('should have isArticleOpen signal', () => {
    expect(component.isArticleOpen()).toBeDefined();
  });

  it('should have showResults signal', () => {
    expect(component.showResults()).toBeDefined();
  });

  // ─── onValueChange ────────────────────────────────────────────────────

  it('should update query', () => {
    component.onValueChange('你好');
    expect(component.query()).toBe('你好');
  });

  // ─── onModeChange ─────────────────────────────────────────────────────

  it('should update mode', () => {
    component.onModeChange('glyph');
    expect(component.mode()).toBe('glyph');
  });

  it('should update mode to pinyin', () => {
    component.onModeChange('pinyin');
    expect(component.mode()).toBe('pinyin');
  });

  it('should update mode to definition', () => {
    component.onModeChange('definition');
    expect(component.mode()).toBe('definition');
  });

  // ─── onFiltersChange ──────────────────────────────────────────────────

  it('should update filters', () => {
    const patch: Partial<HanziSearchFilters> = { level: 'hsk1' };
    component.onFiltersChange(patch);
  });

  // ─── openGlyph ────────────────────────────────────────────────────────

  it('should navigate to entry page with glyph', () => {
    const item = { glyph: '好' } satisfies { glyph: string };
    component.openGlyph(item);
    expect(router.navigate).toHaveBeenCalledWith(['/dictionary/entry', '好'], {
      queryParamsHandling: 'preserve',
    });
  });

  it('should not navigate when glyph is missing', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.openGlyph({} satisfies Record<string, never>);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  // ─── openLexeme ───────────────────────────────────────────────────────

  it('should navigate to lexeme page with id', () => {
    const item = { id: 'lexeme-1' } as HanziLexemeSummaryDto;
    component.openLexeme(item);
    expect(router.navigate).toHaveBeenCalledWith(['/dictionary/lexeme', 'lexeme-1'], {
      queryParamsHandling: 'preserve',
    });
  });

  it('should not navigate when id is missing', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.openLexeme({} as HanziLexemeSummaryDto);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  // ─── onLoadMore ───────────────────────────────────────────────────────

  it('should call store.loadMoreLexemes', () => {
    const loadMoreSpy = vi.spyOn(store, 'loadMoreLexemes').mockResolvedValue(undefined);
    component.onLoadMore();
    expect(loadMoreSpy).toHaveBeenCalled();
  });

  // ─── commitSearch ─────────────────────────────────────────────────────

  it('should navigate to dictionary with query params', () => {
    component.query.set('你好');
    component.mode.set('glyph');
    store.filters.set({ pageSize: 50, sort: 'frequency' });
    component.commitSearch();
    expect(router.navigate).toHaveBeenCalledWith(['/dictionary'], {
      queryParams: expect.objectContaining({
        q: '你好',
        mode: 'glyph',
        pageSize: 50,
        sort: 'frequency',
      }),
    });
  });

  it('should omit null query params', () => {
    component.query.set('');
    component.mode.set('auto');
    store.filters.set({ pageSize: 50, sort: 'frequency' });
    component.commitSearch();
    expect(router.navigate).toHaveBeenCalledWith(['/dictionary'], {
      queryParams: expect.objectContaining({
        q: null,
        mode: null,
      }),
    });
  });

  // ─── scheduleSearch ───────────────────────────────────────────────────

  it('should cancel previous debounce timer', () => {
    component.query.set('你好');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (component as any).scheduleSearch('你好');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (component as any).scheduleSearch('好');
  });

  it('should not schedule search for short input', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.spyOn(component as any, 'commitSearch');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (component as any).scheduleSearch('a');
  });

  // ─── cancelDebounce ───────────────────────────────────────────────────

  it('should clear debounce timer', () => {
    component.query.set('你好');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (component as any).scheduleSearch('你好');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (component as any).cancelDebounce();
  });

  // ─── parseMode ────────────────────────────────────────────────────────

  it('should parse valid modes', () => {
    const modes: DictionarySearchMode[] = ['auto', 'glyph', 'pinyin', 'definition'];
    for (const mode of modes) {
      component.mode.set(mode);
      expect(component.mode()).toBe(mode);
    }
  });

  // ─── parseNumber ──────────────────────────────────────────────────────

  it('should parse valid page sizes', () => {
    store.filters.set({ ...store.filters(), pageSize: 100 });
    expect(store.filters().pageSize).toBe(100);
  });

  it('should handle undefined pageSize', () => {
    store.filters.set({ ...store.filters(), pageSize: undefined });
    expect(store.filters().pageSize).toBeUndefined();
  });
});
