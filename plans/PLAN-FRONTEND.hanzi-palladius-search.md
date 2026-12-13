# План фронтенда: поиск по палладице в словаре Hanzi

> **Статус: реализовано (2026-12-13).** Бэкенд: `GET /hanzi/lexeme` принимает `match=palladius`
> ([`hanziLexemeSearchParams.ts:13`](../src/app/shared/api/generated/models/hanziLexemeSearchParams.ts:13)),
> в ответе лексемы есть поле `palladius` ([`hanziLexemeSummary.ts:15`](../src/app/shared/api/generated/models/hanziLexemeSummary.ts:15)).
> Фронт: кириллица в `auto`/`pinyin` ищет слова через `match=palladius`, глифы для кириллицы не
> запрашиваются; вопросы Q1–Q5 закрыты по исходникам бэкенда (п. 2).
> Связанные документы: [`hanzi-dictionary-search.md`](../docs/DESIGN/hanzi-dictionary-search.md:1) ·
> [`hanzi-dictionary-tech-debt.md`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1) ·
> [`PLAN-FRONTEND.hanzi-dictionary.md`](./PLAN-FRONTEND.hanzi-dictionary.md:1) ·
> [`PLAN-FRONTEND.hanzi-lexeme-contains-search.md`](./PLAN-FRONTEND.hanzi-lexeme-contains-search.md:1).

## 0. Проблема и цель

Пользователь с парой `ru → zh` привык искать по системе Палладия: `ни хао`, `чжан`, `го`.
Сейчас такой ввод не работает:

- [`buildSearchQueries()`](../src/app/features/hanzi-dictionary/utils/search-input.utils.ts:65)
  для `script === 'cyrillic'` возвращает `queries: []`
  ([`search-input.utils.ts:82`](../src/app/features/hanzi-dictionary/utils/search-input.utils.ts:82));
- store ставит `status: 'empty'` без запроса
  ([`dictionary-store.ts:135`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:135));
- UI показывает «Поиск по кириллице не поддерживается»
  ([`search-results.component.ts:40`](../src/app/features/hanzi-dictionary/components/search-results/search-results.component.ts:40)).

**Цель.** Кириллический ввод в режимах `auto`/`pinyin` уходит в `GET /hanzi/lexeme` с
`match=palladius`, результаты показываются в общем списке слов, «Показать ещё» работает так же.
Реверс-конвертер `палладица → пиньинь` **не нужен** — поиск выполняет бэкенд по сохранённым значениям.

## 0.1. Правила проекта (обязательны при реализации)

> Единый источник правил — [`.continue/rules/`](../.continue/rules/CONTINUE.md:1).
> При расхождении приоритет у него, а не у [`KODA.md`](../KODA.md:1) / [`.cursorrules`](../.cursorrules:1).

| Область      | Правило                                                                                                                                        | Источник                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| FSD          | Импорты строго вниз (`shared → entities → features → widgets → pages → app`); публичный API — через `index.ts`                                 | `02.architecture.04.fsd-imports.rule.md`               |
| Store        | Signal-based: приватные `signal`, публичные `computed`/`asReadonly`, HTTP только через `entities/*/api`                                        | `02.architecture.07.stores.rule.md`                    |
| Angular      | Standalone, `OnPush`, `inject()`, signal `input()`/`output()`, `@if`/`@for`                                                                    | `02.architecture.06`, `03.angular.09`, `03.angular.10` |
| TypeScript   | Строгая типизация, `type` вместо `interface`                                                                                                   | `03.angular.04.typescript.rule.md`                     |
| API          | Orval-клиенты не править вручную; ответы нормализовать через адаптер                                                                           | `05.business.05.env-api-contract.rule.md`              |
| Тесты        | Vitest, мокать API, покрытие ≥ 80% по statements/branches/functions/lines                                                                      | `03.angular.05.testing-strategy.rule.md`               |
| Проверки     | `npm run verify` = lint + `audit:fsd` + `check:imports` + `audit:barrels` + `sync:hanzi` + `build:prod` + `test:ci`; плюс `npm run format`     | `01.meta.05.verification-checklist.rule.md`            |
| Git          | Ветка `NUMBER_description`, коммиты `[NUMBER_description] …`, merge `--no-ff`, ветки не удалять                                                | `01.meta.03.git-workflow.rule.md`                      |
| Документация | Обновлять `docs/DESIGN/hanzi-dictionary-search.md`, `docs/DESIGN/hanzi-dictionary-tech-debt.md`, `TASKS.md`, `docs/INDEX.md` при необходимости | `01.meta.06.docs-conventions.rule.md`                  |

## 1. Контракт бэкенда (проверено по коду)

```http
GET /api/v1/hanzi/lexeme?text=ни%20хао&match=palladius&sort=frequency&page=0&pageSize=50
```

| Параметр            | Значение                                                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`              | палладица; сервер нормализует ввод сам (см. ниже)                                                                                                                                |
| `match`             | `palladius` (значение enum, [`HanziLexemeService.java:39`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/service/HanziLexemeService.java:39)) |
| `sort`              | `frequency` (из фильтров, по умолчанию)                                                                                                                                          |
| `page` / `pageSize` | 0-based, `pageSize ≤ 100`                                                                                                                                                        |

Семантика `match=palladius` ([`HanziLexemeQueryAdapter.java:202`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/persistence/HanziLexemeQueryAdapter.java:202)):

- **подстрока** (`LIKE '%…%'`) по сохранённым чтениям `scheme='palladius'`, а не exact;
- сравнение регистронезависимое (`lower(r.value)`);
- **пробелы не важны**: дополнительно сравнивается `replace(lower(value), ' ', '')` с `replace(:text, ' ', '')`, поэтому `нихао` и `ни хао` эквивалентны;
- серверная нормализация запроса ([`HanziLexemeService.java:139`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/service/HanziLexemeService.java:139)): `toLowerCase(Locale.ROOT)`, `ё → е`, `-`, `'`, `’`, `–`, `—` → пробел, схлопывание пробелов, `trim`;
- минимальной длины для палладицы сервер не требует (отсекается только пустой ввод).

Orval-клиент уже пробрасывает `match` без изменений
([`hanzi-lexicon-api.service.ts:106`](../src/app/entities/chinese/api/hanzi-lexicon-api.service.ts:106)),
правки в `src/app/shared/api/generated/**` **не требуются**.

## 2. Ответы бэкенда на вопросы Q1–Q5

| №   | Вопрос                                    | Ответ                                                              | Источник                                                                                                                                                            |
| --- | ----------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | `contains` или `exact`?                   | `contains` — подстрока                                             | [`HanziLexemeQueryAdapter.java:202`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/persistence/HanziLexemeQueryAdapter.java:202) |
| Q2  | Нормализует ли сервер?                    | Да: lowercase, `ё→е`, дефисы/апострофы → пробел, схлопывание, trim | [`HanziLexemeService.java:139`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/service/HanziLexemeService.java:139)               |
| Q3  | Минимальная длина для кириллицы?          | Сервер минимум не требует; фронтовый порог — наш UX-выбор          | [`HanziLexemeController.java:138`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/controller/HanziLexemeController.java:138)      |
| Q4  | Нужен ли вариант без пробелов?            | Нет, бэкенд сам сравнивает без пробелов                            | [`HanziLexemeQueryAdapter.java:205`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/lexeme/persistence/HanziLexemeQueryAdapter.java:205) |
| Q5  | Ищет ли `/hanzi/search?scheme=palladius`? | **Нет**: любой `scheme`, кроме `pinyin`, даёт `AND 1 = 0`          | [`HanziSearchQueryAdapter.java:70`](../../java.LinguaCode/src/main/java/com/linguacode/features/hanzi/lexicon/search/persistence/HanziSearchQueryAdapter.java:70)   |

Следствие: для кириллицы иероглифы не ищем — только слова (D1 подтверждён).
Тесты бэкенда подтверждают сценарии: `ни хао` и `нихао` находят `你好`, используются
trgm-индексы — [`HanziLexemePalladiusSearchIT.java:87`](../../java.LinguaCode/src/test/java/com/linguacode/features/hanzi/lexicon/lexeme/persistence/HanziLexemePalladiusSearchIT.java:87).

## 3. Решения

| ID  | Решение                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Кириллица в `auto`/`pinyin` ищет **только лексемы** через `match=palladius`; `searchGlyphs` не вызывается (Q5)                                                                                         |
| D2  | Ввод можно отправлять без клиентской нормализации — сервер нормализует сам. `normalizePalladiusAnswer()` используем только для единообразия с пиньинем; дефисы/апострофы всё равно обрабатывает сервер |
| D3  | Режим `definition` не меняется: русский текст по-прежнему идёт в gloss-поиск иероглифов                                                                                                                |
| D4  | Режим `glyph` кириллицу не отправляет (бессмысленно)                                                                                                                                                   |
| D5  | `match` вычисляется одним helper в store — для первой страницы и «Показать ещё»                                                                                                                        |
| D6  | В строке лексемы показываем `pinyin · palladius`, если поле есть                                                                                                                                       |
| D7  | Вариант без пробелов не генерируем — бэкенд сравнивает и так (Q4)                                                                                                                                      |
| D8  | Порог ввода для кириллицы оставляем `≥ 2` символа: односимвольные слоги `и`, `е`, `а` не ищутся (осознанный UX-компромисс)                                                                             |

## 4. Изменения по слоям

```mermaid
flowchart TD
    A["Ввод: ни хао"] --> B["detectScript → cyrillic"]
    B --> C["buildSearchQueries: normalizePalladiusAnswer"]
    C --> D["DictionaryStore.search"]
    D --> E["resolveLexemeMatch → palladius"]
    E --> F["GET /hanzi/lexeme?match=palladius"]
    F --> G["LexemeRow: pinyin · palladius"]
```

### 4.1. Доменный тип

[`hanzi-lexicon.types.ts:93`](../src/app/entities/chinese/model/hanzi-lexicon.types.ts:93):

```ts
/** Режим сопоставления текста в `/hanzi/lexeme`. */
export type HanziLexemeMatch = 'exact' | 'contains' | 'pinyin' | 'palladius';
```

### 4.2. `features/hanzi-dictionary/utils/search-input.utils.ts`

Импорт нормализатора (публичный API entities):

```ts
import { normalizePalladiusAnswer } from '../../../entities/chinese';
```

Логика в [`buildSearchQueries()`](../src/app/features/hanzi-dictionary/utils/search-input.utils.ts:65):

```ts
// после ранних возвратов для mode === 'glyph' | 'definition'
if (script === 'cyrillic') {
  if (mode === 'auto' || mode === 'pinyin') {
    return { script, queries: [normalizePalladiusAnswer(trimmed)] };
  }
  return { script, queries: [] };
}
```

- `mode === 'glyph'` и `mode === 'definition'` остаются как сейчас (ранние возвраты).
- Пиньинь-ветка (`isPinyin`) не меняется.
- Дополнительный вариант без пробелов **не нужен** (D7, Q4).
- Дефисы и апострофы на клиенте не трогаем — их нормализует сервер (Q2).

### 4.3. `features/hanzi-dictionary/services/dictionary-store.ts`

1. Helper рядом с [`lexemeKey`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:91):

```ts
import type { HanziLexemeMatch /* ... */ } from '../../../entities/chinese/model';

const resolveLexemeMatch = (
  script: DictionaryScript,
  mode: DictionarySearchMode,
): HanziLexemeMatch => {
  if (script === 'hanzi') return 'contains';
  if (script === 'cyrillic' && mode !== 'definition') return 'palladius';
  return 'pinyin';
};
```

2. В [`search()`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:130):

```ts
const shouldSearchGlyphs = script !== 'cyrillic'; // D1
const match = resolveLexemeMatch(script, mode);
// ...
if (shouldSearchGlyphs) {
  glyphResults.push(await this.lexiconApi.searchGlyphs({ ...filters, query: searchQuery }));
}
const lexemeQuery: HanziLexemeSearchQuery = singleGlyph
  ? { glyph: singleGlyph, sort, page: 0, pageSize }
  : { text: searchQuery, match, sort, page: 0, pageSize };
```

3. В [`loadMoreLexemes()`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:226) заменить
   `this.script() === 'hanzi' ? 'contains' : 'pinyin'` на
   `resolveLexemeMatch(this.script(), state.mode)` — иначе первая страница уйдёт с `palladius`,
   а догрузка с `pinyin`, и «Показать ещё» вернёт пустоту.

4. Переименовать [`cyrillicHint`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:127)
   в `palladiusQuery` (смысл изменился: это не «не поддерживается», а «искали по палладице»).
   Обновить биндинг в [`dictionary-shell.component.ts:62`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:62)
   и вход компонента результатов.

### 4.4. `features/hanzi-dictionary/components/search-results/search-results.component.ts`

- Вход `cyrillic = input(false)` → `palladius = input(false)`.
- Пустое состояние ([`search-results.component.ts:37`](../src/app/features/hanzi-dictionary/components/search-results/search-results.component.ts:37)):

```html
@if (palladius()) {
<span>Ничего не найдено по палладице «{{ state().query }}».</span>
<span class="results__hint">
  Проверьте написание — например, <code>ни хао</code>, <code>чжан</code>, <code>го</code>.
</span>
} @else {
<!-- текущий текст -->
}
```

Убрать строку «Поиск по кириллице не поддерживается».

### 4.5. `features/hanzi-dictionary/components/result-row/result-row.component.ts`

В строке лексемы ([`result-row.component.ts:114`](../src/app/features/hanzi-dictionary/components/result-row/result-row.component.ts:114)):

```html
<span class="result-row__reading">
  {{ item().pinyin }} @if (item().palladius) {
  <span class="result-row__palladius">· {{ item().palladius }}</span>
  }
</span>
```

Стиль — некрупный, приглушённый, чтобы не конкурировать с пиньинем.

### 4.6. `pages/dictionary/dictionary-shell/dictionary-shell.component.ts`

- Биндинг `[cyrillic]` → `[palladius]` ([`dictionary-shell.component.ts:62`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:62)).
- Попутно убрать дубль биндинга, отмеченный в
  [`PLAN-FRONTEND.hanzi-lexeme-contains-search.md:180`](./PLAN-FRONTEND.hanzi-lexeme-contains-search.md:180), если он ещё есть.
- Минимальная длина ввода ([`dictionary-shell.component.ts:227`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:227)):
  оставить `≥ 2` и для кириллицы (D8); односимвольные слоги `и`/`е` — известное ограничение,
  зафиксировать в документации.

## 5. Крайние случаи

| Случай                   | Поведение                                                             |
| ------------------------ | --------------------------------------------------------------------- |
| `ни хао`                 | `match=palladius`, `text=ни хао`                                      |
| `Ни Хао` / `НИ ХАО`      | нормализация в lowercase → `ни хао`                                   |
| `чё` / `чжё`             | `ё → е`                                                               |
| `  ни   хао  `           | схлопывание пробелов                                                  |
| `нихао` без пробела      | находит: бэкенд сравнивает без пробелов (Q4)                          |
| `Ни-Хао` / `ни'хао`      | дефис/апостроф → пробел на сервере → `ни хао` (Q2)                    |
| `Пекин`                  | ищется только если сохранённое поле `palladius` содержит это значение |
| одиночный символ `н`     | порог `≥ 2` (D8); иначе подсказка                                     |
| `scheme=palladius` в URL | для глифов бесполезен (`AND 1 = 0`), для кириллицы глифы не ищем (D1) |
| «Показать ещё»           | тот же `match=palladius`, страница инкрементится                      |
| пустая выдача            | текст «Ничего не найдено по палладице» + примеры                      |

## 6. Тесты

- [`search-input.utils.spec.ts`](../src/app/features/hanzi-dictionary/utils/search-input.utils.spec.ts:44):
  заменить тест «returns no queries for cyrillic input»:
  - `auto` + `ни хао` → `queries: ['ни хао']`;
  - `pinyin` + `Ни Хао` → `['ни хао']`;
  - `ё` → `е`;
  - `нихао` → `['нихао']` (варианты без пробелов не генерируются, D7);
  - `Ни-Хао` → дефис не трогаем, нормализует сервер (Q2);
  - `definition` + кириллица → как раньше `['человек']`;
  - `glyph` + кириллица → `[]`.
- [`dictionary-store.spec.ts`](../src/app/features/hanzi-dictionary/services/dictionary-store.spec.ts:82):
  - `search('ни хао', 'auto')` → `searchLexemes` с `match: 'palladius'`, `searchGlyphs` не вызван;
  - `loadMoreLexemes()` после кириллического поиска → тоже `palladius`;
  - латиница/ханзи не изменились.
- `search-results` — при `palladius()` и пустой выдаче показывается новый текст, старого «не поддерживается» нет.
- `result-row` — `palladius` рендерится, если есть; не рендерится, если пусто.

## 7. Документация

| Файл                                                                                              | Что обновить                                                                          |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`docs/DESIGN/hanzi-dictionary-search.md:150`](../docs/DESIGN/hanzi-dictionary-search.md:150)     | `match=exact\|contains\|pinyin\|palladius`; абзац про кириллицу и `ru→zh`             |
| [`docs/DESIGN/hanzi-dictionary-search.md:193`](../docs/DESIGN/hanzi-dictionary-search.md:193)     | состояние `empty`: примеры для палладицы                                              |
| [`docs/DESIGN/hanzi-dictionary-tech-debt.md:82`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:82) | закрыть пункт про кириллицу/палладицу (или добавить BD-ID, если остаются ограничения) |
| [`plans/PLAN-FRONTEND.hanzi-dictionary.md:249`](./PLAN-FRONTEND.hanzi-dictionary.md:249)          | заменить «кириллица не уходит в поиск» на «`match=palladius` на бэкенде»              |
| [`TASKS.md:1130`](../TASKS.md:1130)                                                               | отметить подпункт H16 по поиску на палладице                                          |
| [`docs/API/API-CONTRACT.md`](../docs/API/API-CONTRACT.md:1)                                       | зафиксировать `match=palladius`, если контракт ведётся здесь                          |

## 8. Критерии приёмки

- [x] Ввод `ни хао`, `Ни Хао`, `чжан`, `го` в `auto` даёт осмысленную выдачу слов или честное «не найдено по палладице».
- [x] `нихао` и `Ни-Хао` дают тот же результат, что `ни хао` (проверка серверной нормализации).
- [x] В `pinyin`-режиме кириллица тоже ищет по палладице.
- [x] `definition` и `glyph` режимы не сломаны.
- [x] «Показать ещё» догружает следующую страницу с тем же `match`.
- [x] Нет запросов `searchGlyphs` с кириллицей.
- [x] Подсказка «Поиск по кириллице не поддерживается» удалена.
- [x] В строке лексемы видна палладица при наличии.
- [x] `lint`, `audit:fsd`, `check:imports`, `audit:barrels`, `build:prod`, `test:ci` проходят.
- [x] Документация обновлена.

## 9. Порядок работ

1. ~~Ответы на Q1–Q5~~ — получены по коду бэкенда (п. 2), решения D1–D8 зафиксированы.
2. Тип `HanziLexemeMatch` (п. 4.1).
3. `buildSearchQueries` для кириллицы + спеки (п. 4.2, п. 6).
4. `resolveLexemeMatch` и пропуск глифов в store + спеки (п. 4.3, п. 6).
5. UI: подсказка, строка результата, биндинги (п. 4.4–4.6).
6. Документация (п. 7).
7. `npm run format` + `npm run verify`.
