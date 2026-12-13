import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import type { HanziAudioDto, HanziLexemeDto } from '../../../entities/chinese/model';
import {
  ArticleCardsComponent,
  ArticleHeaderComponent,
  ArticleTabsComponent,
  DictionaryAudioService,
  DictionaryStore,
  articleLevels,
  buildArticle,
  type DictionaryArticleContext,
  type DictionaryArticleStatus,
  type DictionaryArticleTab,
  type DictionaryCard,
  type DictionarySubject,
} from '../../../features/hanzi-dictionary';

/** Статья слова/лексемы. */
@Component({
  selector: 'app-hanzi-lexeme-page',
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
      <div class="lexeme-state">
        <mat-spinner diameter="36" />
        <span>Загружаем статью…</span>
      </div>
    } @else if (status() === 'not-found') {
      <div class="lexeme-state">
        <mat-icon>search_off</mat-icon>
        <span>Слово не найдено в словаре.</span>
        <a mat-stroked-button routerLink="/dictionary">Вернуться к поиску</a>
      </div>
    } @else if (status() === 'error') {
      <div class="lexeme-state lexeme-state--error">
        <mat-icon>error_outline</mat-icon>
        <span>Не удалось загрузить статью. Попробуйте позже.</span>
      </div>
    } @else if (subject(); as current) {
      <div class="lexeme">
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
    .lexeme {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .lexeme-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 3rem 1rem;
      text-align: center;
      opacity: 0.9;
    }

    .lexeme-state--error {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class HanziLexemePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(DictionaryStore);
  private readonly audio = inject(DictionaryAudioService);

  readonly lexeme = signal<HanziLexemeDto | null>(null);
  readonly status = signal<DictionaryArticleStatus>('loading');
  readonly activeTab = signal<DictionaryArticleTab>('dict');

  readonly subject = computed((): DictionarySubject | null => {
    const lexeme = this.lexeme();
    return lexeme ? { kind: 'lexeme', lexeme } : null;
  });

  readonly levels = computed(() => {
    const subject = this.subject();
    return subject ? articleLevels(subject) : [];
  });

  readonly cards = computed((): DictionaryCard[] => {
    const subject = this.subject();
    if (!subject || subject.kind !== 'lexeme') {
      return [];
    }
    const context: DictionaryArticleContext = { origin: 'search-glyph' };
    return buildArticle(subject, context, this.store.visitedAt('lexeme', subject.lexeme.id ?? ''));
  });

  readonly availableTabs = computed((): DictionaryArticleTab[] => {
    const cards = this.cards();
    const tabs: DictionaryArticleTab[] = ['dict'];
    if (cards.some((card) => card.kind === 'composition')) {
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
      stroke: [],
      chars: ['composition', 'variants', 'relations'],
      sents: ['examples'],
    };
    const allowed = new Set(kindsByTab[tab]);
    return this.cards().filter((card) => allowed.has(card.kind));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const tab = params.get('tab');
      this.activeTab.set(tab === 'chars' || tab === 'sents' || tab === 'dict' ? tab : 'dict');
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      void this.load(params.get('id') ?? '');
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
    if (!subject || subject.kind !== 'lexeme') {
      return;
    }
    const lexeme = subject.lexeme;
    void this.audio.play((lexeme.audio ?? [])[0], lexeme.text ?? '');
  }

  playCardAudio(audio: HanziAudioDto): void {
    const subject = this.subject();
    void this.audio.play(audio, subject?.kind === 'lexeme' ? (subject.lexeme.text ?? '') : '');
  }

  private async load(id: string): Promise<void> {
    if (!id.trim()) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    try {
      const lexeme = await this.store.loadLexeme(id);
      if (!lexeme) {
        this.lexeme.set(null);
        this.status.set('not-found');
        return;
      }

      this.lexeme.set(lexeme);
      this.status.set('ready');
      this.store.remember({
        kind: 'lexeme',
        id: lexeme.id ?? id,
        title: lexeme.text ?? id,
        subtitle: lexeme.pinyin ?? (lexeme.senses ?? [])[0]?.definitionRu ?? '',
        visitedAt: new Date().toISOString(),
      });
    } catch {
      this.status.set('error');
    }
  }
}
