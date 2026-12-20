# План фронтенда: все слова с иероглифом по частоте

> **Статус: реализовано (2026-12-13), кроме `page` в URL.** Бэкенд отдаёт `match`/`glyph`/
> `sort`/`page`/`pageSize`/`total`; Orval перегенерирован. Сделано: типы, API-сервис,
> `match=contains`/`glyph`, сортировка по частоте, дедупликация по `text`, бейдж частоты,
> «Показать ещё» (догрузка без записи `page` в URL — остаток).
> Контракт: [`PLAN-BACKEND.hanzi-lexeme-contains-search.md`](./PLAN-BACKEND.hanzi-lexeme-contains-search.md:1).
> Связанные документы: [`hanzi-dictionary-search.md`](../docs/DESIGN/hanzi-dictionary-search.md:1) ·
> [`hanzi-dictionary-tech-debt.md`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:82) ·
> [`PLAN-FRONTEND.hanzi-dictionary.md`](./PLAN-FRONTEND.hanzi-dictionary.md:1).

## 0. Проблема и цель

При вводе `撒` пользователь видит одну-две статьи: статью иероглифа и, возможно, саму лексему `撒`.
Нужно показывать **все слова, содержащие `撒`, отсортированные по частоте**, а статью иероглифа —
отдельной «шапкой» над списком.

**Причина в текущем коде:**

- лексемы ищутся точным `text` без режима `contains` — [`hanzi-lexicon-api.service.ts:81`](../src/app/entities/chinese/api/hanzi-lexicon-api.service.ts:81);
- в запрос лексем не передаётся сортировка — [`dictionary-store.ts:147`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:147);
- `uniqueBy` сохраняет порядок API, клиентской сортировки по частоте нет — [`dictionary-store.ts:154`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:154);
- результаты рендерятся двумя раздельными секциями — [`search-results.component.ts:61`](../src/app/features/hanzi-dictionary/components/search-results/search-results.component.ts:61).

## 0.1. Правила проекта (обязательны при реализации)

> Единый источник правил — [`.continue/rules/`](../.continue/rules/CONTINUE.md:1)
> (см. [`CONTINUE.md`](../.continue/rules/CONTINUE.md:1)). При расхождении приоритет у него,
> а не у [`KODA.md`](../KODA.md:1) / [`.cursorrules`](../.cursorrules:1).

| Область | Правило | Источник |
| --- | --- | --- |
| FSD | Импорты строго вниз (`shared → entities → features → widgets → pages → app`); фичи не импортируют друг друга; публичный API — через `index.ts` | `02.architecture.04.fsd-imports.rule.md` |
| Store | Signal-based: приватные `signal`, публичные `computed`/`asReadonly`, действия — методы; HTTP только через API-сервисы `entities/*/api` | `02.architecture.07.stores.rule.md` |
| Angular | Standalone, `OnPush`, `inject()`, signal `input()`/`output()`, новый control flow `@if`/`@for` | `02.architecture.06`, `03.angular.09`, `03.angular.10` |
| TypeScript | Строгая типизация, `type` вместо `interface` | `03.angular.04.typescript.rule.md` |
| Стили | SCSS, Grid (`grid-template-areas`), Angular Material, тема `azure-blue`; RU-строки в UI | `04.design.01`, `04.design.04` |
| Доступность | Список результатов — `listbox`/`list`, активная строка, клавиатура, тапы ≥ 48 px | `04.design.02.a11y.rule.md` |
| API | Orval-клиенты не править вручную — регенерировать; ответы нормализовать через адаптер; не обходить `ApiResponse`/`ApiListResponse` | `05.business.05.env-api-contract.rule.md` |
| Mock | Если нужен mock — флаг в `environment` + `*.mock.interceptor.ts`, зеркалящий контракт; для hanzi mock-интерцептора пока нет | `05.business.06`, `docs/PROCESS/MOCK-DATA.md` |
| Тесты | Vitest, мокать API, покрытие ≥ 80% по statements/branches/functions/lines; спеки на сервис, store и компонент | `03.angular.05.testing-strategy.rule.md` |
| Проверки | `npm run verify` = lint + `audit:fsd` + `check:imports` + `audit:barrels` + `sync:hanzi` + `build:prod` + `test:ci`; плюс `npm run format` | `01.meta.05.verification-checklist.rule.md` |
| Git | Ветка `NUMBER_description`, коммиты `[NUMBER_description] …`, merge `--no-ff`, ветки не удалять | `01.meta.03.git-workflow.rule.md` |
| Документация | Обновлять `docs/API/API-CONTRACT.md`, `docs/DESIGN/hanzi-dictionary-search.md`, `docs/DESIGN/hanzi-dictionary-tech-debt.md`, `docs/INDEX.md`, `TASKS.md` | `01.meta.06.docs-conventions.rule.md` |

## 1. Предусловия

| Что | Где |
| --- | --- |
| Поиск лексем `{ text }` | [`hanzi-lexicon-api.service.ts:80`](../src/app/entities/chinese/api/hanzi-lexicon-api.service.ts:80) |
| Модель параметров | [`hanziLexemeSearchParams.ts:8`](../src/app/shared/api/generated/models/hanziLexemeSearchParams.ts:8) |
| Store поиска | [`dictionary-store.ts:113`](../src/app/features/hanzi-dictionary/services/dictionary-store.ts:113) |
| Состояние результатов | [`dictionary-search.types.ts:13`](../src/app/features/hanzi-dictionary/types/dictionary-search.types.ts:13) |
| Строки результатов | [`result-row.component.ts:102`](../src/app/features/hanzi-dictionary/components/result-row/result-row.component.ts:102) |
| URL-синхронизация | [`dictionary-shell.component.ts:138`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:138) |

## 2. Границы

Входит:

- передача `match=contains`, `sort`, `page`, `pageSize` в `/hanzi/lexeme`;
- нормализация ответа с `total/page/pageSize/sort`;
- объединение и дедупликация результатов с сортировкой по `frequencyRank`;
- единый ранжированный список с шапкой статьи иероглифа;
- бейдж частоты и счётчик «найдено N» для лексем;
- пагинация/«показать ещё» с сохранением `page` в URL;
- тесты сервиса, store и компонента.

Не входит:

- изменения бэкенда (отдельный план);
- поиск по определениям, омофоны, wildcard;
- локальный офлайн-индекс лексем (не нужен после появления `contains`).

## 3. Опираемся на контракт

`GET /hanzi/lexeme?text=撒&match=contains&sort=frequency&page=0&pageSize=50` →
`{ data, total, page, pageSize, sort }` (см. бэкенд-план, §1).

## 4. Изменения по слоям

### 4.1. OpenAPI / Orval

1. После обновления спеки — регенерировать клиент (`orval.config.ts`).
2. В [`hanziLexemeSearchParams.ts`](../src/app/shared/api/generated/models/hanziLexemeSearchParams.ts:8)
   появятся `match`, `sort`, `page`, `pageSize`.
3. В [`hanzi-lexicon.types.ts`](../src/app/entities/chinese/model/hanzi-lexicon.types.ts:64) добавить
   доменный тип:

```ts
export type HanziLexemeSearchQuery = {
  text: string;
  match?: 'exact' | 'contains' | 'prefix';
  sort?: 'frequency' | 'relevance' | 'text';
  page?: number;
  pageSize?: number;
};

export type HanziLexemeSearchResult = {
  items: HanziLexemeDto[];
  total: number;
  page: number;
  pageSize: number;
  sort?: string;
};
```

### 4.2. `entities/chinese/api`

- Расширить сигнатуру `searchLexemes`:

```ts
async searchLexemes(params: HanziLexemeSearchQuery): Promise<HanziLexemeSearchResult> {
  const text = params.text.trim();
  if (!text) return { items: [], total: 0, page: 0, pageSize: params.pageSize ?? 50 };
  const response = await firstValueFrom(
    this.lexemeService.hanziLexemeSearch({
      text,
      ...(params.match ? { match: params.match } : {}),
      ...(params.sort ? { sort: params.sort } : {}),
      ...(params.page !== undefined ? { page: params.page } : {}),
      ...(params.pageSize !== undefined ? { pageSize: params.pageSize } : {}),
    }).pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
  );
  return normalizeLexemeSearchResponse(response);
}
```

- В [`hanzi-dto.adapter.ts:88`](../src/app/entities/chinese/api/hanzi-dto.adapter.ts:88)
  `normalizeLexemeSearchResponse` дополнить `page`/`pageSize`/`sort` с дефолтами `0/50`.
- Сохранить совместимость: старый вызов `searchLexemes('撒')` либо удалить, либо оставить
  перегрузку с `string` (по grep — используется только в store и тестах).

### 4.3. `features/hanzi-dictionary/services/dictionary-store.ts`

1. Определять `match` по письменности: `hanzi` → `contains`, `latin` → `exact` (пиньинь).
2. Передавать `sort` из `this.filters()` (default `frequency`), `pageSize` из фильтров.
3. Суммировать `total` из ответов (сейчас `totalLexemes` — сумма `total`, сохранить).
4. После дедупликации сортировать лексемы:

```ts
const byFrequency = (a: HanziLexemeDto, b: HanziLexemeDto) =>
  (a.frequencyRank ?? Number.MAX_SAFE_INTEGER) -
  (b.frequencyRank ?? Number.MAX_SAFE_INTEGER);

const lexemes = uniqueBy(
  lexemeResults.flatMap((r) => r.items),
  (item) => item.id ?? item.text ?? '',
).sort(byFrequency);
```

5. Дедуплицировать по `text`, а не только по `id`: одна и та же лексема из разных запросов
   (пиньинь с тонами/без) не должна дублироваться.
6. В `DictionarySearchState` добавить `page`/`pageSize` для лексем или переиспользовать
   существующие поля (сейчас они относятся к глифам) — решение: добавить `lexemePage`,
   `lexemePageSize`, чтобы не ломать пагинацию глифов.

### 4.4. UI: `search-results.component.ts` и строки

1. Секцию «Слова и фразы» сделать основной и ранжированной.
2. Статью иероглифа `撒` показывать компактной карточкой-шапкой над списком
   (или первой строкой с пометкой «статья иероглифа»), а не отдельной равноправной секцией.
3. В [`LexemeRowComponent`](../src/app/features/hanzi-dictionary/components/result-row/result-row.component.ts:102)
   добавить бейдж `frequencyRank` по аналогии с иероглифом
   ([`result-row.component.ts:26`](../src/app/features/hanzi-dictionary/components/result-row/result-row.component.ts:26)).
4. Показывать `totalLexemes` в заголовке; при `total > items.length` — кнопку «Показать ещё»
   (увеличивать `pageSize` или `page`).
5. Состояния `loading/empty/error` не меняются; в `empty` добавить подсказку про режим `contains`.

### 4.5. URL и back/forward

- В [`dictionary-shell.component.ts:199`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:199)
  добавить `page` (и при необходимости `lexemePage`) в `queryParams`.
- В подписке на `queryParamMap` ([`dictionary-shell.component.ts:139`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:139))
  читать `page` и передавать в store.
- Сохранить shareable-ссылки: `?q=撒&sort=frequency&page=0`.

### 4.6. Попутная правка

В шаблоне shell продублирован биндинг `[cyrillic]` (две строки подряд,
[`dictionary-shell.component.ts:62`](../src/app/pages/dictionary/dictionary-shell/dictionary-shell.component.ts:62)) —
убрать дубль при касании файла.

## 5. Крайние случаи

| Случай | Поведение |
| --- | --- |
| Слова без `frequencyRank` | в конце списка (`MAX_SAFE_INTEGER`) |
| Дубли текста из запросов с тонами/без | дедупликация по `text` |
| Один символ `撒` | `match=contains`, `pageSize=50` |
| Латиница `sa` | `match=exact` по пиньиню, как сейчас |
| Бэкенд ещё не поддерживает `match` | fallback: при `400` повторить запрос без `match` и показать прежний результат |
| `total` больше загруженного | «Показать ещё», не терять счётчик |

## 6. Тесты

- `hanzi-lexicon-api.service.spec.ts` — параметры `match/sort/page/pageSize` уходят в запрос;
  нормализация `page/pageSize/sort` и дефолтов.
- `dictionary-store` — `contains` для hanzi, `exact` для латиницы, сортировка по `frequencyRank`,
  дедупликация по `text`, `totalLexemes` из `total`.
- `search-results.component.spec.ts` — единый список, бейдж частоты, «Показать ещё».
- `dictionary-shell` — `page` в URL и обратное чтение.

## 7. Приёмка

- [ ] Ввод `撒` показывает все слова с `撒` по возрастанию `frequencyRank`.
- [ ] Статья иероглифа `撒` доступна отдельной шапкой/первой строкой.
- [ ] У лексем виден бейдж частоты; заголовок показывает «найдено N».
- [ ] «Показать ещё» догружает следующую страницу, счётчик не скачет.
- [ ] `?q=撒&sort=frequency&page=0` восстанавливает выдачу после reload и back/forward.
- [ ] Латиница (`sa`, `sāhuǎng`) работает как раньше.
- [ ] `npm test` и lint проходят; существующие спеки обновлены.

## 8. Порядок работ

```mermaid
flowchart LR
  B1[Бэкенд: контракт + индексы] --> O[Orval regenerate]
  O --> T[Типы и API-сервис]
  T --> S[Store: contains + sort]
  S --> U[UI: единый список + бейдж частоты]
  U --> P[Пагинация и URL]
  P --> Tests[Тесты и приёмка]
```

1. Дождаться контракта бэкенда (§1 бэкенд-плана).
2. Регенерировать Orval, обновить типы и адаптер.
3. Расширить `searchLexemes`, добавить `match`/`sort`/пагинацию.
4. Обновить store (сортировка, дедупликация, `total`).
5. Переделать `search-results` и `LexemeRowComponent`.
6. Пробросить `page` в URL.
7. Тесты и проверка на данных с `撒`.
