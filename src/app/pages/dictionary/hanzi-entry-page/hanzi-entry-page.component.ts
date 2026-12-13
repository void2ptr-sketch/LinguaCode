import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import type { HanziAudioDto, HanziEntryDto } from '../../../entities/chinese/model';
import {
  ArticleCardsComponent,
  ArticleHeaderComponent,
  ArticleTabsComponent,
  DictionaryAudioService,
  DictionaryStore,
  articleLevels,
  buildArticle,
  type DictionaryArticleContext,
  type DictionaryArticleOrigin,
  type DictionaryArticleStatus,
  type DictionaryArticleTab,
  type DictionaryCard,
  type DictionarySubject,
} from '../../../features/hanzi-dictionary';

const ORIGINS: readonly DictionaryArticleOrigin[] = [
  'search-glyph',
  'search-pinyin',
  'search-definition',
  'radical',
  'component-link',
  'phrase-token',
  'history',
];

/** Статья иероглифа. */
@Component({
  selector: 'app-hanzi-entry-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
    ArticleHeaderComponent,
    ArticleTabsComponent,
    ArticleCardsComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <div class="entry-state">
        <mat-spinner diameter="36" />
        <span>Загружаем статью…</span>
      </div>
    } @else if (status() === 'not-found') {
      <div class="entry-state">
        <mat-icon>search_off</mat-icon>
        <span>Иероглиф не найден в словаре.</span>
        <a mat-stroked-button routerLink="/dictionary">Вернуться к поиску</a>
      </div>
    } @else if (status() === 'error') {
      <div class="entry-state entry-state--error">
        <mat-icon>error_outline</mat-icon>
        <span>Не удалось загрузить статью. Попробуйте позже.</span>
      </div>
    } @else if (subject(); as current) {
      <div class="entry">
        <app-dictionary-article-header
          [subject]="current"
          [levels]="levels()"
          (playAudio)="playHeaderAudio()"
        />
        <app-dictionary-article-tabs
          [active]="activeTab()"
          [available]="availableTabs()"
          (tabChange)="setTab($event)"
        />
        <app-dictionary-article-cards
          [cards]="visibleCards()"
          (openGlyph)="openGlyph($event)"
          (playAudio)="playCardAudio($event)"
        />
      </div>
    }
  `,
  styles: `
    .entry {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .entry-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 3rem 1rem;
      text-align: center;
      opacity: 0.9;
    }

    .entry-state--error {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class HanziEntryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(DictionaryStore);
  private readonly audio = inject(DictionaryAudioService);

  readonly entry = signal<HanziEntryDto | null>(null);
  readonly status = signal<DictionaryArticleStatus>('loading');
  readonly activeTab = signal<DictionaryArticleTab>('dict');
  readonly origin = signal<DictionaryArticleOrigin>('search-glyph');

  readonly subject = computed((): DictionarySubject | null => {
    const entry = this.entry();
    return entry ? { kind: 'glyph', entry } : null;
  });

  readonly levels = computed(() => {
    const subject = this.subject();
    return subject ? articleLevels(subject) : [];
  });

  readonly cards = computed((): DictionaryCard[] => {
    const subject = this.subject();
    if (!subject || subject.kind !== 'glyph') {
      return [];
    }
    const context: DictionaryArticleContext = { origin: this.origin() };
    return buildArticle(subject, context, this.store.visitedAt('glyph', subject.entry.glyph ?? ''));
  });

  readonly availableTabs = computed((): DictionaryArticleTab[] => {
    const cards = this.cards();
    const tabs: DictionaryArticleTab[] = ['dict'];
    if (cards.some((card) => card.kind === 'glyph')) {
      tabs.push('stroke');
    }
    if (
      cards.some(
        (card) =>
          card.kind === 'composition' || card.kind === 'variants' || card.kind === 'relations',
      )
    ) {
      tabs.push('chars');
    }
    if (cards.some((card) => card.kind === 'examples')) {
      tabs.push('sents');
    }
    return tabs;
  });

  readonly visibleCards = computed((): DictionaryCard[] => {
    const tab = this.activeTab();
    const kindsByTab: Record<DictionaryArticleTab, readonly DictionaryCard['kind'][]> = {
      dict: ['meanings', 'levels', 'audio', 'license', 'history'],
      stroke: ['glyph'],
      chars: ['composition', 'variants', 'relations'],
      sents: ['examples'],
    };
    const allowed = new Set(kindsByTab[tab]);
    return this.cards().filter((card) => allowed.has(card.kind));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const tab = params.get('tab');
      if (tab === 'stroke' || tab === 'chars' || tab === 'sents' || tab === 'dict') {
        this.activeTab.set(tab);
      } else {
        this.activeTab.set('dict');
      }

      const from = params.get('from');
      this.origin.set(
        ORIGINS.includes(from as DictionaryArticleOrigin)
          ? (from as DictionaryArticleOrigin)
          : params.get('q') && /[a-zü]/iu.test(params.get('q') ?? '')
            ? 'search-pinyin'
            : 'search-glyph',
      );
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      void this.load(params.get('glyph') ?? '');
    });
  }

  setTab(tab: DictionaryArticleTab): void {
    this.activeTab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
    });
  }

  openGlyph(glyph: string): void {
    void this.router.navigate(['/dictionary/entry', glyph], {
      queryParamsHandling: 'preserve',
    });
  }

  playHeaderAudio(): void {
    const subject = this.subject();
    if (!subject || subject.kind !== 'glyph') {
      return;
    }
    const entry = subject.entry;
    const primary = (entry.readings ?? []).find((reading) => reading.primary);
    const audio =
      (entry.audio ?? []).find((item) => item.readingKey === primary?.readingKey) ??
      (entry.audio ?? [])[0];
    void this.audio.play(audio, entry.glyph ?? '');
  }

  playCardAudio(audio: HanziAudioDto): void {
    const subject = this.subject();
    const fallback = subject?.kind === 'glyph' ? (subject.entry.glyph ?? '') : '';
    void this.audio.play(audio, fallback);
  }

  private async load(glyph: string): Promise<void> {
    if (!glyph.trim()) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    try {
      const entry = await this.store.loadEntry(glyph);
      if (!entry) {
        this.entry.set(null);
        this.status.set('not-found');
        return;
      }

      this.entry.set(entry);
      this.status.set('ready');
      this.store.remember({
        kind: 'glyph',
        id: entry.glyph ?? glyph,
        title: entry.glyph ?? glyph,
        subtitle:
          (entry.readings ?? []).find((reading) => reading.primary)?.value ??
          (entry.senses ?? [])[0]?.definitionRu ??
          '',
        visitedAt: new Date().toISOString(),
      });
    } catch {
      this.status.set('error');
    }
  }
}
