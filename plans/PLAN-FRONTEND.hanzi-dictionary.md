# Frontend plan: словарь Hanzi (словарная подсистема)

Источник идеи: [`PLAN-FRONTEND.hanzi-dictionary.idea.md`](PLAN-FRONTEND.hanzi-dictionary.idea.md:1).
Связанные документы: [`PLAN-FRONTEND.hanzi-storage.md`](PLAN-FRONTEND.hanzi-storage.md:1) · [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:54) · [`CJK-CONTENT.md`](../docs/CONTENT/CJK-CONTENT.md:1) · [`ARCHITECTURE.core.md`](../docs/ARCHITECTURE/ARCHITECTURE.core.md:1) · [`wireframes`](../docs/DESIGN/hanzi-dictionary-screens.md:1) · [`tech-debt`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1).

> **Статус:** draft, контракт сверен с OpenAPI и Orval-клиентами **2026-12-13**. Бэкенд для read-only MVP практически готов (см. §1.4); план обновлён под фактическую форму ответов (`{data}`, `{items}`, `{systems}`, `{data,total}`) и новые поля DTO. Локальных CC-CEDICT/Unihan, клиентских индексов и внешнего TTS-сервиса в проекте нет — план это учитывает.

**Дизайн (wireframes):** [`screens`](../docs/DESIGN/hanzi-dictionary-screens.md:1) · [`search`](../docs/DESIGN/hanzi-dictionary-search.md:1) · [`entry`](../docs/DESIGN/hanzi-dictionary-entry.md:1) · [`lexeme`](../docs/DESIGN/hanzi-dictionary-lexeme.md:1) · [`phrase`](../docs/DESIGN/hanzi-dictionary-phrase.md:1) · [`radicals`](../docs/DESIGN/hanzi-dictionary-radicals.md:1) · [`tech-debt`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1)

**Бэклог:** [`TASKS.md` §H16](../TASKS.md:1130) — Pleco-паритет, недостающие вкладки и система ввода.

---

## 0. Цель и границы

**Цель.** Дать отдельную словарную подсистему по пути `/dictionary`: поиск иероглифа, слова или фразы, статья с динамическим набором карточек, разбор состава, порядок черт, аудио, уровни HSK/TOCFL, лицензии источников. Словарь одновременно — справочник для обучающегося и инструмент автора курсов.

**В границах MVP:**

- read-only словарь (без редактирования данных);
- поиск по иероглифу, пиньиню (с тонами, цифрами, без тонов), определению;
- статья иероглифа (`/hanzi/entry/{glyph}`), статья слова/лексемы (`/hanzi/lexeme/{id}`), разбор фразы через токенизацию;
- динамические карточки по фактическому наличию данных;
- переиспользование существующих компонентов: `app-pinyin-keyboard`, `app-tone-colored-text`, `app-lexeme-display`, Hanzi-движок для порядка черт;
- адаптивность mobile / tablet / desktop;
- локальная история просмотров;
- лицензионная атрибуция источников.

**Вне границ MVP:**

- админское редактирование (`PUT /hanzi/entry/**`, `/components`, `/readings` (+PATCH), `/audio`, `PUT /hanzi/lexeme/{id}`, `PUT /hanzi/glyph/{glyph}`) — отдельный этап; эндпоинты и Orval-клиенты уже существуют;
- импорт CC-CEDICT/Unihan и любые клиентские индексы;
- полнотекстовый поиск по русским/английским определениям слов (нужен бэкенд);
- коллокации «слова, содержащие иероглиф» (нужен бэкенд);
- синхронизация истории/избранного с сервером;
- встраивание компонентов словаря в редактор карточек (межфичевые импорты запрещены FSD).

---

## 1. Реальность на земле: что уже есть

### 1.1. Сгенерированные Orval-клиенты

Все клиенты уже сгенерированы в [`src/app/shared/api/generated/`](../src/app/shared/api/generated/index.ts:1), модели — в `generated/models/`. Писать HTTP вручную не нужно, кроме тонкой обёртки-адаптера.

| Клиент | Ключевые методы | Форма ответа | Назначение |
| --- | --- | --- | --- |
| [`hanzi-search.ts`](../src/app/shared/api/generated/hanzi-search.ts:153) | `hanziSearch(params)` | `{ items, page, pageSize, total, sort }` | Поиск **иероглифов** по `query`, пиньиню, определению; фильтры `scheme/system/version/level/radical`, пагинация |
| [`hanzi-entry.ts`](../src/app/shared/api/generated/hanzi-entry.ts:83) | `hanziEntryGet(glyph)`, `hanziEntryBatch(req)` | `{ data }`; батч `{ data: { items, order, missing } }` | Полный агрегат иероглифа; батч до 100, `include[]` |
| [`hanzi-component.ts`](../src/app/shared/api/generated/hanzi-component.ts:156) | `hanziEntryComponents`, `hanziEntryVariants`, `hanziEntryRelations` | `{ items }` | Состав `depth <= 3` (default 2), варианты начертания, связи |
| [`hanzi-lexeme.ts`](../src/app/shared/api/generated/hanzi-lexeme.ts:155) | `hanziLexemeGet(id)`, `hanziLexemeSearch({ text })`, `hanziLexemeUpdate(id, req)` | `{ data }`; поиск `{ data, total }` | Слова и фразы: точный текст или фрагмент пиньиня; `update` — admin-only |
| [`hanzi-tokenization.ts`](../src/app/shared/api/generated/hanzi-tokenization.ts:82) | `hanziTokenize({ text, mode, expand })` | `{ tokens }` | Жадная сегментация, `expand: ['lexeme']`, ≤ 2000 графем |
| [`hanzi-audio.ts`](../src/app/shared/api/generated/hanzi-audio.ts:82) | `hanziEntryAudio(glyph)` | `{ items }` | `url`, `mime`, `readingKey`, `checksum`, `source`, `license` |
| [`hanzi-radicals.ts`](../src/app/shared/api/generated/hanzi-radicals.ts:81) | `hanziRadicalsList()` | `{ data, total }` | 214 радикалов Канси (`number`, `glyph`, `strokeCount`, `variants[]`) |
| [`hanzi-reference.ts`](../src/app/shared/api/generated/hanzi-reference.ts:81) | `hanziReferenceSystems()` | `{ systems }` | HSK / TOCFL: `code`, `version`, `name`, `levels[]` |
| [`hanzi-manifest.ts`](../src/app/shared/api/generated/hanzi-manifest.ts:153) | `hanziEntryManifest(params)` | `{ datasetVersion, datasetChecksum, generatedAt, count, counts, groups, sources, entries, page, pageSize, total, sort }` | Версия датасета, счётчики, группы, источники, страницы |
| [`hanzi-glyph.ts`](../src/app/shared/api/generated/hanzi-glyph.ts:1) | `hanziGlyphGet`, `hanziGlyphBatch`, `hanziGlyphManifest`, `hanziGlyphReplace` | `{ data }` / `{ data: { items, order, missing } }` | Штриховые модели для анимации; `Replace` — admin-only upsert |
| [`hanzi-license.ts`](../src/app/shared/api/generated/hanzi-license.ts:1), [`hanzi-glyph-license.ts`](../src/app/shared/api/generated/hanzi-glyph-license.ts:1) | `hanziEntryLicenseList()`, `hanziGlyphLicenseList()` | `{ data, total }` | Обязательная атрибуция: `attributionText`, `sourceUrl`, `redistributable`, `permissionStatus`, `checkedAt` |
| [`hanzi-entry-admin.ts`](../src/app/shared/api/generated/hanzi-entry-admin.ts:83), [`hanzi-reading-admin.ts`](../src/app/shared/api/generated/hanzi-reading-admin.ts:1), [`hanzi-audio-admin.ts`](../src/app/shared/api/generated/hanzi-audio-admin.ts:1) | `hanziEntryReplace`, `hanziEntryComponentsReplace`, `hanziEntryReadingsReplace/Patch`, `hanziEntryAudioReplace` | `{ data }` / `{ items }` | Админские PUT уже сгенерированы (этап 5, вне read-only MVP) |

### 1.2. Форма данных, которую реально отдаёт бэкенд

- [`HanziEntry`](../src/app/shared/api/generated/models/hanziEntry.ts:18): `glyph`, `script`, `unicodeCodepoint`, `gb18030Code`, `strokeCount`, `frequencyRank`, `etymology`, `source`, `license`, `graphicsAvailable`, `links?`, `readings[]`, `variants[]`, `levels[]`, `senses[]`, `components[]`, `audio[]`, `datasetVersion`, `updatedAt`.
- [`HanziSenseResponse`](../src/app/shared/api/generated/models/hanziSenseResponse.ts:9): `id`, `senseOrder`, `partOfSpeech`, `definitionRu`, `definitionEn`, `definitionZh`, `examples[]`, `source`, `license`. Пример [`HanziSenseExampleResponse`](../src/app/shared/api/generated/models/hanziSenseExampleResponse.ts:9): `order`, `textZh`, `pinyin`, `translationRu`, `source`, `license`.
- [`HanziReadingResponse`](../src/app/shared/api/generated/models/hanziReadingResponse.ts:8): `readingKey`, `scheme` (pinyin/zhuyin/palladius), `value`, `tone`, `primary`, `common`, `locale`, `contextHint`, `source`, `license`.
- [`HanziComponentResponse`](../src/app/shared/api/generated/models/hanziComponentResponse.ts:8): `glyph`, `role`, `position`, `order`, `source`, `license`.
- [`HanziVariantResponse`](../src/app/shared/api/generated/models/hanziVariantResponse.ts:8): `glyph`, `relation`, `note`.
- [`HanziRelationResponse`](../src/app/shared/api/generated/models/hanziRelationResponse.ts:8): `glyph`, `relationType`, `weight`, `system`, `version`, `note`.
- [`HanziLevelResponse`](../src/app/shared/api/generated/models/hanziLevelResponse.ts:8): `system`, `version`, `name`, `level`, `source`, `license`.
- [`HanziAudioResponse`](../src/app/shared/api/generated/models/hanziAudioResponse.ts:8): `checksum`, `readingKey`, `url`, `mime`, `source`, `license`.
- [`HanziLexeme`](../src/app/shared/api/generated/models/hanziLexeme.ts:15): `id`, `text`, `pinyin`, `wordType`, `frequencyRank`, `glossKnown`, `glossLearning`, `glyphs[]` (`glyph`, `position`), `levels[]`, `senses[]`, `audio[]`, `datasetVersion`, `updatedAt`.
- [`HanziSearchItemResponse`](../src/app/shared/api/generated/models/hanziSearchItemResponse.ts:10): `glyph`, `script`, `primaryReading`, `gloss`, `levels[]`, `frequencyRank`, `score`.
- [`HanziTokenResponse`](../src/app/shared/api/generated/models/hanziTokenResponse.ts:9): `text`, `start`, `end`, `lexemeId`, `lexeme` (только `text`, `pinyin`, `glossLearning`).
- [`HanziEntryBatchRequest`](../src/app/shared/api/generated/models/hanziEntryBatchRequest.ts:11): `glyphs[]` (≤ 100), `include[]` (набор включаемых секций; допустимые значения в OpenAPI не описаны).
- [`HanziLicenseResponse`](../src/app/shared/api/generated/models/hanziLicenseResponse.ts:8): `source`, `license`, `attributionText`, `sourceUrl`, `redistributable`, `permissionStatus`, `checkedAt`.

**Важно про обёртки (адаптеры обязаны поддержать все пять форм):**

| Форма | Где |
| --- | --- |
| `{ data: T }` | `hanziEntryGet`, `hanziLexemeGet`, `hanziEntryBatch`, `hanziGlyphGet`, `hanziGlyphReplace` |
| `{ data: T[], total }` | `hanziLexemeSearch`, `hanziRadicalsList`, `hanziEntryLicenseList`, `hanziGlyphLicenseList` |
| `{ items: T[] }` | `hanziEntryComponents`, `hanziEntryVariants`, `hanziEntryRelations`, `hanziEntryAudio`, admin-readings |
| `{ systems: T[] }` | `hanziReferenceSystems` |
| «плоский» объект | `hanziSearch` (`items/page/pageSize/total/sort`), `hanziEntryManifest`, `hanziTokenize` (`tokens`) |

### 1.3. Чего на бэкенде нет (и нельзя притвориться, что есть)

| Нужно идее | Реальность | Решение в плане |
| --- | --- | --- |
| CC-CEDICT / Unihan локально | Нет, данные в `hanzi_*` на сервере | Только API; никаких локальных индексов |
| `kFrequency` | Есть `frequencyRank` в entry/search | Использовать `frequencyRank` |
| `kRSUnicode` (радикал) | В `HanziEntry` поля радикала по-прежнему нет | Карточка радикала — только если `components[]` содержит `role = radical`; иначе бэкенд-тикет |
| `kSemanticVariant` | Есть `GET /entry/{glyph}/variants` | Карточка вариантов |
| Порядок черт как внешние GIF/SVG | Есть `glyph/{glyph}`, `glyph/batch`, `glyph/manifest` (`strokes/medians`) | Рисовать существующим Hanzi-движком; внешние ассеты не нужны |
| Внешний TTS-сервис | Есть `audio[]` (`url`, `checksum`, `readingKey`) | URL из `audio[]`, fallback `speechSynthesis` `zh-CN` |
| Коллокации (обратный индекс) | Эндпоинта нет | Карточка не рендерится; бэкенд-тикет |
| Омофоны / похожие по чтению | Отдельного эндпоинта нет | Приближение через `/hanzi/search?query=<pinyin>` + фильтр по `primaryReading`; бэкенд-тикет |
| Поиск русских/английских значений **слов** | Лексемы ищутся только по `text`; поиска по определению нет | MVP: значения — только у иероглифов через `gloss`; бэкенд-тикет |
| Поиск слова по пиньиню с пагинацией | `hanziLexemeSearch` принимает только `text`, возвращает `{data,total}` без `page/pageSize` | MVP: ограниченная выдача + токенизация; бэкенд-тикет |
| История/заметки пользователя | API нет | localStorage в фиче |
| Админское редактирование | **Уже есть**: `PUT /entry/{glyph}`, `/components`, `/readings` (+PATCH), `/audio`, `PUT /lexeme/{id}`, `PUT /glyph/{glyph}` | Не gap; вынести в этап 5, в read-only MVP не использовать |
| `links` в `HanziEntry` | Поле есть, но содержит только `{ glyph }` и семантика не описана | Не использовать до уточнения контракта; бэкенд-тикет |
| Локализация `gloss` | Одна строка без поля языка | Показывать как есть; язык определять эвристикой нельзя — бэкенд-тикет |
| `query` в `/hanzi/search` необязателен | Поведение пустого `query` (список по фильтрам?) в OpenAPI не описано | Не строить на этом навигацию до подтверждения; бэкенд-тикет |

### 1.4. Оценка готовности бэкенда под MVP (2026-12-13)

| Область | Готовность | Комментарий |
| --- | --- | --- |
| Read-only контракт MVP | **~90%** | Есть все нужные чтения: entry, lexeme, tokenize, search, radicals, reference-systems, manifest, licenses, audio, glyph |
| Поиск иероглифов | **~90%** | `query` + `scheme/system/version/level/radical` + 0-based пагинация + `sort` (default `frequency`) |
| Поиск лексем | **~50%** | Только `text`, без пагинации/фильтров/поиска по определениям |
| Статья иероглифа | **~95%** | Все карточки обеспечены данными; нет `radicalNumber`, `links` не документирован |
| Статья лексемы / фраза | **~85%** | `lexeme/{id}` и `tokenize` (`expand:['lexeme']`, ≤ 2000 графем) есть; нет коллокаций и омофонов |
| Аудио и лицензии | **~95%** | `audio[]` с `checksum`/`readingKey`; лицензии с `attributionText`/`sourceUrl`/`redistributable` |
| Порядок черт | **100%** | `glyph` GET/batch/manifest + `ETag`/`If-None-Match` |
| Админские мутации | **100%** (вне MVP) | Все PUT/PATCH сгенерированы, включая glyph upsert и lexeme update |
| Кэширование | **100%** (бэкенд) | `ETag`/`304` на всех GET; фронту осталось реализовать кэш |
| Безопасность админки | **под вопросом** | В OpenAPI нет `security`-схемы; защита описана только ответом `403` — проверить на бэкенде |

**Вердикт:** бэкенд **готов для старта read-only MVP**, блокеров нет. Ограничения (`коллокации`, `омофоны`, `radicalNumber`, пагинация лексем, поиск слов по определению) не мешают MVP — соответствующие карточки просто не рендерятся. Сам план был написан под более ранний контракт: исправлены формы ответов (`{items}`, `{systems}`), новые поля DTO и наличие админских клиентов. Фронтенд-реализация — **0%** (фичи, страниц, маршрутов и сервисов словаря ещё нет).

---

## 2. Идея → реальность: ключевые решения

1. **Не переносить клиентскую нормализацию/индексацию из идеи.** Материализованный поисковый индекс уже на сервере (`/hanzi/search`). Клиент нормализует только ввод: NFC, пиньинь-цифры → диакритика, снятие тонов, определение письменности.
2. **Единица статьи — иероглиф, а не слово.** Статья слова существует только как `lexeme` по `id`; для произвольной фразы — токенизация и разбор по токенам.
3. **Динамические карточки сохраняются**, но условия рендера привязаны к реальным полям DTO, а не к CEDICT/Unihan.
4. **Никаких «пустых» карточек.** Нет данных — нет карточки; это главный UX-инвариант идеи.
5. **Авторский инструмент — через ссылки, не через импорты.** Редактор карточек не может импортировать фичу словаря (FSD); интеграция — маршрут `/dictionary?q=...` и копирование значений.
6. **Извлекаемость.** Вся подсистема — страницы + одна фича + API-сервисы в `entities/chinese`; публичный API через `index.ts`, без обратных зависимостей.
7. **Pleco-парадигма.** Search-first toolbar, компактные результаты, master-detail на `≥ 768px`, вкладки статьи `DICT` / `STROKE` / `CHARS` / `SENTS`; `WORDS` скрыта до появления API.
8. **Всё недоступное — в техдолг.** Handwriting, OCR, голос, wildcard, mixed-поиск, dictionary groups, `WORDS` и коллокации не имитируются; реестр — [`tech-debt`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1).

---

## 3. Архитектура и размещение (FSD)

```mermaid
flowchart TB
  Routes[app.routes] --> Pages[pages/dictionary]
  Pages --> Feature[features/hanzi-dictionary]
  Feature --> ChineseApi[entities/chinese/api]
  Feature --> ChineseUi[entities/chinese/ui]
  Feature --> ChineseLib[entities/chinese/lib]
  ChineseApi --> Generated[shared/api/generated]
  Feature --> Shared[shared/api + shared/ui]
  Menu[widgets/menu-tools] --> Routes
```

```text
src/app/
├── pages/dictionary/
│   ├── dictionary-shell/                # toolbar + master-detail + вкладки
│   ├── dictionary-page/                 # /dictionary — поиск и результаты
│   ├── hanzi-entry-page/                # /dictionary/entry/:glyph
│   ├── hanzi-lexeme-page/               # /dictionary/lexeme/:id
│   ├── hanzi-phrase-page/               # /dictionary/phrase?text=...
│   └── hanzi-radicals-page/             # /dictionary/radicals
├── features/hanzi-dictionary/
│   ├── components/
│   │   ├── dictionary-toolbar/          # меню, поиск, режим, фильтры
│   │   ├── result-row/                  # компактная строка результата
│   │   ├── dictionary-search-bar/       # ввод + режимы + подсказки
│   │   ├── search-results/              # список результатов
│   │   ├── article-header/              # якорь статьи
│   │   ├── article-tabs/                # DICT / STROKE / CHARS / SENTS
│   │   ├── popup-definition/            # overlay мини-статьи
│   │   ├── cards/                       # cards внутри DICT: meanings, levels,
│   │   │                                # audio, license, history
│   │   ├── radical-picker/              # 214 радикалов + иероглифы
│   │   ├── level-filter/                # HSK/TOCFL
│   │   └── license-attribution/
│   ├── services/
│   │   ├── dictionary-store.ts          # signals + URL sync + история
│   │   └── dictionary-audio.service.ts  # audio[] + speechSynthesis fallback
│   ├── types/
│   │   ├── dictionary-article.types.ts  # section descriptors, view models
│   │   └── dictionary-search.types.ts
│   ├── utils/
│   │   ├── search-input.utils.ts        # детект письменности, нормализация
│   │   └── article-builder.ts           # чистый билдер карточек
│   └── index.ts
├── entities/chinese/
│   ├── api/
│   │   ├── hanzi-entry-api.service.ts   # entry, batch, components, variants,
│   │   │                                # relations, audio, manifest, license
│   │   ├── hanzi-lexicon-api.service.ts # search, lexeme, tokenize, radicals,
│   │   │                                # reference-systems
│   │   └── hanzi-dto.adapter.ts         # unwrap {data}/{items}/{systems}/{data,total}
│   └── model/hanzi-lexicon.types.ts     # DTO-алиасы и доменные view-типы
```

**Правила:**

- `pages/dictionary` импортирует только `features/hanzi-dictionary`, `entities/chinese`, `shared`.
- `features/hanzi-dictionary` **не импортирует** другие фичи.
- HTTP — только через сервисы `entities/chinese/api`; сгенерированные клиенты не вызываются из компонентов.
- Состояние — Angular signals; RxJS только на границе HTTP (`switchMap`, `debounceTime`, `takeUntilDestroyed`).
- Админские клиенты (`hanzi-entry-admin`, `hanzi-reading-admin`, `hanzi-audio-admin`, `hanziLexemeUpdate`, `hanziGlyphReplace`) уже сгенерированы, но в `features/hanzi-dictionary` read-only MVP **не импортируются**; для этапа 5 — отдельный сервис в `entities/chinese/api`.
- Адаптер нормализует **все** формы ответов: `{data}`, `{data,total}`, `{items}`, `{systems}` и «плоские» объекты (`search`, `manifest`, `tokenize`).

---

## 4. Маршруты и точки входа

Внутри layout-shell [`app.routes.ts`](../src/app/app/app.routes.ts:40) (за `authGuard` родителя):

| Путь | Компонент | Доступ | Назначение |
| --- | --- | --- | --- |
| `/dictionary` | `DictionaryPageComponent` | authenticated | Поиск, подсказки, результаты |
| `/dictionary/entry/:glyph` | `HanziEntryPageComponent` | authenticated | Статья иероглифа |
| `/dictionary/lexeme/:id` | `HanziLexemePageComponent` | authenticated | Статья слова/фразы |
| `/dictionary/phrase` | `HanziPhrasePageComponent` | authenticated | Разбор произвольной фразы (`?text=`) |
| `/dictionary/radicals` | `HanziRadicalsPageComponent` | authenticated | Каталог 214 радикалов |

- Состояние поиска — в query params: `q`, `mode`, `scheme`, `system`, `version`, `level`, `radical`, `page`, `pageSize`, `sort`; активная вкладка статьи — `tab` (`dict`/`stroke`/`chars`/`sents`). Это даёт shareable-ссылки и корректный back/forward.
- На `≥ 768px` поиск и статья работают в master-detail (список + статья); на mobile — отдельные маршруты.
- Пункт «Словарь» добавляется в [`menu-tools.component.html`](../src/app/widgets/menu-tools/menu-tools.component.html:7) рядом с авторскими инструментами; для обучающегося доступен прямой путь `/dictionary`.
- Переход из редактора карточек — обычная ссылка `/dictionary?q=<лексема>`, без импорта компонентов.
- Авторский режим редактирования (`/tools/dictionary`, `authorGuard`) — отдельный этап 5, не блокирует MVP.

---

## 5. Поисковый пайплайн

```mermaid
flowchart TD
  Input[Ввод] --> Detect{Письменность}
  Detect -->|Один иероглиф| GlyphSearch[hanziSearch query=glyph]
  Detect -->|Несколько иероглифов| LexemeExact[hanziLexemeSearch text=...]
  LexemeExact -->|найдено| LexemePage[Статья лексемы]
  LexemeExact -->|не найдено| Tokenize[hanziTokenize expand lexeme]
  Tokenize --> PhrasePage[Разбор фразы]
  Detect -->|Латиница| Pinyin[нормализация пиньиня]
  Pinyin --> GlyphSearch
  Pinyin --> LexemePinyin[hanziLexemeSearch text=pinyin]
  Detect -->|Кириллица| Hint[Подсказка: введите hanzi или pinyin]
  GlyphSearch --> Results[Группы: Иероглифы и Слова]
  LexemePinyin --> Results
```

**Правила ввода:**

- **Hanzi:** 1 графема → `/hanzi/entry/{glyph}`; 2+ графемы → сначала точная лексема, затем токенизация.
- **Пиньинь:** `mā`, `ma1`, `ma` → нормализация через существующие утилиты [`tone-stripping.ts`](../src/app/entities/chinese/lib/tone-marks/tone-stripping.ts:1) и [`apply-tone.ts`](../src/app/entities/chinese/lib/tone-marks/apply-tone.ts:1). Запрос отправляется и в исходном, и в нормализованном виде (без тонов), результаты дедуплицируются.
- **Палладица:** обратная конвертация не нужна — бэкенд принимает `match=palladius` и ищет подстроку по сохранённым palladius-чтениям ([`PLAN-FRONTEND.hanzi-palladius-search.md`](./PLAN-FRONTEND.hanzi-palladius-search.md:1)). Кириллица в `auto`/`pinyin` ищет только слова; иероглифы не ищутся, т.к. `/hanzi/search` поддерживает только `scheme=pinyin`. Прямой конвертер [`pinyinToPalladius()`](../src/app/entities/chinese/lib/pinyin/romanization/palladius.ts:373) остаётся для автозаполнения в редакторе.
- **Определения:** `/hanzi/search?query=<строка>` ищет по `gloss` иероглифов; для слов поиска по определению нет — честно показываем секцию «слова не найдены» и бэкенд-тикет.
- **Подсказки:** debounce 250–300 мс, минимум 1 графема для hanzi и 2 латинских символа; отмена предыдущего запроса через `switchMap`; кэш последних запросов в памяти.
- **Фильтры:** `level` + `system`/`version` из [`/hanzi/reference-systems`](../src/app/shared/api/generated/hanzi-reference.ts:81) (ответ `{systems}`), радикалы из [`/hanzi/radicals`](../src/app/shared/api/generated/hanzi-radicals.ts:81) (ответ `{data,total}`), `scheme` (pinyin/zhuyin/palladius), `pageSize` (default 50), `sort` (default `frequency`; `score` — для релевантности).
- **Пустой `query`:** параметр необязателен, но поведение пустого запроса в OpenAPI не описано — не использовать как «просмотр всех» до подтверждения бэкендом.
- **Экранная клавиатура:** переиспользуется [`PinyinKeyboardComponent`](../src/app/entities/chinese/ui/pinyin-keyboard/pinyin-keyboard.component.ts:43), встроенная в панель под строкой поиска.
- **Пустая выдача:** не пустая страница — блок «Не найдено» с тремя шагами: нормализованный пиньинь, ближайшие иероглифы по `search`, ссылка на радикалы; при `HANZI_DATASET_NOT_READY` — сообщение о версии датасета из manifest.

---

## 6. Модель статьи и движок карточек

### 6.1. Типы

```ts
type DictionarySubject =
  | { kind: 'glyph'; entry: HanziEntry }
  | { kind: 'lexeme'; lexeme: HanziLexeme };

type DictionaryCard =
  | { kind: 'meanings'; senses: HanziSenseResponse[] }
  | { kind: 'examples'; examples: HanziSenseExampleResponse[] }
  | { kind: 'composition'; components: HanziComponentResponse[] }
  | { kind: 'glyph'; entry: HanziEntry }
  | { kind: 'variants'; variants: HanziVariantResponse[] }
  | { kind: 'relations'; relations: HanziRelationResponse[] }
  | { kind: 'levels'; levels: HanziLevelResponse[] }
  | { kind: 'audio'; audio: HanziAudioResponse[] }
  | { kind: 'license'; sources: LicenseSource[] }
  | { kind: 'history'; visitedAt: string };

type ArticleContext = {
  origin: 'search-glyph' | 'search-pinyin' | 'search-definition'
    | 'radical' | 'component-link' | 'phrase-token' | 'history';
  query?: string;
};
```

[`article-builder.ts`](../src/app/features/hanzi-dictionary/utils/article-builder.ts) — чистая функция `buildArticle(subject, context): DictionaryCard[]`; шаблон рендерит `@for` + `@switch`. Порядок = базовая последовательность + контекстные сдвиги (пришли по пиньиню — выше карточки чтения/связей; пришли по чипу состава — выше «Иероглиф»).

### 6.2. Условия рендера (реальные поля)

| Карточка | Условие | Источник |
| --- | --- | --- |
| Шапка | субъект найден | `entry` / `lexeme`; чтения сортируются `primary` → `common` → `tone` |
| Значения | `senses.length > 0` | `senses[]`, сортировка по `senseOrder` |
| Примеры | есть хотя бы один `sense.examples[]` | `examples[]`, сортировка по `order` |
| Состав | `components.length > 0` или `lexeme.glyphs.length > 1` | `components[]` (`order`), `lexeme.glyphs[]` (`position`) |
| Иероглиф | `kind = glyph` и `graphicsAvailable = true` | entry + `/glyph/{glyph}` |
| Варианты | `variants.length > 0` | `variants[]` |
| Связи | `relations.length > 0` | `/relations?type=`, `system`/`version` в бейдже |
| Уровни | `levels.length > 0` | `levels[]` (`system`, `version`, `name`, `level`) |
| Аудио | `audio.length > 0` | `audio[]`; `checksum` — ключ immutable-кэша |
| Лицензии | есть любой `source`/`license` | `entry`, `readings[]`, `components[]`, `senses[]`, `examples[]`, `audio[]`, `levels[]` + каталог лицензий |
| История | есть локальная запись | localStorage |
| Омофоны (приближение) | ≥1 результат и контекст пиньиня | `/hanzi/search` |

**Не рендерятся в MVP:** коллокации (нет API), «похожие по чтению» как точный индекс (только приближение), пользовательские заметки (только история), `entry.links` (семантика не описана).

### 6.2.1. Вкладки статьи (Pleco-парадигма)

| Вкладка | Карточки / секции | Когда скрыта |
| --- | --- | --- |
| `DICT` | шапка, значения, уровни, аудио, лицензии, история | никогда, если статья найдена |
| `STROKE` | иероглиф, порядок черт | `graphicsAvailable = false` |
| `CHARS` | состав, варианты, связи | нет данных |
| `SENTS` | примеры | нет `sense.examples[]` |
| `WORDS` | коллокации | всегда — техдолг BD-01 |

Правила:

- активная вкладка хранится в URL (`tab`) и восстанавливается при back/forward;
- `DICT` — единственная обязательная вкладка;
- `WORDS` не рендерится и не занимает место;
- ошибка одной вкладки не скрывает шапку и другие вкладки;
- подробный реестр отложенного — [`tech-debt`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1).

### 6.3. Состав и переходы

- Для иероглифа — `GET /entry/{glyph}/components?depth=2` (default 2, сервер ограничивает `depth <= 3`), ответ `{items}`; роли `role` (`radical`/`phonetic`/`semantic`) и `position` показываются бейджами, порядок — по `order`.
- Для лексемы — `lexeme.glyphs[]` (`{glyph, position}`); сортировать по `position`, каждый чип ведёт на `/dictionary/entry/{glyph}`.
- Клик по чипу — навигация; inline-превью значения при удержании/фокусе (использовать данные уже загруженного `components[]`, без N+1).
- Радикал показывается только если `components[]` содержит `role = radical`; иначе карточка не рендерится (бэкенд-тикет на `radicalNumber`).
- `entry.links` не использовать: поле содержит только `{glyph}` без описанной семантики.

### 6.4. Порядок черт и аудио

- Порядок черт: `entry.graphicsAvailable` → загрузка через существующий [`HanziDataService`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:33) (флаг `useHanziApi`) → рендер/анимация существующими утилитами `entities/chinese/lib/animation`, `rendering`, `positioning`. Автоплей выключен, запуск по кнопке.
- Аудио: `audio[]` (`url`, `mime`, `readingKey`, `checksum`); воспроизведение по `readingKey` выбранного чтения; `checksum` использовать в URL/кэше, если бэкенд поддерживает immutable-вариант; fallback — `speechSynthesis` с `lang = zh-CN` по `pinyin`/глифу. Индикатор загрузки, обработка ошибок, без автоплея.
- Лицензии: агрегируются из `entry.source/license`, `readings[].source/license`, `components[].source/license`, `senses[].source/license`, `examples[].source/license`, `audio[].source/license`, `levels[].source/license`; каталог [`HanziLicenseResponse`](../src/app/shared/api/generated/models/hanziLicenseResponse.ts:8) даёт `attributionText`, `sourceUrl`, `redistributable`, `permissionStatus`, `checkedAt`. Отображаются в раскрываемой карточке «Источники и лицензии». Без атрибуции словарь не релизится.

---

## 7. Экраны и адаптивность

| Устройство | Компоновка |
| --- | --- |
| Mobile 320–420 | Одна колонка; sticky-поиск; шапка + значения выше фолда; состав/разбор/связи — ниже, через `@defer`; тапы ≥ 48×48 px |
| Tablet 768–1024 | Одна колонка при короткой статье; две — если вторичных карточек ≥ 2; справа история, варианты, связи |
| Desktop ≥ 1200 | Поток статьи 65–70 %, контекстная колонка 30–35 %; колонка появляется только при достатке контента; длина строки значений ≤ 70 символов |

- Пустые зоны не создаются: правая колонка не рендерится, если в неё нечего положить.
- Тяжёлые вторичные карточки (`relations`, `components`, `audio`, анимация) — `@defer (on viewport)` / по раскрытию.
- Переключатель чтений (pinyin/zhuyin/palladius) — компактный сегмент в шапке, без модалок.
- Тоны — через [`app-tone-colored-text`](../src/app/entities/chinese/ui/tone-colored-text/tone-colored-text.component.ts:1) с учётом `UserPreferences.cjkLearning`.

---

## 8. Слой данных: сервисы, кэш, ошибки

### 8.1. API-сервисы

`HanziEntryApiService`:

| Метод | Вызов | Нормализованный возврат |
| --- | --- | --- |
| `getEntry(glyph)` | `hanziEntryGet` (`{data}`) | `HanziEntry \| null` (404 → null) |
| `getEntriesBatch(glyphs, include?)` | `hanziEntryBatch` (`{data:{items,order,missing}}`) | `{ items, order, missing }`, чанки ≤ 100, `include[]` пробрасывается |
| `getComponents(glyph, depth = 2)` | `hanziEntryComponents` (`{items}`) | `HanziComponentResponse[]` |
| `getVariants(glyph)` | `hanziEntryVariants` (`{items}`) | `HanziVariantResponse[]` |
| `getRelations(glyph, type?)` | `hanziEntryRelations` (`{items}`) | `HanziRelationResponse[]` |
| `getAudio(glyph)` | `hanziEntryAudio` (`{items}`) | `HanziAudioResponse[]` |
| `getManifest(params)` | `hanziEntryManifest` (плоский) | `HanziEntryManifestResponse` |
| `getLicenses()` | `hanziEntryLicenseList` (`{data,total}`) | `HanziLicenseResponse[]` |
| `getGlyphLicenses()` | `hanziGlyphLicenseList` (`{data,total}`) | `HanziLicenseResponse[]` |

`HanziLexiconApiService`:

| Метод | Вызов | Нормализованный возврат |
| --- | --- | --- |
| `searchGlyphs(params)` | `hanziSearch` (плоский) | `{ items, page, pageSize, total, sort }` |
| `searchLexemes(text)` | `hanziLexemeSearch` (`{data,total}`) | `{ items, total }` (без `page/pageSize` — их нет в контракте) |
| `getLexeme(id)` | `hanziLexemeGet` (`{data}`) | `HanziLexeme \| null` |
| `tokenize(text)` | `hanziTokenize` (`{tokens}`) c `expand: ['lexeme']` | `HanziTokenResponse[]` |
| `getRadicals()` | `hanziRadicalsList` (`{data,total}`) | `HanziRadicalResponse[]` |
| `getReferenceSystems()` | `hanziReferenceSystems` (`{systems}`) | `HanziReferenceSystemResponse[]` |

Правила:

- адаптеры разворачивают `{ data }`, `{ data, total }`, `{ items }`, `{ systems }` и «плоские» объекты, приводят пустые массивы к `[]`, необязательные поля — к `undefined`;
- таймаут 10 с, как в [`HanziApiService`](../src/app/entities/chinese/api/hanzi-api.service.ts:53);
- `404` (`HANZI_ENTRY_NOT_FOUND`, `HANZI_LEXEME_NOT_FOUND`) → `null`; `400 HANZI_INVALID_GLYPH` → `null` + `warn`; `5xx`/сеть → проброс, store переводит в `error`;
- `400 HANZI_EMPTY_REQUEST` / `HANZI_BATCH_TOO_LARGE` — программная ошибка батча (не показывать пользователю, логировать);
- `400 HANZI_INVALID_SENSE` / `HANZI_INVALID_LEVEL` / `HANZI_INVALID_COMPONENT` / `HANZI_INVALID_READING` / `HANZI_INVALID_AUDIO` — только админские мутации (этап 5), в read-only MVP недостижимы;
- `503` токенизатора (`tokenize`) → состояние «разбор фразы временно недоступен», не ронять статью;
- `HANZI_DATASET_NOT_READY` → отдельное состояние «словарь ещё не собран» с версией датасета;
- ETag/`304` (`If-None-Match`) поддерживаются бэкендом на всех GET — не считать ошибкой и не сбрасывать кэш;
- в OpenAPI нет `security`-схемы, админские `403` описаны только текстом: в этапе 5 обязательна проверка реального enforcement на бэкенде, а не только `authorGuard` на фронте.

### 8.2. Кэш и производительность

- In-memory `Map` в store: `glyph → entry`, `lexemeId → lexeme`, TTL сессии; повторный заход не делает запрос.
- In-flight дедупликация по ключу (как в `HanziDataService`).
- PWA `dataGroups` для `/api/v1/hanzi/**` уже описаны в [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:111); проверить фактическое наличие в [`ngsw-config.json`](../ngsw-config.json:1) и не дублировать.
- Первичная статья грузится одним запросом; вторичные — лениво и параллельно (`forkJoin` только для независимых карточек, с `catchError` на каждой, чтобы одна ошибка не роняла статью).
- Батч `/entry/batch` — для разбора фразы и превью состава, не для одиночной статьи; `include[]` использовать, чтобы не тянуть лишние секции (допустимые значения уточнить).

### 8.3. Состояния store

```ts
type DictionaryState = {
  query: string;
  mode: 'auto' | 'glyph' | 'pinyin' | 'definition';
  results: { glyphs: HanziSearchItemResponse[]; lexemes: HanziLexeme[] };
  article: { status: 'idle' | 'loading' | 'ready' | 'not-found' | 'error'; cards: DictionaryCard[] };
  filters: { scheme?: string; system?: string; version?: string; level?: string; radical?: string; pageSize?: number; sort?: string };
  datasetVersion?: string;
  history: readonly { kind: 'glyph' | 'lexeme'; id: string; title: string; visitedAt: string }[];
};
```

История — localStorage (ключ `lingua-code.hanzi-dictionary.history`), лимит 50 записей; ошибки записи игнорируются.

---

## 9. Этапы работ

### Этап 0. Контракт и каркас

1. Добавить `useHanziDictionary: boolean` в [`Environment`](../src/environments/environment.types.ts:1); `true` в dev, `false` в prod до готовности датасета.
2. Создать `entities/chinese/model/hanzi-lexicon.types.ts` и адаптеры `hanzi-dto.adapter.ts`.
3. Создать `HanziEntryApiService` и `HanziLexiconApiService` + спеки на реальных DTO-фикстурах. Read-only клиенты уже сгенерированы; админские клиенты (`hanzi-entry-admin`, `hanzi-reading-admin`, `hanzi-audio-admin`, `hanziLexemeUpdate`, `hanziGlyphReplace`) не подключать до этапа 5.
4. Добавить маршруты-заглушки и пункт меню; страницы рендерят skeleton.

**Критерий:** `npm run build`, `npm test`, `npm run lint` зелёные; маршруты открываются; ни одного ручного HTTP-вызова в компонентах.

### Этап 1. Поиск

1. `dictionary-toolbar` + `dictionary-search-bar`: hanzi / пиньинь / определения, debounce, отмена, подсказки.
2. Экранная клавиатура `app-pinyin-keyboard` в раскрываемой панели.
3. Компактные строки `result-row`: headword, пиньинь, первая строка значения, частота, уровни; пагинация.
4. Master-detail на `≥ 768px`: список результатов + статья; на mobile — отдельный маршрут.
5. Фильтры `level` + `system`/`version` и радикалов, `pageSize`; синхронизация с URL.
6. Tap-hold меню результата: открыть, искать headword/произношение, копировать.
7. Состояния: пусто, ошибка, `DATASET_NOT_READY`, загрузка.

**Критерий:** ввод `人`, `ren`, `rén`, `ren2`, `человек` даёт осмысленную выдачу или честное «не найдено»; back/forward сохраняет фильтры; запросы отменяются при новом вводе.

### Этап 2. Статья иероглифа

1. Загрузка `entry`, шапка (глиф, чтения, `frequencyRank`, аудио).
2. `article-tabs`: `DICT`, `STROKE`, `CHARS`, `SENTS`; активная вкладка в URL; `WORDS` скрыта.
3. `DICT`: значения по `senseOrder`, уровни, аудио, лицензии, история.
4. `STROKE`: `strokeCount`, `unicodeCodepoint`, `gb18030Code`, `etymology`, `graphicsAvailable`; порядок черт через `HanziDataService` + animation/rendering, запуск по кнопке.
5. `CHARS`: состав (`components`, `depth=2`), варианты, связи; переходы по чипам; радикал — только при `role=radical`.
6. `SENTS`: примеры с `textZh`, `pinyin`, `translationRu`.
7. `popup-definition`: overlay по тапу на иероглиф через `POST /hanzi/entry/batch`.

**Критерий:** статья собирается только из имеющихся данных; нет пустых карточек; для глифа без `graphicsAvailable` нет кнопки порядка черт; лицензии доступны.

### Этап 3. Слова, фразы, связи

1. `HanziLexemePage`: шапка, значения (по `senseOrder`), `glyphs[]` (по `position`), уровни, аудио; ссылки на статьи иероглифов.
2. `HanziPhrasePage`: `tokenize` с `expand: ['lexeme']`; токены-чипы, переходы в статьи/лексемы; текст > 2000 графем отклоняется с сообщением; `503` токенизатора — отдельное состояние.
3. Карточка «Связи» через `/relations` (ответ `{items}`); неизвестные `relationType` группируются с fallback-лейблом, `system`/`version` показываются в бейдже (типы уточнить у бэкенда).
4. Приближение «похожие по чтению»: `/hanzi/search?query=<pinyin>` + фильтр по `primaryReading`; показывать только при ≥1 совпадении.
5. Radical input `/dictionary/radicals`: сетка 214 радикалов → иероглифы с выбранным радикалом → статья.

**Критерий:** фраза «你好世界» разбирается на токены; слово открывается по `id`; переходы между словом и иероглифами работают; коллокаций нет и это не выглядит багом.

### Этап 4. Адаптивность, история, полировка

1. Три layout-профиля; master-detail на tablet/desktop; `@defer` для тяжёлых вкладок.
2. История просмотров и блок «вы смотрели» (localStorage).
3. A11y: фокус, ARIA, клавиатурная навигация, контраст, тапы 48 px.
4. Производительность: проверить размер lazy-чанка, отсутствие N+1, повторные заходы без запросов.
5. Переключатель чтений и режим тонов из `UserPreferences`.
6. Popup definition: overlay, кэш и батч, закрытие по `Esc`.

**Критерий:** mobile/tablet/desktop без пустых зон; повторный заход в статью не делает HTTP; история не ломает приватный режим.

### Этап 5. Авторский режим и извлекаемость (опционально)

1. `/tools/dictionary` под `authorGuard`: те же страницы + кнопки редактирования. Админские эндпоинты **уже есть** и сгенерированы: `PUT /entry/{glyph}` (senses+levels), `/components`, `/readings` (+PATCH), `/audio`, `PUT /lexeme/{id}`, `PUT /glyph/{glyph}` — отдельный UX-план, сервисы в `entities/chinese/api`.
2. Ссылки из редактора карточек на `/dictionary?q=...` (без импорта фичи).
3. Проверить отсутствие обратных зависимостей: словарь можно вынести в отдельное приложение без правок потребителей.
4. Проверить enforcement `403` на бэкенде: в OpenAPI нет `security`-схемы, поэтому `authorGuard` на фронте — не доказательство защиты.

**Критерий:** `authorGuard` закрывает редактирование; learner-режим read-only; фича не импортируется другими фичами; админские вызовы реально получают `403` без роли.

---

## 10. Тестирование

| Уровень | Что проверяем |
| --- | --- |
| Unit — utils | детект письменности, нормализация `ma1`/`mā`/`ma`, `buildArticle` (нет данных → нет карточки), контекстные сдвиги |
| Unit — adapters | все формы: `{data}`, `{data,total}`, `{items}`, `{systems}`, «плоские» (`search`, `manifest`, `tokenize`); пустые/`null` поля, `404 → null`, `5xx → throw` |
| Unit — services | URL/параметры, батч ≤ 100, дедуп, таймаут, кэш и in-flight |
| Component | поиск с debounce и отменой, клавиатура, компактные строки, master-detail, вкладки статьи, popup definition, not-found, `DATASET_NOT_READY` |
| Store | URL sync, история, ошибки не затирают предыдущую статью |
| Ручной smoke | `/dictionary` → статья → чип состава → статья иероглифа → порядок черт → аудио; offline-повтор |

Команды: `npm test`, `npm run lint`, `npm run build`; для полного прогона — `npm run verify`.

---

## 11. Риски и митигация

| Риск | Митигация |
| --- | --- |
| Датасет не собран (`HANZI_DATASET_NOT_READY`) | Флаг `useHanziDictionary`, честное состояние с версией датасета, не скрывать ошибку |
| Разные формы ответов (`{data}`/`{items}`/`{systems}`/`{data,total}`) | Единый адаптер + контрактные тесты на каждую форму; не разворачивать `{items}` как `{data}` |
| Недокументированные `links`, пустой `query`, `include[]`, `sort` | Не строить на них MVP-логику; зафиксировать тикетами |
| `503` токенизатора | Отдельное состояние разбора фразы, без падения статьи |
| Отсутствие `security`-схемы в OpenAPI | Проверить `403` на бэкенде до включения админского этапа; не полагаться только на `authorGuard` |
| Нет коллокаций и точных омофонов | Не рендерить карточки; зафиксировать как бэкенд-тикеты; не имитировать неверными данными |
| `relations?type=` с неизвестными типами | Группировка по `relationType` + fallback-лейбл; список типов запросить у бэкенда |
| Радикал отсутствует в entry | Карточка только при `role=radical`; тикет на `radicalNumber` |
| Тяжёлые ответы entry | Один запрос на статью, вторичные карточки лениво, кэш в памяти + PWA |
| Пиньинь-омонимия | Явно показывать все чтения, не выбирать молча; фильтр по тону |
| Лицензии Arphic/MMAH | Обязательная карточка «Источники и лицензии»; релиз только с атрибуцией |
| Межфичевые импорты | Интеграция только ссылками; проверка `node scripts/audit-fsd.mjs` |
| Локальная история в приватном режиме | try/catch вокруг localStorage, деградация без ошибок |

---

## 12. Бэкенд-пробелы (тикеты)

1. `GET /hanzi/lexeme`: `page`/`pageSize` (сейчас только `text`, ответ `{data,total}`), фильтры по `glyph` (коллокации), по языку/полнотексту определений, по тонам.
2. Индекс омофонов/похожих чтений или параметр `reading=` у `/hanzi/search`.
3. `radicalNumber` (Канси) в `HanziEntry` либо гарантия `components[].role = radical`.
4. Документация допустимых `relationType` и человекочитаемых лейблов.
5. Локализованный `gloss` в результатах поиска (ru/en) и поиск слов по определению.
6. Единый резолвер «слово → статья» без двухшаговой цепочки `lexeme search → lexeme get` (опционально).
7. API истории/избранного пользователя (если откажемся от localStorage).
8. Покрытие `audio[]` по `readingKey` и явный fallback-контракт для отсутствующего аудио.
9. Семантика `HanziEntry.links` (сейчас только `{glyph}`).
10. Поведение пустого `query` в `/hanzi/search` и допустимые значения `sort`/`scheme`/`radical`/`include[]`.
11. `security`-схема в OpenAPI и коды ошибок токенизатора (`503`).

---

## 13. Документация и приёмка

Обновить:

- [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:54) — раздел lexicon (`/hanzi/entry`, `/lexeme`, `/tokenize`, `/search`, `/radicals`, `/reference-systems`, лицензии) с реальными DTO и правилами ошибок;
- [`docs/DESIGN/hanzi-dictionary-screens.md`](../docs/DESIGN/hanzi-dictionary-screens.md:1) — карта экранов, Pleco-каркас, вкладки статьи, адаптивность и состояния;
- [`docs/DESIGN/hanzi-dictionary-search.md`](../docs/DESIGN/hanzi-dictionary-search.md:1), [`entry`](../docs/DESIGN/hanzi-dictionary-entry.md:1), [`lexeme`](../docs/DESIGN/hanzi-dictionary-lexeme.md:1), [`phrase`](../docs/DESIGN/hanzi-dictionary-phrase.md:1), [`radicals`](../docs/DESIGN/hanzi-dictionary-radicals.md:1) — вайрфреймы экранов;
- [`docs/DESIGN/hanzi-dictionary-tech-debt.md`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:1) — реестр техдолга: что берём из Pleco, что откладываем;
- [`TASKS.md` §H16](../TASKS.md:1130) — BACKLOG Pleco-паритета: каркас, недостающие вкладки, система ввода и прочие функции;
- новый `docs/FEATURES/HANZI-DICTIONARY.md` — сценарии, карточки, условия рендера, ограничения;
- [`docs/INDEX.md`](../docs/INDEX.md:1) — ссылка на фичу;
- [`CJK-CONTENT.md`](../docs/CONTENT/CJK-CONTENT.md:1) — ссылка на словарь как источник данных для авторов;
- [`menu-tools`](../src/app/widgets/menu-tools/menu-tools.component.html:7) — пункт «Словарь».

**Чеклист приёмки MVP:**

- [ ] `/dictionary` доступен авторизованному пользователю, состояние поиска в URL.
- [ ] Desktop/tablet: master-detail; mobile: отдельные маршруты.
- [ ] Вкладки `DICT` / `STROKE` / `CHARS` / `SENTS` работают, `WORDS` скрыта.
- [ ] Popup definition открывается по тапу на иероглиф.
- [ ] Адаптеры покрывают все формы ответов (`{data}`, `{data,total}`, `{items}`, `{systems}`, «плоские»).
- [ ] Поиск работает для hanzi, пиньиня с тонами/цифрами/без тонов; для кириллицы — честная подсказка.
- [ ] Статья иероглифа собирается из `entry`; пустых карточек нет.
- [ ] Слово открывается по `id`, фраза разбирается токенизацией.
- [ ] Состав кликабелен, радикал показывается только при наличии данных.
- [ ] Порядок черт работает при `graphicsAvailable` и не автоплеится.
- [ ] Аудио играет из `audio[]`, fallback — `speechSynthesis`.
- [ ] Лицензии и источники отображаются.
- [ ] Мобильный/планшетный/десктопный layout без пустых зон.
- [ ] История просмотров работает и не ломает приватный режим.
- [ ] `npm run verify` зелёный; FSD-аудит без межфичевых импортов.
