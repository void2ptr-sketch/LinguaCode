import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { HanziLexemePageComponent } from './hanzi-lexeme-page.component';
import type { HanziAudioDto, HanziLexemeDto } from '../../../entities/chinese/model';
import {
  ArticleCardsComponent,
  ArticleHeaderComponent,
  ArticleTabsComponent,
  DictionaryAudioService,
  DictionaryStore,
} from '../../../features/hanzi-dictionary';
import { cardsApiMockInterceptor } from '../../../entities/card/api/mock/cards-api.mock.interceptor';
import { ActivatedRoute, Params } from '@angular/router';

@Component({
  standalone: true,
  imports: [HanziLexemePageComponent],
  template: `<app-hanzi-lexeme-page />`,
})
class TestHostComponent {}

function createMockActivatedRoute(params: Params) {
  return {
    snapshot: { paramMap: { get: (k: string) => params[k] ?? null } },
    queryParamMap: of({ get: (k: string) => params[k] ?? null }) as unknown,
    paramMap: of({ get: (k: string) => (k === 'id' ? params[k] : null) }) as unknown,
  };
}

describe('HanziLexemePageComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: HanziLexemePageComponent;
  let store: DictionaryStore;
  let audio: DictionaryAudioService;
  let routerEventsSubject: Subject<unknown>;

  const mockLexeme: HanziLexemeDto = {
    id: 'lexeme-1',
    text: '你好',
    pinyin: 'nǐ hǎo',
    senses: [{ definitionRu: 'привет' }],
    audio: [{ readingKey: 'ni-hao', url: '/audio/ni-hao.mp3' }],
  };

  beforeEach(async () => {
    routerEventsSubject = new Subject();

    TestBed.configureTestingModule({
      imports: [
        TestHostComponent,
        HanziLexemePageComponent,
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
          useValue: createMockActivatedRoute({ id: 'lexeme-1', tab: null }),
        },
      ],
    });

    localStorage.clear();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    component = fixture.debugElement.children[0].componentInstance as HanziLexemePageComponent;
    store = TestBed.inject(DictionaryStore);
    audio = TestBed.inject(DictionaryAudioService);
    vi.spyOn(store, 'loadLexeme').mockResolvedValue(mockLexeme);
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

  it('should have lexeme signal', () => {
    expect(component.lexeme()).toBeNull();
  });

  it('should have activeTab signal', () => {
    expect(component.activeTab()).toBeDefined();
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

  it('should play header audio when subject is lexeme', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['lexeme'].set(mockLexeme);
    component.playHeaderAudio();
    expect(playSpy).toHaveBeenCalledWith(expect.objectContaining({ readingKey: 'ni-hao' }), '你好');
  });

  it('should skip audio play when subject is not lexeme', () => {
    component['lexeme'].set(null);
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component.playHeaderAudio();
    expect(playSpy).not.toHaveBeenCalled();
  });

  // ─── playCardAudio ────────────────────────────────────────────────────

  it('should play card audio with lexeme text fallback', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['lexeme'].set(mockLexeme);
    const audioDto: HanziAudioDto = { readingKey: 'test', url: '/audio/test.mp3' };
    component.playCardAudio(audioDto);
    expect(playSpy).toHaveBeenCalledWith(audioDto, '你好');
  });

  it('should use empty fallback when no subject', () => {
    const playSpy = vi.spyOn(audio, 'play').mockResolvedValue(undefined);
    component['lexeme'].set(null);
    const audioDto: HanziAudioDto = { readingKey: 'test', url: '/audio/test.mp3' };
    component.playCardAudio(audioDto);
    expect(playSpy).toHaveBeenCalledWith(audioDto, '');
  });

  // ─── load (private) ───────────────────────────────────────────────────

  it('should set not-found status when id is empty', async () => {
    await component['load']('');
    expect(component.status()).toBe('not-found');
  });

  it('should set not-found status when loadLexeme returns null', async () => {
    vi.spyOn(store, 'loadLexeme').mockResolvedValue(null);
    await component['load']('lexeme-1');
    expect(component.status()).toBe('not-found');
    expect(component.lexeme()).toBeNull();
  });

  it('should set lexeme and ready status when loadLexeme succeeds', async () => {
    await component['load']('lexeme-1');
    expect(component.status()).toBe('ready');
    expect(component.lexeme()).toEqual(mockLexeme);
  });

  it('should set error status when loadLexeme throws', async () => {
    vi.spyOn(store, 'loadLexeme').mockRejectedValue(new Error('Network error'));
    await component['load']('lexeme-1');
    expect(component.status()).toBe('error');
  });
});
