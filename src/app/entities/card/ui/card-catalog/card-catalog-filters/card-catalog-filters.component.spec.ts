import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { CardCatalogFiltersComponent } from './card-catalog-filters.component';
import { CardCatalogSearchStore } from '../../../lib/store/card-catalog-search.store';
import { CardSearchService } from '../../../search/card-search.service';
import { CatalogService } from '../../../api/catalog.service';
import { TagsService } from '../../../api/tags.service';
import { UserStore } from '../../../../user/model/user.store';
import { LanguageService } from '../../../../language-pair/services/language.service';
import type { ContentLanguage } from '../../../model';

describe('CardCatalogFiltersComponent', () => {
  let component: CardCatalogFiltersComponent;
  let store: CardCatalogSearchStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardCatalogFiltersComponent],
      providers: [
        CardCatalogSearchStore,
        // The store triggers a search on every filter change. Stub the search
        // service so the unit test does not perform real HTTP requests.
        {
          provide: CardSearchService,
          useValue: {
            loading: signal(false),
            error: signal<string | null>(null),
            search: vi.fn().mockResolvedValue({ items: [], totalItems: 0, facets: null }),
          },
        },
        {
          provide: CatalogService,
          useValue: {
            loaded: signal(true),
            difficulties: signal([
              { code: 'beginner', label: 'Начальный' },
              { code: 'intermediate', label: 'Средний' },
              { code: 'advanced', label: 'Продвинутый' },
            ]),
            cardKinds: signal([
              { code: 'select', label: 'Выбор ответа' },
              { code: 'memory', label: 'Запоминание' },
              { code: 'keyboard', label: 'Клавиатура' },
            ]),
          },
        },
        {
          provide: TagsService,
          useValue: {
            loaded: signal(true),
            tagLabels: signal({
              greetings: 'Приветствия',
              vocabulary: 'Лексика',
            }),
            getLabel: (tag: string) => tag,
          },
        },
        {
          provide: UserStore,
          useValue: {
            languagePairs: signal([
              {
                id: 'pair-1',
                pair: { known: 'ru' as ContentLanguage, learning: 'en' as ContentLanguage },
                createdAt: '2024-01-01T00:00:00Z',
              },
              {
                id: 'pair-2',
                pair: { known: 'en' as ContentLanguage, learning: 'ru' as ContentLanguage },
                createdAt: '2024-01-02T00:00:00Z',
              },
            ]),
          },
        },
        {
          provide: LanguageService,
          useValue: {
            findByCode: (code: string) => {
              const names: Record<string, { displayName: string }> = {
                ru: { displayName: 'Русский' },
                en: { displayName: 'English' },
              };
              return names[code] ?? null;
            },
          },
        },
      ],
    }).compileComponents();

    store = TestBed.inject(CardCatalogSearchStore);
    component = TestBed.createComponent(CardCatalogFiltersComponent).componentInstance;
  });

  it('should create', () => {
    expect(component).toBeDefined();
  });

  it('should inject CardCatalogSearchStore', () => {
    expect(component.store).toBe(store);
  });

  it('should expose difficulties from CatalogService', () => {
    const difficulties = component.difficulties();
    expect(difficulties).toContain('beginner');
    expect(difficulties).toContain('intermediate');
    expect(difficulties).toContain('advanced');
  });

  it('should expose difficultyLabels from CatalogService', () => {
    const labels = component.difficultyLabels();
    expect(labels['beginner']).toBe('Начальный');
    expect(labels['intermediate']).toBe('Средний');
    expect(labels['advanced']).toBe('Продвинутый');
  });

  it('should expose kindLabels from CatalogService', () => {
    const labels = component.kindLabels();
    expect(labels['select']).toBe('Выбор ответа');
    expect(labels['memory']).toBe('Запоминание');
    expect(labels['keyboard']).toBe('Клавиатура');
  });

  it('should expose tagLabels from TagsService', () => {
    const labels = component.tagLabels();
    expect(labels['greetings']).toBe('Приветствия');
  });

  it('should expose getTagLabel method', () => {
    expect(typeof component.getTagLabel).toBe('function');
    expect(component.getTagLabel('test-tag')).toBe('test-tag');
  });

  describe('facets computed', () => {
    it('should return null when store facets are empty', () => {
      const facets = component.facets();
      expect(facets).toBeNull();
    });
  });

  describe('tagGroups computed', () => {
    it('should return empty array when facets are null', () => {
      const tagGroups = component.tagGroups();
      expect(Array.isArray(tagGroups)).toBe(true);
      expect(tagGroups.length).toBe(0);
    });
  });

  describe('onQueryInput', () => {
    it('should call store.setQuery with the provided value', () => {
      const spy = vi.spyOn(store, 'setQuery');
      component.onQueryInput('test query');
      expect(spy).toHaveBeenCalledWith('test query');
    });
  });

  describe('onDifficultyChange', () => {
    it('should call store.setDifficulty with the provided value', () => {
      const spy = vi.spyOn(store, 'setDifficulty');
      component.onDifficultyChange('beginner');
      expect(spy).toHaveBeenCalledWith('beginner');
    });

    it('should call store.setDifficulty with null', () => {
      const spy = vi.spyOn(store, 'setDifficulty');
      component.onDifficultyChange(null);
      expect(spy).toHaveBeenCalledWith(null);
    });
  });

  describe('onCourseChange', () => {
    it('should call store.setCourse with the provided courseId', async () => {
      const spy = vi.spyOn(store, 'setCourse').mockResolvedValue(undefined);
      await component.onCourseChange('course-123');
      expect(spy).toHaveBeenCalledWith('course-123');
    });
  });

  describe('onLessonChange', () => {
    it('should call store.setLesson with the provided lessonId', async () => {
      const spy = vi.spyOn(store, 'setLesson').mockResolvedValue(undefined);
      await component.onLessonChange('lesson-456');
      expect(spy).toHaveBeenCalledWith('lesson-456');
    });
  });

  describe('onScenarioChange', () => {
    it('should call store.setScenario with the provided scenarioId', () => {
      const spy = vi.spyOn(store, 'setScenario');
      component.onScenarioChange('scenario-789');
      expect(spy).toHaveBeenCalledWith('scenario-789');
    });
  });

  describe('isKindSelected', () => {
    it('should return true when kind is in selectedKinds', () => {
      store.selectedKinds.set(['select', 'keyboard']);
      expect(component.isKindSelected('select')).toBe(true);
    });

    it('should return false when kind is not in selectedKinds', () => {
      store.selectedKinds.set(['select']);
      expect(component.isKindSelected('keyboard')).toBe(false);
    });
  });

  describe('isTagSelected', () => {
    it('should return true when tag is in selectedTags', () => {
      store.selectedTags.set(['theme-1', 'tag-2']);
      expect(component.isTagSelected('theme-1')).toBe(true);
    });

    it('should return false when tag is not in selectedTags', () => {
      store.selectedTags.set(['theme-1']);
      expect(component.isTagSelected('tag-2')).toBe(false);
    });
  });

  describe('toggleKind', () => {
    it('should call store.toggleKind with the provided kind', () => {
      const spy = vi.spyOn(store, 'toggleKind');
      component.toggleKind('select');
      expect(spy).toHaveBeenCalledWith('select');
    });
  });

  describe('toggleTag', () => {
    it('should call store.toggleTag with the provided tag', () => {
      const spy = vi.spyOn(store, 'toggleTag');
      component.toggleTag('my-tag');
      expect(spy).toHaveBeenCalledWith('my-tag');
    });
  });

  describe('clearFilters', () => {
    it('should call store.clearFilters', () => {
      const spy = vi.spyOn(store, 'clearFilters');
      component.clearFilters();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('onLanguagePairChange', () => {
    it('should call store.applyLanguagePair with the selected pairId', async () => {
      const spy = vi.spyOn(store, 'applyLanguagePair').mockResolvedValue(undefined);
      await component.onLanguagePairChange('pair-1');
      expect(spy).toHaveBeenCalledWith('pair-1');
    });

    it('should call store.applyLanguagePair with null to clear', async () => {
      const spy = vi.spyOn(store, 'applyLanguagePair').mockResolvedValue(undefined);
      await component.onLanguagePairChange(null);
      expect(spy).toHaveBeenCalledWith(null);
    });
  });

  describe('selectedLanguagePairId', () => {
    it('should reflect store.selectedLanguagePairId', () => {
      store.selectedLanguagePairId.set('pair-1');
      expect(component.selectedLanguagePairId()).toBe('pair-1');
    });
  });

  describe('userLanguagePairs', () => {
    it('should return pairs from userStore', () => {
      const pairs = component.userLanguagePairs();
      expect(pairs).toHaveLength(2);
      expect(pairs[0].id).toBe('pair-1');
    });
  });

  describe('getPairLabel', () => {
    it('should return formatted label when languages are found', () => {
      const label = component.getPairLabel({
        pair: { known: 'ru', learning: 'en' },
      });
      expect(label).toBe('Русский → English');
    });

    it('should fallback to code when language is not found', () => {
      const label = component.getPairLabel({
        pair: { known: 'xx', learning: 'yy' },
      });
      expect(label).toBe('xx → yy');
    });

    it('should fallback known language when only known is not found', () => {
      const label = component.getPairLabel({
        pair: { known: 'xx', learning: 'en' },
      });
      expect(label).toBe('xx → English');
    });

    it('should fallback learning language when only learning is not found', () => {
      const label = component.getPairLabel({
        pair: { known: 'ru', learning: 'yy' },
      });
      expect(label).toBe('Русский → yy');
    });
  });
});
