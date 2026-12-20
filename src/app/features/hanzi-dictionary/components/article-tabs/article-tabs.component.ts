import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import type { DictionaryArticleTab } from '../../types/dictionary-article.types';

type ArticleTabOption = { value: DictionaryArticleTab; label: string };

const ARTICLE_TABS: readonly ArticleTabOption[] = [
  { value: 'dict', label: 'DICT' },
  { value: 'stroke', label: 'STROKE' },
  { value: 'chars', label: 'CHARS' },
  { value: 'sents', label: 'SENTS' },
];

/** Вкладки статьи: DICT / STROKE / CHARS / SENTS. */
@Component({
  selector: 'app-dictionary-article-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <nav class="article-tabs" aria-label="Разделы статьи">
      @for (tab of visibleTabs(); track tab.value) {
        <button
          mat-button
          type="button"
          class="article-tabs__tab"
          [class.article-tabs__tab--active]="tab.value === active()"
          [attr.aria-current]="tab.value === active() ? 'page' : null"
          (click)="tabChange.emit(tab.value)"
        >
          {{ tab.label }}
        </button>
      }
    </nav>
  `,
  styles: `
    .article-tabs {
      display: flex;
      gap: 0.25rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
    }

    .article-tabs__tab {
      border-radius: 0;
      opacity: 0.7;
    }

    .article-tabs__tab--active {
      opacity: 1;
      font-weight: 700;
      border-bottom: 2px solid var(--mat-sys-primary, #005cbb);
    }
  `,
})
export class ArticleTabsComponent {
  readonly active = input<DictionaryArticleTab>('dict');
  readonly available = input<readonly DictionaryArticleTab[]>(['dict']);

  readonly tabChange = output<DictionaryArticleTab>();

  readonly visibleTabs = computed(() => {
    const available = new Set(this.available());
    return ARTICLE_TABS.filter((tab) => available.has(tab.value));
  });
}
