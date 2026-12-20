import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { HANZI_TOKENIZE_TOO_LONG, HanziLexiconApiService } from '../../../entities/chinese/api';
import type { HanziTokenDto } from '../../../entities/chinese/model';

type PhraseStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'too-long' | 'unavailable' | 'error';

/** Разбор произвольной фразы через токенизацию. */
@Component({
  selector: 'app-hanzi-phrase-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, RouterLink],
  template: `
    @if (status() === 'loading') {
      <div class="phrase-state">
        <mat-spinner diameter="36" />
        <span>Разбираем фразу…</span>
      </div>
    } @else if (status() === 'too-long') {
      <div class="phrase-state">
        <mat-icon>warning</mat-icon>
        <span>Фраза длиннее 2000 графем. Сократите текст.</span>
      </div>
    } @else if (status() === 'unavailable') {
      <div class="phrase-state">
        <mat-icon>cloud_off</mat-icon>
        <span>Разбор фразы временно недоступен.</span>
      </div>
    } @else if (status() === 'error') {
      <div class="phrase-state phrase-state--error">
        <mat-icon>error_outline</mat-icon>
        <span>Не удалось разобрать фразу.</span>
      </div>
    } @else if (status() === 'empty') {
      <div class="phrase-state">
        <mat-icon>text_fields</mat-icon>
        <span>Введите фразу в параметре <code>?text=</code>.</span>
      </div>
    } @else if (status() === 'ready') {
      <div class="phrase">
        <h1 class="phrase__title">{{ text() }}</h1>
        <div class="phrase__tokens">
          @for (token of tokens(); track token.start ?? $index) {
            @if (token.lexemeId) {
              <a class="phrase__token" [routerLink]="['/dictionary/lexeme', token.lexemeId]">
                <span class="phrase__token-text">{{ token.text }}</span>
                @if (token.lexeme?.pinyin) {
                  <span class="phrase__token-pinyin">{{ token.lexeme.pinyin }}</span>
                }
                @if (token.lexeme?.glossLearning) {
                  <span class="phrase__token-gloss">{{ token.lexeme.glossLearning }}</span>
                }
              </a>
            } @else if ((token.text?.length ?? 0) === 1) {
              <a class="phrase__token" [routerLink]="['/dictionary/entry', token.text]">
                <span class="phrase__token-text">{{ token.text }}</span>
              </a>
            } @else {
              <span class="phrase__token phrase__token--plain">
                <span class="phrase__token-text">{{ token.text }}</span>
              </span>
            }
          }
        </div>
      </div>
    }
  `,
  styles: `
    .phrase {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1rem;
    }

    .phrase__title {
      margin: 0;
      font-size: 1.5rem;
    }

    .phrase__tokens {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .phrase__token {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      min-width: 3rem;
      padding: 0.5rem 0.75rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
      color: inherit;
      text-decoration: none;
    }

    .phrase__token:hover,
    .phrase__token:focus-visible {
      background: var(--mat-sys-surface-container-high, #f2f2f2);
      outline: none;
    }

    .phrase__token--plain {
      cursor: default;
    }

    .phrase__token-text {
      font-size: 1.25rem;
    }

    .phrase__token-pinyin,
    .phrase__token-gloss {
      font-size: 0.7rem;
      opacity: 0.75;
    }

    .phrase-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 3rem 1rem;
      text-align: center;
      opacity: 0.9;
    }

    .phrase-state--error {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class HanziPhrasePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly lexiconApi = inject(HanziLexiconApiService);

  readonly text = signal('');
  readonly tokens = signal<HanziTokenDto[]>([]);
  readonly status = signal<PhraseStatus>('idle');

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      void this.load(params.get('text') ?? '');
    });
  }

  private async load(text: string): Promise<void> {
    this.text.set(text.trim());

    if (!text.trim()) {
      this.tokens.set([]);
      this.status.set('empty');
      return;
    }

    this.status.set('loading');
    try {
      const result = await this.lexiconApi.tokenize(text);
      this.tokens.set(result.tokens);
      this.status.set(result.tokens.length > 0 ? 'ready' : 'empty');
    } catch (error) {
      if (error instanceof Error && error.message === HANZI_TOKENIZE_TOO_LONG) {
        this.status.set('too-long');
        return;
      }
      if (error instanceof HttpErrorResponse && error.status === 503) {
        this.status.set('unavailable');
        return;
      }
      this.status.set('error');
    }
  }
}
