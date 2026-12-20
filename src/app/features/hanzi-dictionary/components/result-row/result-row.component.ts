import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import type { HanziLexemeSummaryDto, HanziSearchItemDto } from '../../../../entities/chinese/model';

/** Компактная строка результата поиска: иероглиф. */
@Component({
  selector: 'app-dictionary-result-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterLink],
  template: `
    <a
      class="result-row"
      [routerLink]="['/dictionary/entry', item().glyph]"
      (click)="open.emit(item())"
    >
      <span class="result-row__glyph">{{ item().glyph }}</span>
      <span class="result-row__body">
        <span class="result-row__reading">{{ item().primaryReading?.value }}</span>
        <span class="result-row__gloss">{{ item().gloss }}</span>
        <span class="result-row__meta">
          @for (level of item().levels ?? []; track $index) {
            <span class="result-row__badge">{{ level.system }} {{ level.level }}</span>
          }
          @if (item().frequencyRank !== undefined) {
            <span class="result-row__frequency">#{{ item().frequencyRank }}</span>
          }
        </span>
      </span>
      <mat-icon class="result-row__chevron">chevron_right</mat-icon>
    </a>
  `,
  styles: `
    .result-row {
      display: flex;
      gap: 0.875rem;
      align-items: center;
      padding: 0.625rem 0.75rem;
      border-radius: 0.75rem;
      color: inherit;
      text-decoration: none;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
    }

    .result-row:hover,
    .result-row:focus-visible {
      background: var(--mat-sys-surface-container-high, #f2f2f2);
      outline: none;
    }

    .result-row__glyph {
      font-size: 2rem;
      line-height: 1;
      min-width: 2.5rem;
      text-align: center;
    }

    .result-row__body {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      flex: 1;
    }

    .result-row__reading {
      font-weight: 600;
    }

    .result-row__gloss {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .result-row__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      font-size: 0.75rem;
      opacity: 0.8;
    }

    .result-row__badge {
      padding: 0 0.375rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container, #ececec);
    }

    .result-row__chevron {
      opacity: 0.5;
    }
  `,
})
export class ResultRowComponent {
  readonly item = input.required<HanziSearchItemDto>();
  readonly open = output<HanziSearchItemDto>();
}

/** Компактная строка результата поиска: лексема. */
@Component({
  selector: 'app-dictionary-lexeme-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterLink],
  template: `
    <a
      class="result-row"
      [routerLink]="['/dictionary/lexeme', item().id]"
      (click)="open.emit(item())"
    >
      <span class="result-row__glyph">{{ item().text }}</span>
      <span class="result-row__body">
        <span class="result-row__reading">
          {{ item().pinyin }}
          @if (item().palladius) {
            <span class="result-row__palladius">· {{ item().palladius }}</span>
          }
        </span>
        <span class="result-row__gloss">{{ item().glossLearning || item().definitionEn }}</span>
        <span class="result-row__meta">
          @for (level of item().levels ?? []; track $index) {
            <span class="result-row__badge">{{ level.system }} {{ level.level }}</span>
          }
          @if (item().frequencyRank !== undefined) {
            <span class="result-row__frequency">#{{ item().frequencyRank }}</span>
          }
        </span>
      </span>
      <mat-icon class="result-row__chevron">chevron_right</mat-icon>
    </a>
  `,
  styles: `
    .result-row {
      display: flex;
      gap: 0.875rem;
      align-items: center;
      padding: 0.625rem 0.75rem;
      border-radius: 0.75rem;
      color: inherit;
      text-decoration: none;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
    }

    .result-row:hover,
    .result-row:focus-visible {
      background: var(--mat-sys-surface-container-high, #f2f2f2);
      outline: none;
    }

    .result-row__glyph {
      font-size: 1.5rem;
      line-height: 1;
      min-width: 3.5rem;
      text-align: center;
    }

    .result-row__body {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      flex: 1;
    }

    .result-row__reading {
      font-weight: 600;
    }

    .result-row__palladius {
      margin-left: 0.25rem;
      font-weight: 400;
      opacity: 0.75;
    }

    .result-row__gloss {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .result-row__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      font-size: 0.75rem;
      opacity: 0.8;
    }

    .result-row__badge {
      padding: 0 0.375rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container, #ececec);
    }

    .result-row__chevron {
      opacity: 0.5;
    }
  `,
})
export class LexemeRowComponent {
  readonly item = input.required<HanziLexemeSummaryDto>();
  readonly open = output<HanziLexemeSummaryDto>();
}
