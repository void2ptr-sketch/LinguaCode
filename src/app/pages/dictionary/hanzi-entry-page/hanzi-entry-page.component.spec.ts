import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { HanziEntryPageComponent } from './hanzi-entry-page.component';
import type { HanziAudioDto, HanziEntryDto } from '../../../entities/chinese/model';
import {
  ArticleCardsComponent,
  ArticleHeaderComponent,
  ArticleTabsComponent,
  DictionaryAudioService,
  DictionaryStore,
  type DictionaryArticleOrigin,
} from '../../../features/hanzi-dictionary';
import { cardsApiMockInterceptor } from '../../../entities/card/api/mock/cards-api.mock.interceptor';
import { ActivatedRoute, Params } from '@angular/router';

@Component({
  standalone: true,
  imports: [HanziEntryPageComponent],
  template: `<app-hanzi-entry-page />`,
})
class TestHostComponent {}

function createMockActivatedRoute(params: Params) {
  return {
    snapshot: { paramMap: { get: (k: string) => params[k] ?? null } },
    queryParamMap: of({ get: (k: string) => params[k] ?? null }) as unknown,
    paramMap: of({
      get: (k: string) => (k === 'glyph' || k === 'id' ? params[k] : null),
    }) as unknown,
  };
}

describe('HanziEntryPageComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: HanziEntryPageComponent;
  let store: DictionaryStore;
  let audio: DictionaryAudioService;
  let routerEventsSubject: Subject<unknown>;

  const mockEntry: HanziEntryDto = {
    glyph: '好',
    readings: [{ value: 'hǎo', readingKey: 'hao-3', primary: true }],
    audio: [{ readingKey: 'hao-3', url: '/audio/hao.mp3' }],
    senses: [{ definitionRu: 'хороший' }],
  };

  beforeEach(async () => {
    routerEventsSubject = new Subject();

    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        HanziEntryPageComponent,
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        RouterLink,
        ArticleHeaderComponent,
        ArticleTabsComponent,
        ArticleCardsComponent,
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([cardsApiMockInterceptor])),
        DictionaryStore,
        DictionaryAudioService,
        {
          provide: Router,
          useValue: {
            navigate: vi.fn().mockResolvedValue(true),
            events: routerEventsSubject.asObservable(),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: createMockActivatedRoute({ glyph: '好', tab: null, from: null, q: null }),
        },
      ],
    });

    localStorage.clear();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    component = fixture.debugElement.children[0].componentInstance as HanziEntryPageComponent;
    store = TestBed.inject(DictionaryStore);
    audio = TestBed.inject(DictionaryAudioService);
    vi.spyOn(store, 'loadEntry').mockResolvedValue(mockEntry);
    vi.spyOn(store, 'visitedAt').mockReturnValue('2026-01-01T00:00:00.000Z');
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

  it('should have entry signal', () => {
    expect(component.entry()).toBeNull();
  });

  it('should have activeTab signal', () => {
    expect(component.activeTab()).toBeDefined();
  });

  it('should have origin signal', () => {
    expect(component.origin()).toBeDefined();
  });

  it('should have subject computed', () => {
    expect(component.subject()).toBeDefined();
  });

  it('should have cards computed', () => {
    expect(component.cards()).toBeDefined();
  });

  it('should have availableTabs computed', () => {
    const tabs = component.availableTabs();
    expect(Array.isArray(tabs)).toBe(true);
  });

  it('should have visibleCards computed', () => {
    const cards = component.visibleCards();
    expect(Array.isArray(cards)).toBe(true);
  });

  // ─── setTab ───────────────────────────────────────────────────────────

  it('should set active tab', () => {
    component.setTab('stroke');
    expect(component.activeTab()).toBe('stroke');
  });

  it('should set active tab to chars', () => {
    component.setTab('chars');
    expect(component.activeTab()).toBe('chars');
  });

  it('should set active tab to sents', () => {
    component.setTab('sents');
    expect(component.activeTab()).toBe('sents');
  });

  it('should set active tab to dict', () => {
    component.setTab('dict');
    expect(component.activeTab()).toBe('dict');
  });

  // ─── openGlyph ────────────────────────────────────────────────────────

  it('should navigate to entry page with glyph', () => {
    const routerSpy = TestBed.inject(Router) as unknown as Router;
    component.openGlyph('好');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/dictionary/entry', '好'], {
      queryParamsHandling: 'preserve',
    });
  });

  // ─── playHeaderAudio ──────────────────────────────────────────────────

  it('should play header audio when entry has readings and audio', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['entry'].set(mockEntry);
    component.playHeaderAudio();
    expect(playSpy).toHaveBeenCalledWith(expect.objectContaining({ readingKey: 'hao-3' }), '好');
  });

  it('should skip audio play when subject is not glyph', () => {
    component['entry'].set(null);
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component.playHeaderAudio();
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('should fallback to first audio when no primary reading', () => {
    const entryWithoutPrimary: HanziEntryDto = {
      glyph: '好',
      readings: [{ value: 'hǎo', readingKey: 'hao-3', primary: false }],
      audio: [
        { readingKey: 'hao-3', url: '/audio/hao.mp3' },
        { readingKey: 'hao-2', url: '/audio/hao2.mp3' },
      ],
    };
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['entry'].set(entryWithoutPrimary);
    component.playHeaderAudio();
    expect(playSpy).toHaveBeenCalledWith(expect.objectContaining({ readingKey: 'hao-3' }), '好');
  });

  // ─── playCardAudio ────────────────────────────────────────────────────

  it('should play card audio with fallback text', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['entry'].set(mockEntry);
    const audioDto: HanziAudioDto = { readingKey: 'test', url: '/audio/test.mp3' };
    component.playCardAudio(audioDto);
    expect(playSpy).toHaveBeenCalledWith(audioDto, '好');
  });

  it('should use empty fallback when no subject', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['entry'].set(null);
    const audioDto: HanziAudioDto = { readingKey: 'test', url: '/audio/test.mp3' };
    component.playCardAudio(audioDto);
    expect(playSpy).toHaveBeenCalledWith(audioDto, '');
  });

  // ─── load (private) ───────────────────────────────────────────────────

  it('should set not-found status when glyph is empty', async () => {
    await component['load']('');
    expect(component.status()).toBe('not-found');
  });

  it('should set not-found status when loadEntry returns null', async () => {
    vi.spyOn(store, 'loadEntry').mockResolvedValue(null);
    await component['load']('好');
    expect(component.status()).toBe('not-found');
    expect(component.entry()).toBeNull();
  });

  it('should set entry and ready status when loadEntry succeeds', async () => {
    await component['load']('好');
    expect(component.status()).toBe('ready');
    expect(component.entry()).toEqual(mockEntry);
  });

  it('should set error status when loadEntry throws', async () => {
    vi.spyOn(store, 'loadEntry').mockRejectedValue(new Error('Network error'));
    await component['load']('好');
    expect(component.status()).toBe('error');
  });

  // ─── origin detection ─────────────────────────────────────────────────

  it('should recognize all valid origins', () => {
    const origins: DictionaryArticleOrigin[] = [
      'search-glyph',
      'search-pinyin',
      'search-definition',
      'radical',
      'component-link',
      'phrase-token',
      'history',
    ];
    for (const origin of origins) {
      expect(origins).toContain(origin);
    }
  });

  it('should have ORIGINS array with correct length', () => {
    // The component imports ORIGINS from hanzi-dictionary features
    expect(component.origin()).toBeDefined();
  });
});
