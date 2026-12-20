# План фронтенда: IPA-словарь `/dictionary/ipa`

> **Статус:** этапы 1–8 реализованы; этап 9.1 «Поднавигация IPA» **выполнен**. Этап 9 — QA и приёмка — остаётся частично открытым: визуальный прогон адаптива/клавиатуры и E2E-покрытие.
> **Дизайн:** [`ipa-dictionary-screens.md`](../docs/DESIGN/ipa-dictionary-screens.md:1) · [`ipa-dictionary-legend.md`](../docs/DESIGN/ipa-dictionary-legend.md:1)
> **Контракт:** [`ipa-notation.ts`](../src/app/shared/api/generated/ipa-notation.ts:166) · [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:962)
> **Ресурсы:** 14 документов в [`docs/DESIGN/`](../docs/DESIGN/ipa-dictionary-vowel-pivot.md:1)
> **Правила:** [`.continue/rules/CONTINUE.md`](../.continue/rules/CONTINUE.md:1) · [`KODA.md`](../KODA.md:1)

## 1. Цель

Реализовать read-only раздел IPA внутри «Словарей»: 14 ресурсов `/api/v1/alphabet/ipa/*`, общий каркас с вкладками, правую панель символа, адаптив pivot → карточки и поясняющий слой (простой режим, глоссарий, подсказки).

Не входит:

- изменение backend-контракта;
- аудио и озвучка;
- endpoint «одна фонема по символу»;
- редактирование IPA-данных;
- интеграция с карточками и редактором карточек.

## 2. Исходные данные

| Ресурс           | Метод сервиса             | Модель                         |
| ---------------- | ------------------------- | ------------------------------ |
| Гласные pivot    | `listIpaVowelPivot()`     | `IpaVowelPivotViewList`        |
| Гласные grid     | `listIpaVowelGrid()`      | `IpaVowelGridViewList`         |
| Согласные pivot  | `listIpaConsonantPivot()` | `IpaConsonantPivotViewList`    |
| Согласные grid   | `listIpaConsonantGrid()`  | `IpaConsonantGridViewList`     |
| Прочие знаки     | `listIpaOtherSymbols()`   | `IpaOtherSymbolsViewList`      |
| Непульмонические | `listIpaNonpulmonic()`    | `IpaNonpulmonicViewList`       |
| Супрасегменталы  | `listIpaSuprasegmental()` | `IpaSuprasegmentalViewList`    |
| Все фонемы       | `listIpaPhonemes()`       | `IpaPhonemeViewList`           |
| Инвентарь        | `listIpaInventory()`      | `IpaGlyphViewList`             |
| Сегментация      | `segmentIpa({ ipa })`     | `IpaSegmentViewList`           |
| Сверка           | `listIpaChecks()`         | `IpaCheckViewList`             |
| Сводка           | `getIpaCheckSummary()`    | `IpaOrthographyReportViewList` |
| Сироты           | `listIpaOrphans()`        | `IpaOrphanViewList`            |
| Покрытие         | `listIpaCoverage()`       | `IpaCoverageViewList`          |

Все ответы — `{ data?, total? }`. `data ?? []`, `total ?? data.length`.

## 3. Архитектурное решение

```mermaid
flowchart TD
  Routes[app.routes.ts] --> Shell[pages/dictionary/ipa-shell]
  Shell --> Pages[14 страниц-обёрток]
  Pages --> Feature[features/ipa-dictionary]
  Feature --> Store[IpaDictionaryStore]
  Store --> Api[entities/ipa/api]
  Api --> Generated[IpaNotationService]
  Feature --> Ui[entities/ipa/ui]
  Ui --> Glossary[ipa-glossary.ts]
```

### 3.1. Слои FSD

| Слой                      | Что добавляем                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `shared`                  | ничего нового; используем Material, CDK Overlay/Scrolling, `PhoneticIpaComponent`                                                 |
| `entities/ipa`            | типы, API-обёртка, адаптер, глоссарий, режим отображения, UI-примитивы символа и термина                                          |
| `features/ipa-dictionary` | store, компоненты 14 ресурсов, типы состояния, утилиты фильтрации/сортировки/поиска                                               |
| `pages/dictionary`        | `ipa-shell` и 14 тонких страниц с lazy `loadComponent`                                                                            |
| `widgets`                 | пункт меню «IPA» в [`menu-dictionaries.component.html`](../src/app/widgets/menu-dictionaries/menu-dictionaries.component.html:12) |
| `app`                     | маршруты, env-флаг, guard для `tools/check*`                                                                                      |

Правила: импорты только вниз, публичные API через `index.ts`, standalone + `OnPush`, signal `input()`/`output()`, `inject()`, `@if`/`@for`.

## 4. Этапы

### Этап 0. Подготовка

1. Ветка `NUMBER_ipa-dictionary` от актуальной `main` по [`GIT-RULES.md`](../docs/PROCESS/GIT-RULES.md:1).
2. Убедиться, что `npm run build:prod` и `npm run test:ci` зелёные до изменений.
3. Проверить, что backend доступен и `GET /api/v1/alphabet/ipa/vowel/pivot` отвечает `200`.
4. Зафиксировать в задаче значения `useIpaDictionary` для dev/prod.

### Этап 1. Инфраструктура

1. Добавить флаг `useIpaDictionary` в [`environment.types.ts`](../src/environments/environment.types.ts:1), [`environment.ts`](../src/environments/environment.ts:20) и [`environment.production.ts`](../src/environments/environment.production.ts:3).
   - dev: `true`;
   - prod: `true` после smoke-проверки backend, иначе `false`.
2. Создать `entities/ipa/model/ipa.types.ts`:
   - доменные типы строк для каждого ресурса;
   - `IpaAsyncState<T>`;
   - `IpaResourceId` union для роутов и кэша.
3. Создать `entities/ipa/api/ipa-dto.adapter.ts`:
   - `unwrapIpaList(response)` → `{ items, total }`;
   - нормализация пустых строк и `null` без потери combining marks.
4. Создать `entities/ipa/api/ipa-notation-api.service.ts`:
   - инжектит `IpaNotationService`;
   - методы по одному на ресурс;
   - `timeout(10_000)`;
   - для `check*` — `NO_CACHE_HEADERS`;
   - `segmentIpa` не вызывает backend при пустой строке.
5. Создать `entities/ipa/index.ts`, `entities/ipa/api/index.ts`, `entities/ipa/model/index.ts`.
6. Добавить маршрут `dictionary/ipa` **до** существующего маршрута `dictionary` в [`app.routes.ts`](../src/app/app/app.routes.ts:210), иначе дочерний `**` Hanzi-словаря перехватит `ipa`.
7. Создать `pages/dictionary/ipa-shell/ipa-shell.component.ts`:
   - toolbar, вкладки, `<router-outlet />`;
   - синхронизация `mode` и `symbol` с query params;
   - скрытие вкладки «Инструменты» без роли.
8. Создать 14 страниц-обёрток `pages/dictionary/ipa-*` с lazy `loadComponent`.
9. Добавить пункт «IPA» в меню «Словари» и активное состояние для `/dictionary/ipa`.

Критерий этапа: маршрут `/dictionary/ipa` открывается, вкладки переключаются, меню подсвечивается, `build:prod` зелёный.

### Этап 2. Общие UI-примитивы

1. `entities/ipa/ui/ipa-symbol/` — кнопка символа с `aria-pressed`, шрифтом Charis SIL.
2. `entities/ipa/ui/ipa-symbol-panel/` — правая панель / bottom sheet: символ, `ipaNumber`, `xsampa`, `phoneticNotes`, копирование, похожие символы.
3. `entities/ipa/ui/ipa-table-shell/` — горизонтальный скролл, закреплённые шапка и первый столбец.
4. `entities/ipa/ui/ipa-state-block/` — загрузка, ошибка, пусто, нет доступа.
5. `entities/ipa/ui/ipa-filter-bar/` — поиск, мультивыбор, чипы, счётчик.
6. `entities/ipa/ui/ipa-mode-toggle/` — «Простой / Профессиональный», `localStorage` ключ `lingua-code.ipa.mode`.
7. `entities/ipa/ui/ipa-term/` и `ipa-glossary/`:
   - `ipa-glossary.ts` с `IPA_TERMS`, `IPA_SEARCH_SYNONYMS`, `IPA_SIMILAR_SYMBOLS`;
   - поповер через CDK Overlay, глоссарий через `MatDialog`;
   - доступ с клавиатуры, закрытие по Esc.
8. `entities/ipa/ui/ipa-help-card/` — сворачиваемая карточка «Как читать таблицу».
9. `features/ipa-dictionary/services/ipa-dictionary.store.ts`:
   - сигналы `AsyncState` по каждому ресурсу;
   - идемпотентные `load*()` с кэшем;
   - `selectedSymbol`, `mode`, `helpTerm`;
   - ошибки и `retry`.
10. `features/ipa-dictionary/services/ipa-help.store.ts` — открытый термин, поиск по глоссарию.

Критерий этапа: любой ресурс может отрисовать состояние загрузки/ошибки/пусто и открыть панель символа; глоссарий открывается с клавиатуры.

### Этап 3. Гласные

1. `features/ipa-dictionary/components/ipa-vowel-pivot/`:
   - таблица `height × (front/nearfront/central/nearback/back) × (Unr/Rnd)`;
   - сортировка по `rowOrder`;
   - пустые ячейки «—»;
   - `th scope`, `caption`, закреплённый первый столбец.
2. `features/ipa-dictionary/components/ipa-vowel-grid/`:
   - таблица desktop, карточки mobile;
   - фильтры `height`, `backness`, `roundedness`;
   - сортировка, поиск, счётчик;
   - переход «Показать в pivot» с `?symbol=`.
3. Страницы `ipa-vowel-pivot-page`, `ipa-vowel-grid-page`.
4. Тесты: pivot-рендер, пустые ячейки, фильтры, mobile-карточки, панель.

Критерий этапа: оба ресурса работают на данных API, фильтры сохраняются в URL, mobile показывает карточки.

### Этап 4. Согласные

1. `ipa-consonant-pivot`:
   - 11 мест × `Vl/Vd`, двухуровневая шапка;
   - закреплённые `manner` и шапка;
   - переключатель «Только заполненные»;
   - горизонтальный скролл, градиент-подсказка.
2. `ipa-consonant-grid`:
   - фильтры `manner`, `place`, `voicing`;
   - таблица/карточки;
   - переход в pivot.
3. `ipa-other-symbols` — карточки, группировка по `manner`/`place`, «Без признака».
4. `ipa-nonpulmonic` — группы «Имплозивы», «Кликсы», «Эективы», «Прочее», пояснение механизма.
5. Страницы и тесты для четырёх ресурсов.

Критерий этапа: pivot не ломает layout на 768–1199 px, «Только заполненные» скрывает пустые места, карточки группируются корректно.

### Этап 5. Супрасегменталы и каталог

1. `ipa-suprasegmental`:
   - карточки по `phonemeType`;
   - SVG-контур Chao из `tonalValue`;
   - текстовое дублирование «ровный/восходящий/нисходящий».
2. `ipa-phonemes`:
   - таблица/карточки, фильтры по типу/способу/месту/звонкости/тону;
   - виртуальный скролл через `@angular/cdk/scrolling`;
   - переход «Показать в таблице» по типу.
3. `ipa-inventory`:
   - сетка глифов по `letterClass`;
   - поиск и фильтр класса;
   - переход в каталог фонем.
4. Страницы и тесты.

Критерий этапа: большой список фонем не тормозит, контуры тонов рисуются, инвентарь группируется по классам.

### Этап 6. Сегментация

1. `ipa-segment-form`:
   - поле ввода, `label`, подсказка про `[ ]` и `/ /`;
   - снятие скобок перед запросом, пустая строка не отправляется;
   - `?ipa=` в URL, автозапрос при открытии с параметром.
2. `ipa-segment-result`:
   - таблица/карточки `seq`, `symbol`, `inInventory`;
   - проблемные сегменты с иконкой и текстом;
   - сводка «Сегментов: N · вне инвентаря: M».
3. Тесты: пустой ввод, скобки, ошибка, все сегменты вне инвентаря.

Критерий этапа: состояние восстанавливается из URL, `seq` не переиндексируется, статус передан текстом.

### Этап 7. Диагностика

1. Родительский маршрут `dictionary/ipa/tools` с `canMatch: [authorGuard]`; `authorGuard` использует `RoleService.canCreateContent()` и покрывает автора и админа.
2. `ipa-check`:
   - таблица `langBcp47`, `phonemeId`, `ipa`, `tier`, `analysis`;
   - фильтры языка/уровня, поиск;
   - панель с «Что не так» и «Что сделать».
3. `ipa-check-summary`:
   - агрегаты `total/exact/composite/orphan/wellFormedPct`;
   - таблица языков, сортировка по well-formed;
   - полосы прогресса с `role="progressbar"`.
4. `ipa-orphans`:
   - таблица/карточки, `unknownSymbols` с иконкой;
   - `decomposition` токенами;
   - пустое состояние — успех.
5. `ipa-coverage`:
   - таблица `glyph`, `letterClass`, `usedTimes`;
   - сортировка по возрастанию, фильтр «Только неиспользуемые».
6. Тесты: отсутствие роли не делает запрос, пустые состояния, сортировки.

Критерий этапа: без роли `check*` не рендерятся и не запрашиваются; диагностические термины объяснены.

### Этап 8. Поясняющий слой

1. Наполнить `ipa-glossary.ts` терминами из [`ipa-dictionary-legend.md` §7](../docs/DESIGN/ipa-dictionary-legend.md:112).
2. Добавить инлайн-термины в заголовки таблиц, фильтры и панель.
3. Реализовать простой режим:
   - скрыть `ipaNumber`, `xsampa`, `phonemeId`, `tier`, `analysis`;
   - показать бытовые подписи и блок «Простыми словами».
4. Добавить карточки «Как читать таблицу» на pivot-экраны.
5. Добавить onboarding из 3 шагов с ключом `lingua-code.ipa.onboarding-seen`.
6. Расширить поиск синонимами: «звук th», «мягкое ш», «верхний гласный».
7. Добавить блок «Похожие символы» в панель.
8. Тесты: режим сохраняется, глоссарий ищет по синониму, термины доступны с клавиатуры.

Критерий этапа: пользователь без знания IPA может открыть таблицу, понять оси и найти звук по бытовому запросу.

### Этап 9. QA, документация, релиз

1. Прогнать `npm run format:fix`, затем `npm run verify`.
2. Проверить адаптив на 375, 768, 1024, 1440 px.
3. Проверить клавиатуру: Tab по символам, Enter/Space, Esc, фокус-возврат.
4. Проверить роли: пользователь / автор / админ.
5. Обновить [`docs/INDEX.md`](../docs/INDEX.md:122), [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:962) и при необходимости `TASKS.md`.
6. Зафиксировать техдолг в отдельном `docs/DESIGN/ipa-dictionary-tech-debt.md`, если он появится по итогам реализации.
7. Коммиты по этапам, merge `--no-ff`, ветку не удалять.

### Этап 9.1. Поднавигация IPA (выявлено на приёмке)

> **Статус:** ✅ выполнено. Все 14 ресурсов доступны из GUI, `tools/**` без роли показывает «Нет доступа» без запросов.

1. Добавить в [`ipa-shell.component.ts`](../src/app/pages/dictionary/ipa-shell/ipa-shell.component.ts:30) второй уровень навигации `SUBTABS`:
   - «Гласные» → `vowels/pivot`, `vowels/grid`;
   - «Согласные» → `consonants/pivot`, `consonants/grid`, `consonants/other`, `consonants/nonpulmonic`;
   - «Каталог» → `phonemes`, `inventory`, `segment`;
   - «Инструменты» → `check`, `check/summary`, `check/orphans`, `check/coverage` (только автор/админ).
2. Вычислять активный подпункт по URL с выбором самого длинного совпадения, иначе `check` будет активен на всех диагностических страницах.
3. Отрисовать под вкладками `<nav class="ipa-shell__subnav" aria-label="Подразделы">` с `routerLink` и активным состоянием.
4. Добавить переключатель «Настенная таблица / Сетка» на pivot-страницах и ссылки «Прочие знаки» / «Непульмонические» на consonant pivot.
5. Добавить кросс-ссылки диагностики: сводка → `check?lang=`, сверка → `check/orphans?lang=`, покрытие → `inventory?q=`.
6. Закрыть расхождение с дизайном для `tools/check*` без роли: показывать «Нет доступа» вместо редиректа на `vowels/pivot`.
7. Добавить тесты: поднавигация, активный подпункт, скрытие `tools` без роли, deep-link на все 14 маршрутов, кросс-ссылки.
8. Обновить [`ipa-dictionary-tech-debt.md`](../docs/DESIGN/ipa-dictionary-tech-debt.md:1) и [`ipa-dictionary-screens.md`](../docs/DESIGN/ipa-dictionary-screens.md:1) по итогам.

## 5. Файловая карта

```text
src/app/entities/ipa/
  api/
    ipa-notation-api.service.ts
    ipa-notation-api.service.spec.ts
    ipa-dto.adapter.ts
    ipa-dto.adapter.spec.ts
    index.ts
  model/
    ipa.types.ts
    ipa-glossary.ts
    ipa-display-mode.ts
    index.ts
  lib/
    ipa-filter.utils.ts
    ipa-search.utils.ts
    ipa-sort.utils.ts
  ui/
    ipa-symbol/
    ipa-symbol-panel/
    ipa-table-shell/
    ipa-state-block/
    ipa-filter-bar/
    ipa-mode-toggle/
    ipa-term/
    ipa-glossary/
    ipa-help-card/
  index.ts

src/app/features/ipa-dictionary/
  services/
    ipa-dictionary.store.ts
    ipa-dictionary.store.spec.ts
    ipa-help.store.ts
  components/
    ipa-vowel-pivot/
    ipa-vowel-grid/
    ipa-consonant-pivot/
    ipa-consonant-grid/
    ipa-other-symbols/
    ipa-nonpulmonic/
    ipa-suprasegmental/
    ipa-phonemes/
    ipa-inventory/
    ipa-segment-form/
    ipa-segment-result/
    ipa-check-table/
    ipa-check-summary/
    ipa-orphan-list/
    ipa-coverage-table/
  types/
    ipa-dictionary.types.ts
  utils/
  index.ts

src/app/pages/dictionary/
  ipa-shell/
  ipa-vowel-pivot-page/
  ipa-vowel-grid-page/
  ipa-consonant-pivot-page/
  ipa-consonant-grid-page/
  ipa-other-symbols-page/
  ipa-nonpulmonic-page/
  ipa-suprasegmental-page/
  ipa-phonemes-page/
  ipa-inventory-page/
  ipa-segment-page/
  ipa-check-page/
  ipa-check-summary-page/
  ipa-orphans-page/
  ipa-coverage-page/
```

## 6. Маршруты

| Путь                                    | Компонент                        | Guard                  |
| --------------------------------------- | -------------------------------- | ---------------------- |
| `dictionary/ipa`                        | redirect `vowels/pivot`          | `ipaDictionaryEnabled` |
| `dictionary/ipa/vowels/pivot`           | `IpaVowelPivotPageComponent`     | —                      |
| `dictionary/ipa/vowels/grid`            | `IpaVowelGridPageComponent`      | —                      |
| `dictionary/ipa/consonants/pivot`       | `IpaConsonantPivotPageComponent` | —                      |
| `dictionary/ipa/consonants/grid`        | `IpaConsonantGridPageComponent`  | —                      |
| `dictionary/ipa/consonants/other`       | `IpaOtherSymbolsPageComponent`   | —                      |
| `dictionary/ipa/consonants/nonpulmonic` | `IpaNonpulmonicPageComponent`    | —                      |
| `dictionary/ipa/suprasegmental`         | `IpaSuprasegmentalPageComponent` | —                      |
| `dictionary/ipa/phonemes`               | `IpaPhonemesPageComponent`       | —                      |
| `dictionary/ipa/inventory`              | `IpaInventoryPageComponent`      | —                      |
| `dictionary/ipa/segment`                | `IpaSegmentPageComponent`        | —                      |
| `dictionary/ipa/tools/check`            | `IpaCheckPageComponent`          | `authorGuard`          |
| `dictionary/ipa/tools/check/summary`    | `IpaCheckSummaryPageComponent`   | `authorGuard`          |
| `dictionary/ipa/tools/check/orphans`    | `IpaOrphansPageComponent`        | `authorGuard`          |
| `dictionary/ipa/tools/check/coverage`   | `IpaCoveragePageComponent`       | `authorGuard`          |

Важно: маршрут `dictionary/ipa` объявить раньше `dictionary`, иначе `**` внутри Hanzi-словаря перехватит путь.

## 7. Состояние и URL

| Параметр                            | Где                          | Смысл                     |
| ----------------------------------- | ---------------------------- | ------------------------- |
| `symbol`                            | pivot/grid/phoneme/inventory | выбранный символ          |
| `q`                                 | grid/phoneme/inventory       | поиск                     |
| `height`, `backness`, `roundedness` | `vowels/grid`                | фильтры гласных           |
| `manner`, `place`, `voicing`        | `consonants/grid`            | фильтры согласных         |
| `type`, `tone`                      | `phonemes`                   | фильтры каталога          |
| `ipa`                               | `segment`                    | входная строка            |
| `lang`, `tier`                      | `tools/check`                | фильтры сверки            |
| `mode`                              | все                          | `simple` / `pro`          |
| `help`                              | все                          | открытый термин глоссария |

Store не пишет в URL напрямую: shell/page синхронизирует query params через `Router.navigate(..., { replaceUrl: true })` и подписывается на `ActivatedRoute.queryParamMap`.

## 8. Тесты

| Уровень     | Что проверяем                                                          |
| ----------- | ---------------------------------------------------------------------- |
| API-адаптер | `{data,total}` → `{items,total}`, пустые значения, `null`              |
| API-сервис  | таймаут, пустой `segment`, ошибки 401/403, отсутствие запроса без роли |
| Store       | загрузка, кэш, повторный вызов, ошибка и retry, выбор символа, режим   |
| Компоненты  | рендер из мока, пусто/ошибка, фильтры, сортировка, мобильный режим     |
| Help layer  | глоссарий, синонимы, режим, onboarding, клавиатура                     |
| Маршруты    | guard `authorGuard`, редирект `/dictionary/ipa`, активная вкладка      |

Требование проекта — покрытие ≥ 80% по statements/branches/functions/lines. Для компонентов использовать Vitest + `TestBed`, мокать store/API, не ходить в реальный HTTP.

## 9. Риски

| Риск                                          | Решение                                                     |
| --------------------------------------------- | ----------------------------------------------------------- |
| `/dictionary` перехватывает `/dictionary/ipa` | объявить `dictionary/ipa` раньше                            |
| Pivot не влезает на планшет                   | sticky-колонки, «Только заполненные», горизонтальный скролл |
| Нет endpoint символа                          | панель из загруженного списка + переход в каталог           |
| Нет аудио                                     | не показывать плеер; примеры текстом                        |
| Большой `/phoneme`                            | виртуальный скролл CDK                                      |
| Неизвестные значения DTO                      | показывать как есть, «—» для пустых                         |
| `check*` доступны не тем                      | guard + отсутствие запроса без роли                         |
| IPA-глифы «тофу»                              | Charis SIL уже подключён; проверить fallback                |
| Combining marks теряются                      | не нормализовать визуально, тесты на диакритику             |

## 10. Definition of Done

- все 14 маршрутов открываются и имеют активную вкладку;
- все 14 ресурсов доступны из GUI через вкладки и поднавигацию, а не только по прямому URL;
- pivot на mobile заменяется карточками;
- панель символа работает с клавиатуры и на mobile;
- простой режим скрывает технические поля, профессиональный — показывает;
- глоссарий и подсказки доступны с любого экрана;
- `check*` не делают запрос без роли;
- тесты покрывают API, store и каждый ресурс;
- `npm run verify` зелёный;
- документация и `docs/INDEX.md` обновлены.

## 11. Порядок коммитов

1. `[NUMBER_ipa-dictionary] add ipa env flag and api entities`
2. `[NUMBER_ipa-dictionary] add ipa shell routes and menu`
3. `[NUMBER_ipa-dictionary] add ipa shared ui and help layer`
4. `[NUMBER_ipa-dictionary] add vowel resources`
5. `[NUMBER_ipa-dictionary] add consonant resources`
6. `[NUMBER_ipa-dictionary] add suprasegmental and catalog`
7. `[NUMBER_ipa-dictionary] add segmentation`
8. `[NUMBER_ipa-dictionary] add diagnostics tools`
9. `[NUMBER_ipa-dictionary] add ipa tests and docs`

Перед merge: `npm run verify`, проверка адаптива и ролей, merge `--no-ff`, ветку не удалять.

## 12. Статус реализации

> Зафиксировано: 2026-12-16, обновлено по итогам этапа 9.1 «Поднавигация IPA».

| Блок                           | Статус          | Комментарий                                                                              |
| ------------------------------ | --------------- | ---------------------------------------------------------------------------------------- |
| Этапы 1–8                      | ✅ Выполнено    | инфраструктура, компоненты, store, диагностика, поясняющий слой                           |
| 14 маршрутов ресурсов          | ✅ Выполнено    | все объявлены в [`ipa.routes.ts`](../src/app/app/ipa.routes.ts:1)                         |
| Верхние вкладки оболочки       | ✅ Выполнено    | пять вкладок, «Инструменты» скрыта без роли                                              |
| Поднавигация разделов          | ✅ Выполнено    | `SUBTABS` в оболочке, активный подпункт по самому длинному совпадению                     |
| Переключатели pivot ↔ grid     | ✅ Выполнено    | на pivot есть «Настенная таблица / Сетка», на consonant pivot — other/nonpulmonic         |
| Кросс-ссылки диагностики       | ✅ Выполнено    | сводка → сверка/сироты, сверка → сироты/каталог, покрытие → инвентарь, сироты → каталог   |
| Guard `tools/check*`           | ✅ Выполнено    | без роли — «Нет доступа» без запросов; с ролью работает прежний `tools`-маршрут          |
| Onboarding из 3 шагов          | ❌ Не выполнено | ключ `lingua-code.ipa.onboarding-seen` не используется                                   |
| Фокус-возврат диалога «?»      | ⚠️ Не проверено | открытие работает, возврат фокуса не проверен вручную                                    |
| Адаптив 768–1199px             | ⚠️ Частично     | consonant pivot проверен только сборкой                                                  |
| Deep-link `?help=`             | ⚠️ Частично     | поповер открывается, прокрутка к термину не реализована                                  |
| E2E/скриншот-тесты             | ❌ Не выполнено | покрыты чистые функции, store и оболочка; E2E/скриншотов нет                             |
| Этап 9 «QA и приёмка»          | ⚠️ Частично     | навигационный дефект закрыт в 9.1; остаются визуальный прогон, клавиатура и E2E           |
| Этап 9.1 «Поднавигация IPA»    | ✅ Выполнено    | поднавигация, pivot ↔ grid, кросс-ссылки, поведение без роли и тесты                      |

**Итог:** этапы 1–8 и 9.1 закрыты. Все 14 ресурсов доступны из GUI, `tools/**` без роли показывает «Нет доступа» без запросов. Этап 9 остаётся частично открытым из-за визуального прогона адаптива/клавиатуры и отсутствия E2E-тестов.
