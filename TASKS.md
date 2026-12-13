# `LinguaCode` — приложение для исследования и изучения языков

Чеклист MVP и бэклога. Оглавление: [docs/INDEX.md](./docs/INDEX.md) · бизнес: [BUSINESS.md](./docs/PRODUCT/BUSINESS.md) · домен: [DOMAIN.md](./docs/PRODUCT/DOMAIN.md) · архитектура: [ARCHITECTURE.md](./docs/PRODUCT/ARCHITECTURE.md).

## Статусы задач

| Маркер | Значение                          | Когда использовать                                |
| ------ | --------------------------------- | ------------------------------------------------- |
| `[ ]`  | Ожидает — не начато               | Новая задача, не в работе                         |
| `[→]`  | В работе — агент реализует        | Ветка создана, изменения в процессе               |
| `[x]`  | Готово — код написан, нужен ревью | Реализация завершена, не верифицировано           |
| `[✓]`  | Готово + верифицировано           | `npm run verify` прошёл, docs синхронизированы    |
| `[⊘]`  | Отменено / заменено               | Заменено другой задачей или отменено              |
| `[!]`  | Заблокировано                     | Ждёт решения, бэкенда, дизайна или внешнего ввода |

- `[→]` — только при активной реализации; `[x]` — сразу после кода, `[✓]` — только после `npm run verify`.
- **Definition of Done** (см. [`.continue/rules/01.meta.04.tasks-workflow.rule.md`](.continue/rules/01.meta.04.tasks-workflow.rule.md)): файл существует + build + tests + `npm run verify` + docs synced.

## Матрица: файл ↔ задача ↔ документ

> Автоматически поддерживаемая таблица связи кода, задач и документации. Обновляется при реализации подзадачи.

| Файл                                                            | Задача | Документ                                         | Статус |
| --------------------------------------------------------------- | ------ | ------------------------------------------------ | ------ |
| `entities/program/model/program.types.ts`                       | G17a   | `ARCHITECTURE.program.md`                        | ✓      |
| `features/content-explorer/components/content-explorer-page/`   | G?     | `CONTENT-EXPLORER.md`                            | ✓      |
| `features/scenario-builder/components/scenario-builder-dialog/` | G?     | `SCENARIO-BUILDER.md`                            | ✓      |
| `features/card-editor/components/card-editor-dialog/`           | G?     | `CARD-CATALOG.md`, `ARCHITECTURE.card-editor.md` | ✓      |
| `features/card-select/components/card-focus-shell/`             | Ca3    | `ARCHITECTURE.card-select.md`                    | ✓      |
| `entities/chinese/lib/`                                         | H15    | `CJK-CONTENT.md`                                 | ✓      |
| `shared/pagination/`                                            | —      | `CARD-CATALOG.md`                                | ✓      |
| `entities/auth/services/auth.store.ts`                          | G7     | `LANGUAGE-PAIR.md`                               | ✓      |

## 1. Инициализация проекта

- [x] Создать Angular-приложение (standalone, без NgModule)
- [x] Подключить Angular Material
- [x] Настроить структуру папок: `core`, `shared`, `features`
- [x] Подключить линтер и форматирование (ESLint, Prettier)
- [x] Добавить базовые скрипты в `package.json` (`start`, `build`, `test`)
- [x] Добавить `.gitignore`, `.editorconfig`, `.nvmrc`

## 2. Базовая архитектура

- [x] Домен описан — см. [docs/PRODUCT/DOMAIN.md](./docs/PRODUCT/DOMAIN.md)
- [x] Настроить маршрутизацию (`app/app/app.routes.ts`, lazy `loadComponent`)
- [x] Добавить layout (шапка, подвал, навигация, контент, menu-\*)
  - шапка — `/src/app/widgets/header`
    - menu-cards — `/src/app/widgets/menu-cards` (встроено в шапку)
    - menu-tools — `/src/app/widgets/menu-tools` (встроено в шапку)
    - menu-help — `/src/app/widgets/menu-help` (встроено в шапку)
    - menu-user — `/src/app/widgets/menu-user` (встроено в шапку)
  - подвал — `/src/app/widgets/footer`
  - контент — `/src/app/widgets/main-layout`
  - навигация — `/src/app/widgets/navigation`
- [x] Создать `core/models/` — типы из DOMAIN (`User`, `Card`, `Scenario`, `LearningResult`)
- [x] Вынести конфигурацию окружения (`environment.ts`)

## 3. Управление состоянием

- [x] Определить глобальное состояние (сервисы + signals в `core/state/`)
- [x] Избегать лишнего RxJS — только там, где нужны потоки (HTTP, WebSocket)
- [x] Типизировать модели данных (`type`, не `interface`) в `core/models/`

## 4. Первая фича

- [x] Создать папку `features/card-select/` (компонент, сервис, типы — в отдельных подпапках)
- [x] Карточка с выбором ответа (`CardKind: select`)
- [x] Маршрут `/cards/select`
- [x] Подключить фичу в роутинг через `menu-cards`

## 5. API и данные

### MVP

- [x] Mock-сервис и JSON fixtures в `public/data/`
- [x] Обработать состояния загрузки и ошибок (signals)

### После MVP

- [x] Настроить `HttpClient` и interceptors (auth, ошибки) в `core/api/`
- [x] Описать типы ответов API

## 6. Безопасность

- [x] Не хранить секреты в репозитории (`.env` в `.gitignore`, шаблон `.env.example`)
- [x] Санитизация пользовательского ввода (`shared/security/`, `UserStore`)
- [x] Проверить зависимости на уязвимости (`npm audit`; скрипт `npm run audit`)

## 7. Качество и релиз

- [x] Написать smoke-тесты для критичных сценариев
- [x] Проверить сборку production (`ng build`; скрипт `npm run build:prod`)
- [x] Обновить `README.md` (описание, запуск, стек, структура)
- [x] Заполнить / обновить `docs/PRODUCT/ARCHITECTURE.md`
- [x] Синхронизировать `README.md` с layout (`menu-cards`, `menu-tools`)
- [x] Настроить CI (сборка + тесты на push; `npm run verify`)

---

## Бэклог (после MVP)

### Конструктор сценариев

- [x] Фича `features/scenario-builder/`
- [x] Маршрут `/tools/scenario-builder`
- [x] Точка входа — `menu-tools` в header
- [x] CRUD сценариев (`Scenario`: title, description, cardIds)

### C. Карточки

#### Ca1. Типы карточек

- [x] `memory` — запоминание
- [x] `symbol` — символы
- [x] `sound` — звук
- [x] `timed` — временное ограничение
- [x] `keyboard` — ввод с клавиатуры
- [x] `draw` — рисование
- [x] Общий `CardHostComponent` для рендера по `kind`

#### Ca2. Карточки — развитие

- [ ] Все карточки должны базироваться на:
  - **вопрос**: изображение (иероглиф, символ, слово…), романизация, звук (прослушивание);
  - **ответ**: отдельная секция.
- [x] **Ca2a** — секции `.quiz-card__question` / `.quiz-card__answer`: фон, разделитель, подпись; все `CardKind`
- [x] **Ca2b** — сброс лишних отступов `mat-card-header` / `mat-card-content`, чтобы блоки не наезжали
- [ ] **Ca2c** — (опц.) настраиваемые подписи секций / скрытие label при minimal UI

#### Ca4. Карточка рисования (draw)

- [x] **Ca4a** — зона вопроса: только перевод/значение + аудио (без title, иероглифов, promptKnown)
- [x] **Ca4b** — режимы canvas: по памяти (default), трассировка, с подсказками, порядок черт, радикалы
- [x] **Ca4c** — вкладки слогов (pinyin) внизу; для одного иероглифа — одна вкладка; для нескольких — по слогу
- [x] **Ca4d** — `characterTargets`, `meaningKnown`, `draw-card.utils`; demo `draw-nihao-1`
- [ ] **Ca4e** — (опц.) редактор: явное редактирование `characterTargets` и аудио на иероглиф

#### H15. Hanzi Engine (`public/assets/hanzi/` + свой движок)

Контекст: offline JSON (Make Me a Hanzi / hanzi-writer-data) + TypeScript-движок в `src/app/entities/chinese/lib/` без npm Hanzi Writer и без CDN в runtime. Лицензия данных: `public/licenses/ARPHICPL.TXT`. Sync: `npm run sync:hanzi`.

**H15a — Sprint 1: foundation (API + data)** ✅ старт

- [x] `HanziDataService` — load/cache, `assetUrl`, states `idle|loading|ready|missing|error`
- [x] `HanziPositioner` — MMH 1024 → canvas px, round-trip
- [x] `HanziCharacterModel` — parse `strokes` / `medians` / `radStrokes`
- [x] `HanziQuizSession` — порядок черт, leniency по proficiency, hints signal
- [x] `hanzi-stroke-match.utils` — grading (distance, direction, Fréchet, length)
- [x] `scripts/sync-hanzi-assets.mjs` + `npm run sync:hanzi`
- [x] Unit tests: positioner, data service, quiz session
- [x] Экспорт API в `docs/PRODUCT/ARCHITECTURE.md` (раздел Hanzi Engine)

**H15b — Sprint 2: render (draw-canvas integration)** ✅

- [x] `draw-canvas`: SVG ghost из `strokes[]` (убрать `fillText` / Noto для draw)
- [x] SVG guides из `medians[]` через `HanziPositioner`
- [x] Prefetch символа в `draw-card` через `HanziDataService.loadCharacter`
- [x] Loading / missing states в UI
- [x] Удалить `draw-ghost-layout.utils.ts` после миграции

**H15c — Sprint 3: animation (tracing)** ✅

- [x] Reveal-анимация вдоль medians (SVG mask по контуру черты)
- [x] `delayBetweenStrokes`, loop для режима «Трассировка»
- [x] Brush tip по tangent path (ellipse на canvas)
- [x] Удалить `draw-stroke-path.utils.ts` (tracing part)

**H15d — Sprint 4: validation + card flow**

- [x] Memory mode: `HanziQuizSession` или batch validate all strokes
- [x] Заменить `draw-stroke-validation.utils.ts` на hanzi-engine grading
- [x] `draw-card-answer.utils` — leniency из `learningProficiencyLevel`
- [x] Card editor: guides runtime-only, deprecate `strokeGuides` в JSON карточки
- [x] Удалить `HAN_STROKE_GUIDES` (3 символа)

**H15e — Sprint 5: production polish**

- [x] Golden tests: 人 / 大 / 好 / 你 / 水 — quiz accept/reject fixtures
- [x] Prefetch всех символов вкладки (`你好` → 2 JSON)
- [x] CI: `npm run sync:hanzi` перед build (или commit assets)
- [x] Smoke: offline (airplane mode) — ghost + tracing работают (cache replay + local URLs)
- [x] Калибровка leniency по уровням (automated bands в `hanzi-golden-quiz.spec.ts`)

**H15 — API reference (целевой контракт)**

```typescript
// Data
hanziData.loadCharacter('人'): Promise<HanziCharacterModel | null>
hanziData.loadCharacters(['你','好']): Promise<Map<string, HanziCharacterModel>>
hanziData.getLoadState('人'): HanziLoadState
hanziData.assetUrl('人'): '/assets/hanzi/%E4%BA%BA.json'

// Layout
new HanziPositioner({ width, height, padding }).toCanvas(mmhPoint)
positioner.toCharacterSpace(canvasPoint)

// Quiz (per character session)
new HanziQuizSession(model, positioner, { proficiencyLevel: 'beginner' })
session.submitCanvasStroke(canvasPoints): HanziQuizStrokeResult
session.shouldShowHint(): boolean
session.summary(): { character, totalMistakes, strokeCount }
```

#### Ca3. Режим фокуса (полный экран)

Контекст: [BUSINESS.md](./docs/PRODUCT/BUSINESS.md#объект-изучения-и-карточка) — обучение без отвлечений; shell приложения скрывается.

- [x] **Ca3a** — `app-card-focus-shell`: overlay на весь viewport, блокировка scroll (`body.card-focus-shell-open`); при входе в fullscreen host **reparent в `document.body`** (portal), при выходе — возврат в исходный DOM
- [x] **Ca3b** — обёртка в `CardHostComponent` — все `CardKind` (практика, try dialog, preview)
- [x] **Ca3c** — кнопка «Полный экран» / «Выйти» + **Esc**; tooltip с подсказкой
- [x] **Ca3d** — в fullscreen контент масштабируется по viewport (`clamp` + `vmin`/`vw`); на маленьком экране не меньше базового размера шрифта карточки — при нехватке места прокрутка
- [x] **Ca3e** — `UserPreferences.cardFocusFullscreen`: запоминание при переключении; авто-вход на вкладке «Обучение»; настройка в профиле «Внешний вид»
- [x] **Ca3f** — unit-тест `card-focus-shell.component.spec.ts`

### Результаты обучения

- [x] Сохранение `LearningResult` (локально / API)
- [x] Отображение прогресса пользователя
- [x] Закладки на главной (tabs: приветствие / прогресс / …)
- [x] Подключить фичу в роутинг через `Главная`

### Редактор для карточек

- [x] Фича `features/card-editor/` — каталог + CRUD, маршрут `/tools/cards`
- [x] Объединение «Каталог карточек» и «Редактор карточек» в один экран «Карточки»
- [x] `CardRepository` (overlay `lingua-code.user-content.v1` + seed через `ContentSeedRepository`)
- [x] CRUD карточки `select` + preview через `CardHost`
- [x] Редактирование `appearance` (theme, fontSize)
- [x] Подключить repository в scenario-builder
- [x] Формы для остальных `CardKind`
- [x] card-select: прохождение пользовательских сценариев
- [x] удаление/изменение карточки не должно ломать сценарии и LearningResult

#### UI — dialog

- [x] `CardEditorDialogComponent` — MatDialog + `CardForm` + save/cancel
- [x] `CardEditorPage`: каталог без inline editor, create/edit через dialog
- [x] Confirm при закрытии с несохранёнными изменениями
- [x] Responsive: fullscreen dialog на узких экранах (`styles.scss`)
- [ ] Deep link `?id=` для edit (опционально)

### Каталог карточек (масштаб)

Документация: [CARD-CATALOG.md](./docs/COMMON/CARD-CATALOG.md)

- [x] `shared/pagination/` — `PageRequest`, `PageResponse`, утилиты, UI
- [x] Типы `CardIndexEntry`, `CardSearchCriteria`, `ScenarioCardSource` в `core/models/`
- [x] Документация DOMAIN / ARCHITECTURE / CARD-CATALOG
- [x] Mock `CardSearchService` с facets и `paginateArray`
- [x] Фича `features/card-catalog/` — фильтры, список, `UiPaginationComponent` (слито в card-editor)
- [x] scenario-builder: выбор карточек через поиск каталога (не полный in-memory список)
- [x] HTTP API: `GET /cards/search`, `GET /cards/:id`
- [x] `ScenarioCardSource` (fixed / criteria) в модели и UI
- [x] Каталог: фильтры сверху, результаты снизу (вертикальный layout)
- [x] Sidebar: пункт «Карточки» переименован в «Обучение» (`/cards/select`, icon `school`)
- [x] Sidebar: дублированы маршруты из header — «Карточки» (`/tools/cards`), «Конструктор сценариев» (шапка без изменений)

### Конструктор сценариев (масштаб)

Документация: [docs/FEATURES/SCENARIO-BUILDER.md](./docs/FEATURES/SCENARIO-BUILDER.md)

Уже сделано (MVP + интеграция с каталогом карточек):

- [x] CRUD сценариев в `features/scenario-builder/` (overlay + seed)
- [x] `ScenarioCardSource` (fixed / criteria) — см. также «Каталог карточек (масштаб)»
- [x] Выбор карточек через поиск каталога (`ScenarioCardPicker`, `ScenarioCardCriteriaEditor`)

#### Этап A — модель и API

- [x] Черновик `docs/FEATURES/SCENARIO-BUILDER.md`
- [x] Синхронизация DOMAIN / ARCHITECTURE / README со ссылкой на SCENARIO-BUILDER
- [x] Типы `ScenarioIndexEntry`, `ScenarioSearchCriteria` в `core/models/`
- [x] `ScenariosApiService`: `GET /scenarios/search`, `GET /scenarios/:id`, CRUD
- [x] Mock interceptor сценариев в dev (`useScenariosApiMock`)
- [x] `ScenarioSearchService` → HTTP (миграция из `localStorage`)

#### Этап B — UI конструктора

- [x] Пагинация списка сценариев (`UiPaginationComponent`)
- [x] Поиск / фильтр по названию и scope (mine / published / all)
- [x] Index → detail: полный `Scenario` только при edit/create
- [x] Валидация `fixed` через API (`getCardById`), не только index cache

#### Этап C — прохождение (card-select)

- [x] Загрузка карточек через `POST /cards/batch` без `CardRepository.ensureLoaded()`
- [x] Выбор сценария: `ScenarioPickerComponent` (search + paginator)
- [x] Подпись источника в UI («N карточек» / «до N по критериям» / snapshot)

#### Этап D — семантика ScenarioCardSource

- [x] Режим `snapshot` + кнопка «Зафиксировать snapshot»
- [x] Сортировка criteria (`sort`, `seed` для random)
- [x] Preview resolved ids в редакторе критериев
- [x] `scenarioUsesCardEntry` для criteria (удаление карточки)
- [x] Серверная валидация `cardSource` в mock handler

#### Этап E — multi-user

- [x] Фильтр «мои / опубликованные / все» по `scope` и `authorId`
- [x] Публикация сценария (`published`), read-only для чужих
- [x] Серверная валидация `cardSource` + 403 на изменение чужого сценария

### Редактор карточек — dialog UI

- [x] `CardEditorDialogComponent` — MatDialog shell + CardForm + save/cancel
- [x] CardEditorPage: убрать inline editor, открывать dialog на create/edit
- [x] Confirm при закрытии с несохранёнными изменениями
- [x] Responsive: fullscreen dialog на узких экранах
- [x] (опционально) Deep link `?id=` для edit
- [x] Обновить CARD-CATALOG.md / ARCHITECTURE (layout «каталог + modal CRUD»)

### Новый сценарий — dialog UI

План: по образцу [card-editor-dialog](src/app/features/card-editor/components/card-editor-dialog/) — каталог на странице, create/edit/view в `MatDialog`.

- [x] `ScenarioEditorFormComponent` — title, description, published, `cardSource` (fixed / criteria / snapshot)
- [x] `ScenarioBuilderDialogComponent` — MatDialog shell + form + save/cancel
- [x] `ScenarioBuilderDialogService` — `openCreate()` / `openEdit(scenarioId)`
- [x] `ScenarioBuilderPage`: убрать inline editor, открывать dialog на create/edit
- [x] Read-only просмотр чужого сценария в dialog (без save)
- [x] Confirm при закрытии с несохранёнными изменениями (reuse discard dialog)
- [x] `CardCatalogSearchStore` — provider на dialog, не на page
- [x] Responsive: `.scenario-builder-dialog` fullscreen на узких экранах (`styles.scss`)
- [ ] (опционально) Deep link `?scenarioId=` для edit/view
- [x] Обновить SCENARIO-BUILDER.md / ARCHITECTURE (layout «список + modal CRUD»)

### Пара языков (known → learning)

План: [docs/FEATURES/LANGUAGE-PAIR.md](./docs/FEATURES/LANGUAGE-PAIR.md). Обучение — два языка контента; отдельно от UiLocale (`@angular/localize`). CJK-слой: [docs/CONTENT/CJK-CONTENT.md](./docs/CONTENT/CJK-CONTENT.md) (G9). IPA: [docs/CONTENT/PHONETIC-CONTENT.md](./docs/CONTENT/PHONETIC-CONTENT.md) (G10).

**G0 — домен**

- [x] `LanguagePair`, `CardDirection` в `core/models/language-pair.types.ts`
- [x] Семантика `CardIndexEntry.language` = learning (target)
- [x] DOMAIN.md + LANGUAGE-PAIR.md

**G1 — профиль и сессия**

- [x] `UserPreferences.languagePair` + default `{ known: 'ru', learning: 'en' }`
- [x] `UserStore`: `languagePair`, `languagePairLabel`, persist `localStorage`
- [x] UI `/user` — селекты известный / новый язык
- [x] Подпись пары на `/cards/select`
- [x] **G1b** — `UserPreferences.learningProficiencyLevel` + UI на вкладке «Пользователь» (New to language … Professional); `UserStore.learningProficiencyLevel` для строгости проверки (любой изучаемый язык)

**G2+ — бэклог**

**G2 — structured content в `Card`**

- [x] `MemoryPair`: `known` / `learning` вместо `front` / `back`
- [x] `SelectCard`: `promptKnown`, `optionsLearning`, `direction: CardDirection`
- [x] Аналогично для `keyboard`, `timed`, `symbol`, `sound` (prompt/answer по языкам)
- [x] `CardDraft` + `card-form` — поля с подписями «известный» / «новый»
- [x] `card-validation.utils` — валидация bilingual-полей
- [x] Миграция demo: `public/data/select-cards.json`, `card-index-meta.json`
- [x] Обновить `CardHostComponent` / renderers (минимально — читать новые поля)

**G3 — каталог и редактор**

- [x] `CardIndexEntry`: `knownLanguage` + `learningLanguage` (или `languagePair`)
- [x] `CardSearchCriteria`: фильтр по паре; фасеты
- [x] `card-editor`: выбор `languagePair` при create/edit → index meta
- [x] `CardCatalogFiltersComponent` — фильтр known / learning
- [x] Scenario criteria editor — prefill learning из профиля пользователя
- [x] API mock + `cards-api.params.utils` — query params пары

**G4 — сценарии**

- [x] `Scenario.languagePair?: LanguagePair`
- [x] `ScenarioEditorFormComponent` — выбор пары (default из `UserStore`)
- [x] Валидация fixed/snapshot: карточки соответствуют паре сценария
- [x] `ScenarioPickerComponent` — фильтр / badge пары
- [x] Mock handler + API validation

**G5 — обучение и результаты**

- [x] `CardHostComponent` — render по `CardDirection` и `UserStore.languagePair`
- [x] Toggle direction в сессии (опционально)
- [x] `LearningResult.languagePair` + `direction?`
- [x] `LearningResultsStore` — статистика с учётом пары
- [x] Фильтр сценариев на `/cards/select` по паре пользователя

**G5.1 — исправление toggle «Известный ↔ Новый»** (контекст: [BUSINESS.md](./docs/PRODUCT/BUSINESS.md))

- [x] **G5.1a** — `effectiveCardDirection`: в сессии побеждает `sessionDirection`; `card.direction` — только default при загрузке сценария
- [x] **G5.1b** — `resolveOptionCard` / keyboard: полный swap prompt ↔ options для `learning-to-known`
- [x] **G5.1c** — опциональные `optionsKnown`, `acceptedAnswersLearning`; fallback через `glossKnown` / `extractQuotedLemma`
- [x] **G5.1d** — `CardSelectStore.setSessionDirection` + сброс ответа; demo JSON обновлён
- [x] **G5.1e** — unit-тесты `card-direction.utils.spec.ts`
- [x] **G5.1g** — toggle direction скрыт на `draw` и `tone` (не влияет на задание)
- [x] **G5.1f** — (опц.) редактор карточек: поля `optionsKnown` / `acceptedAnswersLearning` в формах

**G7 — несколько пар, одна активная**

План: [docs/FEATURES/LANGUAGE-PAIR.md](./docs/FEATURES/LANGUAGE-PAIR.md#g7--несколько-пар-одна-активная). Пользователь ведёт несколько курсов (ru→en, ru→zh…), в сессии участвует только **активная** пара.

**G7a — модель и store**

- [x] `UserLanguagePairEntry` (`id`, `pair`, `createdAt`) в `core/models/`
- [x] `UserPreferences`: `languagePairs[]` + `activeLanguagePairId` (замена singleton `languagePair`)
- [x] Миграция `user.persistence.ts`: legacy `languagePair` → одна запись в списке
- [x] `UserStore`: `addLanguagePair`, `removeLanguagePair`, `setActiveLanguagePair`
- [x] `UserStore.languagePair()` — computed **активной** пары (alias для G2–G5 без массового рефакторинга)
- [x] Дедупликация пар; запрет `known === learning`; минимум одна пара в профиле

**G7b — UI профиля**

- [x] `/user` — список пар, «сделать активной», удаление (кроме последней)
- [x] Форма «Добавить пару»; новая пара по умолчанию становится активной
- [x] При удалении активной — переключение на первую оставшуюся
- [x] Вкладка «Пользователь»: уровень подготовки (`learningProficiencyLevel`)

**G7c — быстрое переключение**

- [x] Quick switcher активной пары: `/cards/select` и/или header (`menu-user`)
- [x] Подпись активной пары сохраняется в обучении

**G7d — сессия и прогресс**

- [x] Смена активной пары сбрасывает `CardSelectStore` (confirm при незавершённой сессии — опционально)
- [x] `LearningResultsStore` — статистика по активной паре (как сейчас; данные всех пар уже в `LearningResult`)
- [ ] (опционально) Прогресс на главной — вкладки / фильтр по всем парам пользователя

**G8 — scope UI по активной паре**

План: [docs/FEATURES/LANGUAGE-PAIR.md](./docs/FEATURES/LANGUAGE-PAIR.md#g8--scope-ui-по-активной-паре-черновик). После выбора активной пары каталоги, списки и pickers показывают **только** контент этой пары (курс).

**G8a — каталог карточек**

- [x] `/tools/cards`: `CardCatalogSearchStore.applyLanguagePair()` на init из `UserStore.languagePair()`
- [x] Reload каталога при смене `activeLanguagePairId`
- [x] `clearFilters()` не сбрасывает locked pair (known/learning остаются активными)
- [x] UI: chip «Курс: …» + hint в шапке фильтров (активная `LanguagePair`; термин «Курс» = scope пары в UI профиля/каталога)

**G8b — pickers в конструкторе**

- [x] `ScenarioCardPicker` — prefill + scope active pair на init
- [x] `ScenarioCardCriteriaEditor` — всегда держать known/learning активной пары
- [x] Reload picker при смене активной пары

**G8c — список сценариев**

- [x] `ScenarioBuilderStore.loadList()` — фильтр по активной паре
- [x] `ScenarioSearchCriteria`: `knownLanguage` + `learningLanguage` (или `languagePair`)
- [x] Mock handler + API: server-side filter (корректная пагинация)
- [x] Заменить/дополнить client-only filter по `languagePairSummary` в `ScenarioPicker`

**G8d — согласованность и edge cases**

- [x] Смена пары на `/tools/*` — reload открытых списков (как G7d для card-select)
- [x] Legacy `Scenario` без `languagePair` — правило: скрыть в strict mode или badge «без пары»
- [x] (опц.) Try dialog — проверка index entry vs active pair
- [ ] (опц.) `UserPreferences.showAllLanguagePairs` — режим автора (снять lock)

**G9 — CJK-контент в карточках (иероглифы, романизация, тоны)**

План: [docs/CONTENT/CJK-CONTENT.md](./docs/CONTENT/CJK-CONTENT.md). Слой структурированного контента для zh (и перспектива ja/ko): Han, пиньинь, жуинь, **система Палладия** (ru→zh), произношение, тоны. Отдельно от UiLocale (G6).

**G9a — домен и типы**

- [x] `CjkLexeme`, `RomanizationSystem`, `CjkDisplayMode` в `core/models/` (`phonetic-content.types.ts`)
- [ ] `TextSegment` (опц., для сегментированного текста)
- [x] Adapter: legacy `string` → минимальная лексема (`LexemeDisplay` fallback, `lexemeFromPrimary`)
- [x] CJK-CONTENT.md синхронизирован с кодом (MVP)

**G9b — отображение**

- [x] CJK-шрифты (Noto Sans SC/TC, Bopomofo) — Google Fonts в `index.html`
- [x] `app-cjk-ruby` — иероглиф + reading (pinyin / zhuyin / palladius)
- [x] `lang` на блоках контента (`zh-Hans` в `cjk-ruby`)

**G9c — настройки ru→zh**

- [x] `CjkLearningPreferences`: `displayRomanizations[]`, `answerRomanization[]`, `showTones`, `toneColorScheme`
- [x] UI `/user` (вкладка «Настройка курса»): чекбоксы романизации для **задания** (`displayRomanizations`)
- [x] UI: переключатель «Цветовая маркировка тонов» + выбор схемы (`classic` / `pastel` / `vivid` / `warm`)
- [x] Схема `classic` — палитра Nathan Dummit (2008): красный · оранжевый · зелёный · синий · чёрный
- [x] Рендер: `app-tone-colored-text` — иероглифы и пиньинь на карточках, draw-вкладки, tone-card
- [x] Палладица скрыта для пар без `known === 'ru'`
- [x] UI: отдельные чекбоксы романизации для **ответов** (`answerRomanization`) — см. **G9g**

**G9g — раздельные настройки «задание» / «ответы» (профиль → карточки)**

Контекст: в модели уже есть `displayRomanizations` (задание) и `answerRomanization` (ответы), но UI профиля и `LexemeDisplay` используют только первое; `answerRomanization` / `answerModes` сохраняются, но **не читаются** в рендере.

| Роль        | Где на карточке                    | Поля профиля (CJK)       | Поля профиля (IPA)                      |
| ----------- | ---------------------------------- | ------------------------ | --------------------------------------- |
| **Задание** | subtitle / prompt (`promptLexeme`) | `displayRomanizations[]` | `showIpa`, `ipaVariantLabel`            |
| **Ответы**  | варианты, плитки memory, feedback  | `answerRomanization[]`   | `answerModes[]` (`orthography` / `ipa`) |

Направление сессии (`known-to-learning` ↔ `learning-to-known`) меняет **какой текст** показывается, но не роль: заголовок = задание, кнопки/плитки = ответы.

**G9g-a — `LexemeDisplay`** ✅

- [x] Input `surface: 'prompt' | 'answer'` (default `'prompt'`)
- [x] `surface === 'prompt'` → `displayRomanizations` + `showIpa`
- [x] `surface === 'answer'` → `answerRomanization`; IPA по `answerModes`
- [x] Сохранить overrides `romanizations` / `showIpa` для preview редактора

**G9g-b — UI профиля (`/user`, вкладка «Настройка курса»)** ✅

- [x] Секция **«Задание»**: чекбоксы романизации + IPA (текущие поля, переименовать подписи)
- [x] Секция **«Ответы»**: отдельные чекбоксы `answerRomanization`; для en/zh — `answerModes` (орфография / IPA)
- [x] `saveProfile()` / drafts: сохранять обе стороны (`answerRomanization`, `answerModes`)
- [x] Подсказки: пример ru→zh (задание: 汉字+拼音; ответы: палладица)
- [x] Матрица чекбоксов «задание / ответы» — см. **G9g-e**

**G9g-c — карточки (передать `surface`)** ✅

- [x] `select`, `timed`, `reading`, `symbol`, `sound`: prompt в header → `'prompt'`; варианты и feedback → `'answer'`
- [x] `memory`: плитки → `'answer'` (обе стороны)
- [x] `keyboard`: prompt → `'prompt'` (поле ввода — проверка через `answerMode` карточки, не профиль)
- [x] `tone`, `draw`: prompt → `'prompt'`

**G9g-e — матрица «задание / ответы» (профиль)**

- [x] Компонент `app-course-display-settings-matrix`: строки = система (пиньинь, жуинь, палладица, IPA, орфография), столбцы = **Задание** / **Ответы**
- [x] Объединить секции CJK и IPA в одну grid-таблицу на вкладке «Настройка курса»
- [x] Единые `mat-checkbox` (вместо slide для IPA в задании); поле `ipaVariantLabel` под таблицей
- [x] Независимое включение систем в колонке; минимум одной — при сохранении профиля
- [x] Утилиты `toggleRomanizations` / `toggleAnswerModes` + unit/component-тесты

**G9g-d — edge cases и приёмка**

- [ ] Редактор / try dialog: preview «как задание» и «как ответ» (опц.)
- [ ] Миграция не нужна: дефолты уже разные (`displayRomanizations: ['pinyin']`, `answerRomanization: ['pinyin','palladius']`)
- [ ] Тесты: `lexeme-display`, `user-page`, persistence, smoke ru→zh demo-карточек
- [x] Синхронизировать CJK-CONTENT.md / PHONETIC-CONTENT.md (2026-06): pinyin keyboard, reading, TTS, overlay

**G9d — payload карточек**

- [x] Optional `promptLexeme` / `optionsLexemes` / `learningLexeme` в карточках
- [x] Редактор: поля han, pinyin, zhuyin, palladius, ipa, audioUrl (`app-lexeme-fields`)
- [x] Preview через `LexemeDisplay` + `UserStore` preferences

**G9e — палладица и конвертация**

- [x] Таблица syllable-level: pinyin ↔ palladius (`cjk-romanization.utils.ts`)
- [x] Автозаполнение palladius в редакторе + ручная правка (топонимы: Пекин)
- [x] Demo-карточки ru→zh с палладицей (`select-zh-1`)

**G9f — ответы, звук, тоны**

- [x] CJK normalizer для `keyboard` (`cjk-answer-normalize.utils.ts`)
- [x] `acceptedReadings` в нескольких системах
- [x] `SoundCard`: `audioUrl`; подпись по `displayRomanization`
- [x] Упражнения на тон (опц. kind `tone` / полифония `reading`)
- [x] (опц.) `draw`: canvas, stroke order, радикалы
- [x] (опц.) Виртуальная клавиатура пиньинь с тонами (`app-pinyin-keyboard`, `answerMode: pinyin`)
  - динамический ряд тонов **над** буквами; placeholder `—` + `min-height` — без скачков layout
  - гласная → открыть ряд; согласная → закрыть; повтор той же гласной — игнор; тон только на **последней** гласной слога
  - переполнение слога (6 символов) → автофиксация с лёгким тоном (`MAX_PENDING_SYLLABLE_LENGTH`)
  - утилиты: `pinyin-keyboard.utils.ts`, `tone-mark.utils.ts` (`applyToneToLastVowelInSyllable`)
- [x] `reading`: fuzzy-проверка ответа — `matchesReadingCardSelection`, `readingCandidateTexts` (pinyin / palladius / primary)
- [x] demo `reading-xing-1`: контекст слова **银行** (`yínháng`), не изолированный иероглиф 行
- [x] `SoundCard` / draw: TTS fallback через `playLearningAudio` (`card-learning-audio.utils.ts`) — `audioUrl` или Web Speech API
- [x] `memory`: перемешивание колонок при смене карточки (`memoryBoardNonce` в `CardSelectStore`)

**G10 — фонетический контент: IPA (International Phonetic Alphabet)**

План: [docs/CONTENT/PHONETIC-CONTENT.md](./docs/CONTENT/PHONETIC-CONTENT.md). Универсальная фонетическая транскрипция для любого `ContentLanguage`; дополняет орфографию G9 (пиньинь, Палладия). Отдельно от UiLocale (G6). MVP: показ + select, не keyboard.

**G10a — домен и типы**

- [x] `PhoneticLexeme`, `IpaVariant`, `PhoneticNotation` в `core/models/`
- [x] Поле `ipa` в расширении G9-лексемы (обратная совместимость)
- [x] PHONETIC-CONTENT.md синхронизирован с кодом (MVP)

**G10b — отображение**

- [x] IPA-шрифт Charis SIL (Google Fonts в `index.html`)
- [x] `app-phonetic-ipa` — рендер транскрипции, ударение `ˈ`/`ˌ`
- [x] `PhoneticDisplayMode` в типах; рендер через `LexemeDisplay`

**G10c — настройки пользователя** ✅

- [x] `PhoneticPreferences`: `showIpa`, `ipaVariantLabel`, `answerModes`
- [x] UI `/user` (вкладка «Настройка курса»): IPA для **задания** (`showIpa`, label)
- [x] UI + рендер: `answerModes` на стороне **ответов** — см. **G9g**

**G10d — payload и редактор**

- [x] Поле IPA (+ `IpaVariant[]` через редактор) в `card-form`
- [x] Preview с IPA под словом (`LexemeDisplay`)
- [x] Валидация IPA Unicode ranges (`ipa-normalize.utils.ts`)

**G10e — карточки и упражнения**

- [x] `sound`: подпись IPA + `audioUrl`
- [x] `select` / `memory`: варианты с IPA (ru→en demo)
- [x] `normalizeIpa()` / `answersMatchIpa()` для keyboard-ответов

**G10f — контент и каталог**

- [x] Demo-карточки ru→en с IPA (`select-en-ipa-1`, `select-en-ipa-2`)
- [x] Тег `ipa` в каталоге; поиск по транскрипции (опц.)

**G10g — опционально**

- [x] Автозаполнение IPA для en (CMUdict / Wiktionary)
- [x] zh: IPA с контурами тонов Chao; цепочка pinyin → IPA
- [x] `keyboard`: свободный ввод IPA

**G11 — уроки и курсы (Lesson, Course)**

План: [docs/PRODUCT/DOMAIN.md](./docs/PRODUCT/DOMAIN.md#иерархия-контента). Над `Scenario` — тематические **уроки** и учебные **курсы**. `LanguagePair` остаётся scope контента (G7/G8); `Course` — программа из уроков в рамках пары.

**G11a — домен и типы** ✅

Definition of Done:

- [✓] `Lesson`, `Course` в `core/models/` (`lesson.types.ts`, `course.types.ts`)
- [✓] `Course.languagePair: LanguagePair` — фильтр и валидация при создании
- [✓] `Lesson.scenarioIds` — порядок сценариев
- [✓] `LearningResult.lessonId?`, `courseId?` — для прогресса
- [✓] `DOMAIN.md` синхронизирован с кодом
- [✓] `npm run verify` pass

- [x] `Lesson`, `Course` в `core/models/` (`lesson.types.ts`, `course.types.ts` или общий файл)
- [x] `Course.languagePair: LanguagePair` — фильтр и валидация при создании
- [x] `Lesson.scenarioIds` — порядок сценариев; сценарий может входить в несколько уроков (опц.)
- [x] `LearningResult.lessonId?`, `courseId?` — для прогресса по уроку/курсу
- [x] DOMAIN.md синхронизирован с кодом

**G11b — хранение и API**

- [x] Repository / fixtures: `public/data/courses.json`, `lessons.json` (или вложенная структура)
- [x] CRUD курса и урока (localStorage MVP, как сценарии)
- [x] Индекс / поиск курсов по `languagePair` (аналог `ScenarioIndexEntry`)
- [x] Каскад: удаление курса не ломает сценарии и `LearningResult` (как G5 для карточек)

**G11c — конструктор и каталог**

- [x] Фича `features/course-builder/` или расширение scenario-builder
- [x] Маршрут `/tools/courses` (или вкладка в tools)
- [x] CRUD курса: title, description, `languagePair`, список уроков
- [x] CRUD урока: title, упорядоченный список `scenarioIds` (picker с G8 scope)
- [x] Preview: прохождение урока = цепочка сценариев

**G11d — обучение и прогресс**

- [x] `/cards/select` (или новый маршрут): выбор курса → урока → сценария
- [x] Прогресс по уроку (% сценариев / карточек)
- [x] Прогресс по курсу (агрегация уроков)
- [x] Фильтр списков по активной `LanguagePair` (G8)

**G11e — терминология UI**

- [x] Профиль: вкладки «Курс» / «Настройка курса» (scope `LanguagePair` + настройки пары)
- [x] Каталог карточек: chip/подпись «Курс: …» для locked pair
- [x] Сущность `Course` (G11) — отдельно от scope пары в UI
- [x] Обновить LANGUAGE-PAIR.md / подсказки в каталоге

**G11f — опционально**

- [x] Публикация курсов (`published`); каталог готовых программ
- [x] Prerequisites между уроками
- [x] Сертификат / badge по завершению курса

**G13 — Learning Home (dashboard обучения)**

Контекст: `/home` — точка входа «куда учиться дальше»; `/cards/select` — сессия (курс / уроки / сценарии / карточки). См. [DOMAIN.md](./docs/PRODUCT/DOMAIN.md#learning-home-g13) · [LANGUAGE-PAIR.md](./docs/FEATURES/LANGUAGE-PAIR.md#learning-home-g13).

- [x] **G13a** — `LearningSessionPreferences` в `UserLanguagePairSettings` + persistence
- [x] **G13b** — `learning-resume.utils` + `LearningDashboardService` (следующий шаг, roadmap)
- [x] **G13c** — `home-learning-tab` + continue / progress / roadmap components
- [x] **G13d** — deep links `courseId` / `lessonId` / `scenarioId` / `tab` на `/cards/select`; сохранение сессии при ответе
- [x] **G13e** — навигация (`/home` = Обучение), smoke-тест, docs

**G14 — UX страницы «Практика» (`/cards/select`)**

Контекст: после G13 dashboard на `/home` закрывает «куда идти»; `/cards/select` — **студия сессии** (программа → урок → сценарий → карточки). Сейчас: 4 вкладки без sticky-контекста, длинная строка прогресса, карточка теряется среди toolbar. Терминология: **Программа** = `Course`; **Курс** в профиле = `LanguagePair`. Файлы: `pages/card-select/card-select-page/`, `shared/course-picker`, `lesson-picker`, `scenario-picker`.

**G14a — sticky session bar (P0)**

- [x] Компонент `app-practice-session-bar` (или блок в `card-select-page`): программа · урок · сценарий
- [x] Placeholder для невыбранных шагов («Программа не выбрана»); клик по сегменту → соответствующая вкладка
- [x] Статусы: ✓ завершён, 🔒 заблокирован (tooltip с `blockReason` для урока)
- [x] Sticky под шапкой layout; виден на всех вкладках
- [x] SCSS: grid / chips; не дублировать длинную строку из вкладки «Обучение»

**G14b — вкладка «Обучение»: фокус на карточке (P0)**

> **Статус:** частично готово · **Docs:** `ARCHITECTURE.card-select.md`

Definition of Done:

- [✓] Компонент `app-practice-session-bar` существует
- [✓] Chips (программа, урок, сценарий) + «Карточка N/M»
- [✓] `mat-progress-bar` по текущему сценарию (`CardSelectStore`)
- [✓] Layout: toolbar → context → card (hero) → progress; `max-width` ~42rem
- [✓] Карточка: elevation, min-height, padding
- [ ] Completion: CTA «К урокам» через `learning-resume` (есть «Следующий сценарий урока»)
- [ ] Smoke-тест на вкладку «Обучение»
- [ ] `npm run verify` pass

- [x] Chips (программа, урок, сценарий) + «Карточка N/M»
- [x] `mat-progress-bar` по текущему сценарию (`CardSelectStore`)
- [x] Layout: toolbar → context → card (hero) → progress; `max-width` ~42rem
- [x] Карточка: elevation, min-height, padding
- [ ] Completion: CTA «К урокам» через `learning-resume` (есть «Следующий сценарий урока»)

**G14c — навигация по шагам (P0)**

- [x] Кнопка **«Далее»** на вкладках Программа / Уроки
- [x] **«Начать практику»** на вкладке Сценарии
- [x] Без автоперехода вкладок при `pick()` / `onScenarioChange`
- [x] Disabled кнопки, пока шаг не выбран; hint под кнопкой

**G14d — compact course picker на практике (P1)**

- [x] Input `compact` у `CoursePickerComponent`
- [x] Выбранная программа — карточка + «Сменить»
- [x] Поиск + scope — в развёрнутом списке («Свернуть список»)
- [x] Каталог `/courses` — отдельная ссылка, не дублируется

**G14e — stepper / состояние вкладок (P1)**

- [x] `app-practice-stepper`: ✓ · • · ○ над `mat-tab-group`
- [x] Кастомный horizontal stepper (без смены URL-контракта `tab=`)
- [x] Синхронизация с `activeTabIndex` и deep links

**G14f — связь с Learning Home (P1)**

- [x] Ссылка «← Обучение» в шапке → `/home`
- [x] Подзаголовок и h1 «Практика»
- [x] Deep link `tab=learning` — сразу вкладка «Обучение», card zone в фокусе

**G14g — вкладки «Уроки» и «Сценарии» (P1)**

- [x] `hideTitle` у `lesson-picker` на практике
- [x] Meta «N/M сценариев» на строке урока
- [x] Сценарии без урока (при выбранной программе): hint + «Перейти к урокам»
- [x] Списки: на mobile `max-height: none` (course / lesson / scenario pickers)

**G14h — layout desktop: sidebar + main (P2, опционально)**

- [ ] Grid `sidebar | main`: настройка (~280px) слева, «Обучение» справа на wide breakpoint
- [ ] Mobile: bottom sheet / collapsible «Настройки сессии» + fullscreen card zone
- [ ] Сохранить вкладки как fallback или заменить sidebar-селектами (program / lesson / scenario)

**G14i — общий паттерн списков (P2)**

- [ ] `app-selectable-list-item`: title, badge, meta, states (default / selected / locked / completed)
- [ ] Подключить в course / lesson / scenario pickers (без изменения API stores)

**G14j — mobile (P2)**

- [ ] Scrollable / icon-only вкладки при узкой ширине
- [ ] Direction toggle: короткий label или icon `ru → en`
- [ ] FAB «Настройки» на вкладке «Обучение» (открывает sheet с pickers)

**G14k — пустые состояния, docs, тесты**

- [x] Empty states: иконка + текст + CTA (программа / уроки / сценарии / обучение)
- [x] Обновить DOMAIN.md — роль «Практика» vs «Обучение» (G14)
- [x] Smoke: «Начать практику» после выбора сценария; заголовок «Практика»
- [x] Roadmap уроков не дублируется (только на `/home`)

**G15 — User content overlay + content seed**

Контекст: единая модель пользовательских правок поверх системного seed; preload контента через manifest вместо разрозненных JSON.

**G15a — overlay model**

- [x] `UserContentOverlay` (`user-content-overlay.types.ts`): `courses`, `lessons`, `scenarios`, `cards`, `cardIndexMeta`, `deletedSystemIds`
- [x] Ключ persistence: `lingua-code.user-content.v1`
- [x] `resolveUserContentOverlay` / merge seed + overlay (`user-content-overlay.resolver.ts`)
- [x] Миграция legacy ключей (`lingua-code.cards`, `lingua-code.scenarios`, `lingua-code.course-catalog`, `lingua-code.card-index-meta`) → overlay (`user-content-overlay.migration.ts`)

**G15b — content seed pipeline**

- [x] `public/data/content-manifest.json` — списки `cardFiles`, `scenarioFiles`, `courseFiles`
- [x] `ContentSeedRepository` — preload по manifest, in-memory cache (`content-seed.cache.ts`)
- [x] `CardRepository`, `ScenariosStorage`, `CoursesStorage` — seed из repository + overlay пользователя
- [x] `authorId: 'system'` для seed-сущностей; пользовательские — `authorId: 'user'`
- [x] `npm run export:content-seed` — экспорт overlay → JSON для репозитория (`scripts/export-content-seed.mjs`)
- [x] `APP_INITIALIZER` — preload seed при старте приложения

**G15c — интеграция и тесты**

- [x] Mock handlers (`cards`, `scenarios`, `courses`) читают resolved catalog
- [x] `LearningResultsStore` — корректные `courseId` / `lessonId` при сохранении прогресса
- [x] Unit-тесты resolver, migration, storage

**G16 — авторская идея программы (`Course.authoring`)**

Контекст: большое текстовое описание идеи программы — основа для будущей генерации уроков, сценариев и карточек. Отдельно от короткого `description` для учеников.

**G16a — домен и хранение**

- [x] `CourseAuthoring`, `CourseAuthoringStatus` в `core/models/course-authoring.types.ts`
- [x] Поле `Course.authoring?`; не включается в `CourseIndexEntry`
- [x] `CoursePatch`, overlay diff/merge, `normalizeStoredCourse`
- [x] `CourseWritePayload.authoring`; mock handler create/update

**G16b — UI конструктора**

- [x] Вкладка «Идея программы» в `course-form` (textarea + статус)
- [x] Разделение: «Описание для учеников» vs «Идея программы»
- [x] Санитизация идеи до 16 000 символов

**G16c — генерация (бэклог)**

- [ ] `CourseAuthoring.outline` — структурный план уроков/сценариев
- [ ] Сервис материализации: outline → `Lesson` / `Scenario` / `Card`
- [ ] LLM-интеграция поверх `authoring.idea`

### G17 — учебные треки (`Program`)

Контекст: текущая иерархия `Course → Lesson → Scenario → Card`. `Course` — это каталог программ (A1, A2, B1); нужен уровень **учебного трека** между `Course` и `Lesson`. Новая иерархия: `Course → Program → Lesson → Scenario → Card`.

**Определения:**

- **`Course`** — каталог/категория программ (A1: Basics, A2: Elementary, B1: Intermediate). Содержит `LanguagePair`, `published`, `authoring`.
- **`Program`** — учебный трек/модуль внутри `Course` (Spring 2024, Self-paced, Intensive). Содержит `lessonIds`, `order`.
- **`Lesson`** — урок внутри трека.

> **Статус:** готово (G17) · **Docs:** [ARCHITECTURE.program.md](./docs/ARCHITECTURE/ARCHITECTURE.program.md) · [DOMAIN.md](./docs/PRODUCT/DOMAIN.md) · [PROGRAM-BUILDER.md](./docs/FEATURES/PROGRAM-BUILDER.md)

**G17a — домен и типы** ✅

- [✓] Модель `Program` в `entities/program/model/program.types.ts`
- [✓] `ProgramWithLessons` — аналог `CourseWithLessons`
- [✓] `Course.programIds: readonly string[]` (замена `lessonIds`)
- [✓] `Program.lessonIds: readonly string[]`
- [✓] `LearningSessionPreferences`: добавить `activeProgramId?`
- [✓] `LearningResult`: добавить `programId?`
- [✓] Barrel `index.ts` экспортирует все типы
- [✓] `DOMAIN.md`: обновить иерархию и диаграмму
- [✓] `ARCHITECTURE.program.md`: новый файл документации

**G17b — repository и API** ✅

- [✓] `ProgramCatalogPort` — порт для программ
- [✓] `ProgramsApiService` — HTTP API
- [✓] Mock handlers для program endpoints
- [✓] `CourseWritePayload.programs` вместо `lessons`
- [✓] Conformance тесты

**G17c — хранение и overlay** ✅

- [✓] `UserContentOverlay.programs` + `ProgramPatch`
- [✓] `resolveCourseCatalog`: добавить resolution программ
- [✓] `computeCourseCatalogOverlay`: добавить для программ
- [✓] Migration overlay v1 → v2
- [✓] `CourseCatalogState.programs`

**G17d — learning и прогресс** ✅

- [✓] `LearningDashboardService`: обновить для программ
- [✓] `learning-resume.utils`: добавить `programId` в `LearningResumeTarget`
- [✓] Прогресс по программам
- [✓] Roadmap: программа → уроки

**G17e — UI конструктора** ✅

- [✓] `features/program-builder/` — CRUD программ
- [✓] `course-form`: вместо списка уроков — список программ + вложенные уроки
- [✓] `program-picker` — выбор программы на практике
- [✓] `program-list` — список программ в каталоге

**G17f — данные и тесты** ✅

- [✓] Seed-программы для существующих курсов
- [✓] `content-manifest.json`: добавить `programFiles`
- [✓] Unit-тесты для всех новых типов и утилит
- [✓] Conformance тесты
- [✓] Smoke тесты для program-builder

**G17g — документация** ✅

- [✓] `TASKS.md`: статус G17
- [✓] `ARCHITECTURE.program.md`
- [✓] `LANGUAGE-PAIR.md`: согласовать термины (Курс vs Course vs Program)
- [✓] `PROGRAM-BUILDER.md`

### Экспорт/импорт

План: [.gigacode_vsc/plans/1795092181351-kind-river.md](.gigacode_vsc/plans/1795092181351-kind-river.md). Подсистема единого экспорта/импорта для всех сущностей (Card / Scenario / Lesson / Program / Course) в форматах PDF и JSON (CourseBundle).

> **Статус:** Этап 3 частично готов · **Docs:** [ARCHITECTURE.export.md] (в разработке)

**Этап 1: Core (базовые абстракции)** ✅

- [✓] `shared/export/types/export.types.ts` — ExportFormat, ExportOptions, ExportResult, EntityKind, ExportProgress
- [✓] `shared/export/types/import.types.ts` — ImportResult, ImportPreview, ImportFormat, ImportConflict
- [✓] `shared/export/types/index.ts` — barrel export
- [✓] `shared/export/core/export-context.ts` — ExportContext
- [✓] `shared/export/core/import-context.ts` — ImportContext
- [✓] `shared/export/core/entity-adapter.ts` — EntityAdapter<T> интерфейс
- [✓] `shared/export/core/format-adapter.ts` — FormatAdapter<T> интерфейс
- [✓] `shared/export/core/export-pipeline.ts` — Orchestrator: extract → normalize → enrich → serialize
- [✓] `shared/export/core/import-pipeline.ts` — Orchestrator: parse → validate → normalize → persist
- [✓] `shared/export/core/export-registry.ts` — ExportRegistry: adapters + format steps
- [✓] `shared/export/core/import-registry.ts` — ImportRegistry
- [✓] `shared/export/core/index.ts` — barrel export

**Этап 2: Entity Adapters** ✅

- [✓] `entities/card/export.adapter.ts` — CardAdapter
- [✓] `entities/scenario/export.adapter.ts` — ScenarioAdapter
- [✓] `entities/lesson/export.adapter.ts` — LessonAdapter
- [✓] `entities/program/export.adapter.ts` — ProgramAdapter
- [✓] `entities/course/export.adapter.ts` — CourseAdapter
- [✓] Barrel export в `entities/*/index.ts`

**Этап 3: PDF Format** ✅

- [✓] `shared/export/formats/pdf/jspdf.types.ts` — jsPDFInstance, jsPDFConstructor
- [✓] `shared/export/formats/pdf/pdf-enricher.ts` — parseIdeaStages, generateDefaultStages, buildLessonPageMap, константы
- [✓] `shared/export/formats/pdf/card-renderers.ts` — 9 функций рендеринга: renderSelectCard, renderCodeSelectCard, renderMemoryCard, renderSymbolCard, renderOptionCard, renderKeyboardCard, renderDrawCard, renderToneCard
- [✓] `shared/export/formats/pdf/pdf-serializers.ts` — describeCardForPdf, generatePdf, renderTitlePage, renderCard, renderFooter, CardEntry
- [✓] `shared/export/formats/pdf/pdf-adapter.ts` — PdfFormatAdapter с методами enrich() и serialize()
- [✓] `shared/export/formats/pdf/pdf-registration.ts` — registerPdfFormat(), initPdfFormat()
- [✓] `shared/export/formats/pdf/index.ts` — barrel export
- [✓] DEPRECATED комментарий в CoursePdfExportService
- [✓] eslint.config.js — исключение shared/export/formats/ для импорта из entities/
- [✓] scripts/audit-fsd.mjs — аналогичное исключение для FSD-аудита

**Этап 4: JSON Format** ✅

- [✓] `shared/export/formats/json/coursebundle-v2.ts` — Transformer normalized → CourseBundle v2
- [✓] `shared/export/formats/json/coursebundle-v1.ts` — Transformer normalized → CourseBundle v1
- [✓] `shared/export/formats/json/json-serializers.ts` — JSON.stringify + Blob
- [✓] `shared/export/formats/json/json-parsers.ts` — Парсеры: parseCourseBundle, parseScormExport
- [✓] `shared/export/formats/json/json-adapter.ts` — JsonFormatAdapter
- [✓] `shared/export/formats/json/index.ts` — barrel export

**Этап 5: Services** ✅

- [✓] `shared/export/services/export.service.ts` — ExportService (pipeline orchestration, download, signal state)
- [✓] `shared/export/services/import.service.ts` — ImportService (parse, preview, confirm, rollback)
- [✓] `shared/export/services/index.ts` — barrel export
- [✓] eslint.config.js — исключение shared/export/services/ для импорта из entities/
- [✓] scripts/audit-fsd.mjs — аналогичное исключение для FSD-аудита

**Этап 6: GUI** ✅

- [✓] `shared/export/ui/export-tab/export-tab.component.ts` — ExportTabComponent (в shared/export/ui — FSD compliant)
- [✓] `widgets/export-ui/import-dialog/` — ImportDialogComponent + ImportDialogService
- [✓] `widgets/export-ui/export-dialog/` — ExportDialogComponent + ExportDialogService + types
- [✓] `widgets/export-ui/export-button/` — ExportButtonComponent
- [✓] `widgets/export-ui/index.ts` — barrel export
- [✓] `shared/export/ui/export-tab/index.ts` — barrel export
- [✓] Обновлён `ExplorerDetailComponent` — кнопки экспорта заменены на `<app-export-tab>`
- [✓] Обновлён `content-explorer-page.component.ts` — удалены onExport* методы и подписки
- [✓] eslint.config.js — исключение shared/export/ui/ для импортов из shared/export/services/
- [✓] scripts/audit-fsd.mjs — аналогичное исключение для FSD-аудита
- [✓] Обновлены тесты `explorer-detail.component.spec.ts`

**Этап 7: Интеграция и деprecation** ✅

- [✓] Удаление CoursePdfExportService
- [✓] Обновление barrel exports

**Этап 8: Документация** ✅

- [✓] `docs/ARCHITECTURE/ARCHITECTURE.export.md` — архитектура подсистемы
- [✓] `docs/FEATURES/EXPORT-IMPORT.md` — feature spec GUI
- [✓] Обновление `docs/INDEX.md`

**Матрица: файл ↔ задача ↔ документ (экспорт/импорт)**

| Файл (путь)                                                     | Задача | Документ                    | Статус |
| --------------------------------------------------------------- | ------ | --------------------------- | ------ |
| `shared/export/core/export-context.ts`                          | Этап 1 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/core/export-registry.ts`                         | Этап 1 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/types/export.types.ts`                           | Этап 1 | `ARCHITECTURE.export.md`    | ✓      |
| `entities/card/export.adapter.ts`                               | Этап 2 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/pdf/pdf-enricher.ts`                     | Этап 3 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/pdf/card-renderers.ts`                   | Этап 3 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/pdf/pdf-serializers.ts`                  | Этап 3 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/pdf/pdf-adapter.ts`                      | Этап 3 | `ARCHITECTURE.export.md`    | ✓      |
| `features/course-builder/services/course-pdf-export.service.ts` | Этап 3 | `ARCHITECTURE.export.md`    | →      |
| `shared/export/formats/json/coursebundle-v2.ts`                 | Этап 4 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/json/coursebundle-v1.ts`                 | Этап 4 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/json/json-serializers.ts`                | Этап 4 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/json/json-parsers.ts`                    | Этап 4 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/formats/json/json-adapter.ts`                    | Этап 4 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/services/export.service.ts`                      | Этап 5 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/services/import.service.ts`                      | Этап 5 | `ARCHITECTURE.export.md`    | ✓      |
| `shared/export/ui/export-tab/export-tab.component.ts`           | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `widgets/export-ui/import-dialog/import-dialog.component.ts`    | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `widgets/export-ui/export-dialog/export-dialog.component.ts`    | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `widgets/export-ui/export-button/export-button.component.ts`    | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `features/content-explorer/components/explorer-detail/`         | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `pages/content-explorer/content-explorer-page.component.ts`     | Этап 6 | `FEATURES/EXPORT-IMPORT.md` | ✓      |

### G18. Единая система импорта/экспорта (ExportImportPanel)

**Контекст:** Подсистема экспорта/импорта (Этапы 1–8) завершена. GUI-компоненты разрознены: `ExportTabComponent` выбивается из дизайна Content Explorer, `CourseImportDialog` дублирует `ImportDialogComponent`, `ScormExportButton` — свой компонент с собственной логикой, `CardFormExportTab` — stub. Цель: единый GUI для импорта/экспорта, встраиваемый на местах.

План: [1795139580770-nimble-mountain.md](.gigacode_vsc/plans/1795139580770-nimble-mountain.md)

**G18a — Удалить дублирующий `CourseImportDialog`**

- [✓] Заменить `CourseImportDialogService` → `ImportDialogService` в `course-builder-dialog.component.ts`
- [✓] Удалить `features/course-builder/components/course-import-dialog/` (7 файлов)
- [✓] Обновить `course-builder-dialog.component.spec.ts`
- [✓] Обновить `docs/FEATURES/EXPORT-IMPORT.md` — секция «Что изменено»

**G18b — Добавить `mode="compact"` в `ExportTabComponent`**

- [⊘] Отменено — вместо этого `ExportTabComponent` оставлен как есть, экспорт в Content Explorer решён через `ExportImportPanel mode="tab"` (не требовался compact-режим)

**G18c — Создать `ExportImportPanel` — универсальный компонент**

- [✓] Создать `shared/export/ui/export-import-panel/export-import-panel.types.ts`
- [✓] Создать `shared/export/ui/export-import-panel/export-import-panel.component.ts`
- [✓] Создать `shared/export/ui/export-import-panel/export-import-panel.component.html` (3 режима)
- [✓] Создать `shared/export/ui/export-import-panel/export-import-panel.component.scss`
- [✓] Создать `shared/export/ui/export-import-panel/index.ts`
- [✓] Обновить `widgets/export-ui/index.ts` — добавить экспорт
- [✓] Переместить `import-dialog` и `export-dialog` из `widgets/export-ui/` в `shared/export/ui/` (FSD compliance)
- [✓] Обновить `docs/FEATURES/EXPORT-IMPORT.md` — секция «ExportImportPanel»

**G18d — Подключить импорт в `ExportImportPanel`**

- [✓] Кнопка импорта встроена в `ExportImportPanel` (показывается при `showImport=true`)
- [✓] Обновить `docs/FEATURES/EXPORT-IMPORT.md` — таблицу кнопок

**G18e — Заменить старые компоненты на `ExportImportPanel`**

- [✓] Course Builder: вкладка «Экспорт» → `<app-export-import-panel mode="tab">` (сохранён full-tab UI)
- [✓] Program Builder: вкладка «Экспорт» → `<app-export-import-panel mode="tab">`
- [✓] Lesson Builder: вкладка «Экспорт» → `<app-export-import-panel mode="tab">` + добавлены обработчики экспорта/импорта (ранее были dead code)
- [✓] Scenario Builder: вкладка «Экспорт» → `<app-export-import-panel mode="tab">`
- [✓] Обновить `docs/FEATURES/EXPORT-IMPORT.md` — таблицу «Что изменено»

**G18f — Тесты**

- [✓] Обновить тесты изменённых компонентов (`course-builder-dialog.component.spec.ts`, `scenario-builder-dialog.component.spec.ts`)
- [✓] `npm run verify` — build + tests green (5012 passed)

**G18g — Документация**

- [✓] Обновить `docs/FEATURES/COURSE-BUILDER.md` — заменить описание вкладки на ExportImportPanel
- [✓] Обновить `docs/FEATURES/EXPORT-IMPORT.md` — добавить секцию ExportImportPanel, обновить таблицы

- [ ] `docs/FEATURES/EXPORT-IMPORT.md` — секция ExportImportPanel, примеры, таблицы
- [ ] `docs/ARCHITECTURE/ARCHITECTURE.export.md` — структура, GUI-компоненты, deprecated
- [ ] `docs/INDEX.md` — проверить ссылки
- [ ] `TASKS.md` — матрица файл ↔ задача ↔ документ

**Матрица: файл ↔ задача ↔ документ (G18)**

| Файл (путь)                                                  | Задача | Документ                    | Статус |
| ------------------------------------------------------------ | ------ | --------------------------- | ------ |
| `shared/export/ui/export-import-panel/`                      | G18c   | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `shared/export/ui/import-dialog/` (перемещён из widgets/)    | G18c   | —                           | ✓      |
| `shared/export/ui/export-dialog/` (перемещён из widgets/)    | G18c   | —                           | ✓      |
| `features/course-builder/components/course-builder-dialog/`  | G18a   | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `features/course-builder/components/course-form/`            | G18e   | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `features/program-builder/components/program-form/`          | G18e   | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `features/lesson-builder/components/lesson-form/`            | G18e   | `FEATURES/EXPORT-IMPORT.md` | ✓      |
| `features/scenario-builder/components/scenario-editor-form/` | G18e   | `FEATURES/EXPORT-IMPORT.md` | ✓      |

**G12 — Editor UX (упрощение редактора карточек)**

Контекст: `card-form` (~650 строк TS + ~350 HTML) + `card-validation` (~490 строк) обслуживают **10** `CardKind`; дублируются блоки вариантов (select / timed / reading / sound / symbol); на каждый вариант — **строка + полная лексема** (pinyin, zhuyin, palladius, ipa). Цель: **≤ 8 полей** в базовом режиме для типовой select-карточки; новый kind — **один файл формы**, не правка god-component.

**G12a — фаза 1: быстрые wins (низкий риск)**

- [x] Toggle **«Базовый / Расширенный»** в `CardEditorDialog` (сохранять предпочтение в `sessionStorage`)
- [x] **Базовый:** title, prompt, варианты / пары, correctIndex; без lexeme-блоков, appearance, answerMode, draw meta
- [x] **Расширенный:** текущие поля (лексемы, audio, appearance, режимы)
- [x] `app-lexeme-fields`: контекст **языковой пары** из диалога (`knownLanguage`, `learningLanguage`)
  - ru→en: primary + IPA; остальное в collapsible «Доп. фонетика»
  - ru→zh: primary (han) + pinyin + кнопка palladius; zhuyin/ipa — в «Доп.»
- [x] **Appearance по умолчанию** из `UserStore.preferences()`; override только в «Расширенном»
- [x] **Автосинхронизация** строки варианта и `lexeme.primary` (если lexeme заполнена — строка readonly или auto-fill)
- [x] Подсказки / hints в базовом режиме («лексема — в расширенном»)

**G12b — фаза 2: структурный рефакторинг (средний риск)**

- [x] Вынести **`app-card-options-editor`** — единый UI для select / timed / reading / sound / symbol
  - config: `side`, `options`, `lexemes`, `correctIndex`, labels
  - общие add / remove / reorder / correctIndex в одном TS-модуле
- [x] **Вкладки** в dialog: «Контент» | «Фонетика» | «Настройки» + preview справа
- [x] Разбить `card-form` на shell + kind-forms:
  - `choice-card-form` (select, timed, reading, symbol, tone)
  - `input-card-form` (keyboard, draw)
  - `pairs-card-form` (memory)
  - `media-card-form` (sound)
- [x] Registry `CARD_FORM_BY_KIND` вместо монолитного `@if (kind)` в одном HTML
- [x] Сократить дублирование в `card-validation.utils` (общие validators для option-cards)
- [x] Исправить layout option-row (grid под radio + text + lexeme + delete)

**G12c — фаза 3: упрощение домена (опционально, высокий риск)**

- [x] Объединить kind'ы в UI создания: **Выбор** / **Ввод** / **Пары** / **Медиа** (4 пункта вместо 10)
- [x] `reading` → select + тег / meta; `tone` → select с автогенерацией вариантов из `syllableBase`
- [x] **Lexeme-first:** вариант = только `PhoneticLexeme`; `optionsLearning[i]` — derived при save (migration legacy JSON)
- [x] Wizard create: тип → слово → варианты → (опц.) расширить
- [x] Документ **`docs/FEATURES/EDITOR-UX.md`**: целевой UX, метрики (время создания demo-карточки, число полей)

**G12d — метрики и приёмка**

> **Статус:** не начато · **Docs:** `EDITOR-UX.md`

Definition of Done:

- [ ] **Метрика:** базовый select ru→en — ≤ 8 полей, создание < 2 мин
- [ ] **Метрика:** `card-form` shell + kind-forms — < 200 строк на файл
- [ ] Smoke: create / edit / preview / try для каждого kind в обоих режимах
- [ ] Регрессия: demo-карточки в `select-cards.json` открываются и сохраняются
- [ ] `npm run verify` pass

- [ ] Базовый select ru→en: **≤ 8 полей**, создание **< 2 мин**
- [ ] `card-form` shell + kind-forms: **< 200 строк** на файл (после G12b)
- [ ] Smoke: create / edit / preview / try для каждого kind в обоих режимах
- [ ] Регрессия: существующие demo-карточки в `select-cards.json` открываются и сохраняются без потери данных

### Прогон одной карточки (try dialog)

- [x] `SingleCardPlayStore` — state одной карточки (reuse card-answer.utils)
- [x] `CardTryDialogComponent` + `CardTryDialogService.open(cardId)`
- [x] Каталог: кнопка «Протестировать» на строке
- [x] Direction toggle, feedback, «Ещё раз» / «Закрыть»
- [x] `.card-try-dialog` responsive fullscreen
- [ ] (опц.) try из editor dialog (draft)
- [ ] (опц.) try из ScenarioCardPicker

**G6 — UiLocale** (отдельный трек, см. «Локализация» ниже)

- [ ] Не смешивать с `ContentLanguage` / `LanguagePair`

### H16. Словарь Hanzi — Pleco-паритет (BACKLOG)

Контекст: read-only словарь `/dictionary/**` в Pleco-парадигме: search-first, master-detail, вкладки статьи, система ввода. Макет: [`docs/DESIGN/hanzi-dictionary-screens.md`](./docs/DESIGN/hanzi-dictionary-screens.md:1). План: [`PLAN-FRONTEND.hanzi-dictionary.md`](./plans/PLAN-FRONTEND.hanzi-dictionary.md:1). Техдолг: [`hanzi-dictionary-tech-debt.md`](./docs/DESIGN/hanzi-dictionary-tech-debt.md:1).

> **Статус:** не начато. Сначала H16a, затем H16b/H16c по приоритетам P0/P1.

#### H16a. Каркас и данные (MVP)

- [ ] `dictionary-shell`: toolbar, master-detail, вкладки, URL `tab`
- [ ] `dictionary-toolbar` + `result-row`: компактные результаты
- [ ] `article-tabs`: `DICT` / `STROKE` / `CHARS` / `SENTS`
- [ ] `popup-definition` через `POST /hanzi/entry/batch`
- [ ] `HanziEntryApiService` + `HanziLexiconApiService` + адаптеры всех форм ответов
- [ ] История просмотров в `localStorage`
- [ ] Адаптивность: mobile — отдельные маршруты, tablet/desktop — master-detail
- [ ] Radical input: 214 радикалов → иероглифы с радикалом → статья
- [ ] Аудио `audio[]` + `speechSynthesis` fallback
- [ ] Порядок черт через `HanziDataService`, без автоплея

#### H16b. Недостающие вкладки Pleco

- [!] `WORDS`: коллокации и слова с глифом — нет API (BD-01, P0)
- [!] `CHARS`: иероглифы, содержащие глиф — нет API (BD-02, P1)
- [!] `SENTS`: cross-dictionary примеры — только `senses[].examples[]` (FD-17, P2)
- [ ] `STROKE`: показывать только при `graphicsAvailable`
- [ ] `SENTS`: скрывать без примеров
- [ ] `WORDS`: не рендерить и не занимать место до BD-01
- [ ] `DICT`: сохранить динамические карточки и правило «нет данных — нет карточки»

#### H16c. Система ввода

- [ ] Системная клавиатура и пиньинь-клавиатура (`app-pinyin-keyboard`)
- [ ] Radical input: сетка радикалов и список иероглифов
- [ ] Режимы поиска `auto` / `hanzi` / `pinyin` / `definition`
- [x] Поиск по палладице: кириллица → `match=palladius` (только слова; глифы не ищутся)
- [!] Handwriting input — нет движка распознавания (FD-01, P1)
- [!] OCR / камера — нет нативной интеграции (FD-02, P2)
- [!] Голосовой поиск — нет сценария и разрешений (FD-03, P2)
- [!] Wildcard `?` / `*` — контракт поиска не описывает (FD-04, BD-07, P1)
- [!] Mixed pinyin + character — бэкенд не гарантирует (FD-05, BD-07, P1)
- [ ] Вставка из буфера при старте (FD-11, P2)

#### H16d. Прочее из Pleco

- [!] Dictionary groups / переключатель источника — нет источника в результатах (FD-07, BD-03, P2)
- [!] Flashcards из словаря — нет связи статьи с карточками (FD-09, P2)
- [!] Traditional / simplified toggle — неполные `variants[]` (FD-12, BD-09, P1)
- [!] Cantonese / Jyutping — нет данных (FD-13, BD-12, P3)
- [!] Настройки списка и шрифтов — частично `UserPreferences` (FD-11, P2)
- [!] Аудио для каждого примера — нет поля в DTO (FD-16, BD-08, P2)
- [!] User dictionaries, Reader, OCR-модули — вне границ (FD-08, FD-10, P3)
- [ ] Tap-hold меню результата: открыть, искать, копировать
- [ ] Popup definition вне словаря — после стабилизации batch (FD-14, P2)

## D. Документация

- [x] Все файлы должны быть связаны через линки (для удобного перехода по документации).

### D1. Документация - основная

- [x] `TASKS.md` - BACKLOG: задачи проекта
- [x] Файлы `README.md` сгенерированные `Angular` не менять
- [x] `Read.project.md` - сводка инструкций по проекту
- [x] `Readme.short.md` - краткая инструкция по проекту

### D2. Документация - архитектурная

- [x] Документация расположена в папке `/docs`
- [x] Подсистемы проекта документированы: `/docs/ARCHITECTURE.<имя подсистемы>.md` (см. [INDEX.md](./docs/INDEX.md))
  - Структурный дизайн каждой подсистемы
  - Сводная информация об особенностях
  - UML-диаграммы (Mermaid) в каждом файле
- [x] Файл `docs/PRODUCT/BUSINESS.md` содержит бизнес-идеи и use case проекта
- [x] Файл `/docs/PRODUCT/DOMAIN.md` содержит модели проекта (таблица сущностей + схемы типов)
- [x] Документацию вести на русском языке
- [x] Формат документации UTF-8 (см. [INDEX.md § Формат](./docs/INDEX.md))

### L. Локализация (UiLocale)

- [ ] Настройка каждого языка в отдельном файле
- [ ] Поддержка английского языка
- [ ] Поддержка китайского языка
- [ ] Фича `features/locale/`
- [ ] Файлы переводов в `/src/locale`, формат: `messages.LANG.ts`
- [ ] Подключить локализацию в роутинг — в навигации
- [ ] Автоматическое переключение языка

## M. Миграция метаданных карточек

- [ ] **M1** — Перенести метаданные (`knownLanguage`, `learningLanguage`, `difficulty`, `tags`) из централизованного `/public/data/cards/card-index-meta.json` в каждый соответствующий файл `public/data/cards/{curseId}.json`, **сохраняя 100% обратную совместимость и не ломая интерфейс**.
  - ⚠️ **Важно**: пользователь не должен заметить никаких изменений в UI/UX до и после миграции.
  - Связи между карточками: "/public/data/cards/card-index-meta.json"."cards"."id" == "/public/data/cards/{curseId}.json"."metaById"."select-1"
  - [x] **M1a** — Этап 0: Подготовка — бэкап, тесты, анализ структуры файлов
  - [x] **M1b** — Этап 1: Анализ и сопоставление — извлечение метаданных, сканирование, выявление неполных карточек
  - [x] **M1c** — Этап 2: Миграция — добавление недостающих полей в карточки через скрипт merge
  - [x] **M1d** — Этап 3: Обновление фронтенда — fallback-логика чтения метаданных
  - [ ] **M1e** — Этап 4: Релиз и валидация — staging, мониторинг, информирование
  - [x] **M1f** — Этап 5: Финализация — удаление `card-index-meta.json` (опционально), обновление CI/CD и документации

## 17. Обратная связь (Feedback)

**Контекст:** Orval-модели сгенерированы, бэкенд реализован (`GET /feedback`, `PATCH /feedback/{id}`, `GET /feedback/count`, справочники types/statuses/severities, колонки `content_author_id`, `author_reply`, `entity_name`). Фронтенд: API-сервис, port, mock, store, UI.

**P0 — Базовая инфраструктура**

- [✓] `entities/feedback/models/feedback.types.ts` — типы из Orval (`Feedback`, `FeedbackCreateRequest`, `FeedbackList`, `FeedbackResponse`, `FeedbackType`, `FeedbackSeverity`, `FeedbackStatus`)
- [✓] `entities/feedback/models/feedback.store.ts` — signal-based store (singleton, `providedIn: 'root'`): загрузка справочников (types/statuses/severities), создание фидбэка, мои фидбэки, дедупликация (клиентская фильтрация последних 50 записей)
- [✓] `entities/feedback/api/feedback.port.ts` — port interface
- [✓] `entities/feedback/api/feedback.service.ts` — API-сервис (обёртка над Orval `FeedbackService`)
- [✓] `entities/feedback/api/mock/feedback.mock.interceptor.ts` — mock-данные (5-10 записей с разными status/severity)
- [✓] `entities/feedback/lib/entity-route.mapper.ts` — `EntityRouteMapper.buildRoute(entityType, entityId)` → целевой роут
- [✓] `entities/feedback/index.ts` — barrel export
- [✓] `entities/feedback/models/index.ts` — barrel export
- [✓] `entities/feedback/api/feedback-port.conformance.spec.ts` — conformance: port contract
- [✓] `src/environments/environment.types.ts` — `useFeedbackApiMock: boolean`
- [✓] `src/environments/environment.ts` — `useFeedbackApiMock: true`
- [✓] `src/environments/environment.production.ts` — `useFeedbackApiMock: false`
- [✓] `src/app/app/api/provide-api.http.ts` — регистрация `feedbackApiMockInterceptor`

**P1 — Фидбэк в карточке**

- [✓] `entities/feedback/components/feedback-widget.component.ts/.html/.scss` — inline-виджет: `bug_report` → MatMenu → форма отправки (generic, принимает `entityType` + `entityId`, без `entities/card`)
- [✓] `entities/feedback/components/index.ts` — barrel export
- [✓] Интеграция в quiz-card (после проверки ответа — кнопка в правом верхнем углу)
- [✓] Отправка фидбэка через store
- [✓] Дедупликация: кэш последних 50 записей из `GET /feedback/my`, клиентская фильтрация, инвалидация при навигации
- [ ] Discard confirmation (если форма dirty — показать discard-dialog)
- [✓] `entities/feedback/components/feedback-widget.component.spec.ts` — unit-тесты (35 tests)

**P2 — Страница `/help/feedback` (форма + история своих фидбэков)**

- [✓] `pages/help-feedback-page/help-feedback-page.component.ts/.html/.scss` — форма общего фидбэка по приложению
- [✓] Роут: `/help/feedback` (lazy `loadComponent`)
- [✓] Форма: тип, описание, экран (без entityType/entityId)
- [✓] `entities/feedback/components/my-feedback-history/` — статус-бар + список моих фидбэков
- [✓] `entities/feedback/components/feedback-card/` — презентационная карточка фидбэка
- [✓] `entities/feedback/lib/feedback-status.ts` — общие статусы, сортировка и `relativeTime`
- [✓] `pages/help-feedback-page/help-feedback-page.smoke.spec.ts` — smoke-тест (форма + история)
- [✓] Unit-тесты: `feedback-card.component.spec.ts`, `my-feedback-history.component.spec.ts`

**P3 — История своих фидбэков (консолидирована в `/help/feedback`)**

- [✓] Список фидбэков: сущность, тип, текст, статус, дата, ответ автора
- [✓] Статус-бар: счётчики по статусам NEW, UNDER_REVIEW, RESOLVED, REJECTED (включая нулевые)
- [✓] Ссылки на сущности через `buildRoute` / `getEntityLabel`
- [✓] Роут `/home/feedback` → `redirectTo: '/help/feedback'`
- [✓] `pages/home-feedback-page/` удалён; вкладка «Обратная связь» в `home-page.component.ts` не добавляется
- [✓] `app/app.routes.spec.ts` — проверка редиректа `/home/feedback`

**P4 — Панель отзывов (author + admin)**

- [✓] `widgets/feedback-panel/feedback-panel.component.ts/.html/.scss` — фильтры + feedback-list для `/tools` и `/admin`
- [✓] Роут `/tools/feedback` → `loadComponent: feedback-panel + canMatch: [authorGuard]`
- [✓] Роут `/admin/feedback` → `loadComponent: feedback-panel + canMatch: [adminGuard]`
- [✓] Store — singleton, без role-состояния; фильтрация по `contentAuthorId` на сервере
- [✓] `widgets/feedback-panel/index.ts` — barrel export
- [✓] `app/feedback-panel.smoke.spec.ts` — smoke-тест (оба роута)
- [✓] `entities/feedback/components/feedback-list.component.ts/.html/.scss` — generic список фидбэков
- [✓] `entities/feedback/models/feedback.store.ts` — добавлен `loadAllFeedbacks()` для общего списка

**P4.5 — Вкладки Feedback в билдерах**

- [✓] `course-form.component.html` — добавлена вкладка Feedback с `<app-feedback-list [entityType]="'COURSE'" [entityId]="entityId()" />`
- [✓] `course-form.component.ts` — добавлен `FeedbackListComponent` в `imports`
- [✓] `scenario-editor-form.component.html` — добавлена вкладка Feedback с `entityType: 'SCENARIO'`
- [✓] `scenario-editor-form.component.ts` — добавлен `FeedbackListComponent` в `imports`
- [✓] `lesson-form.component.html` — добавлена вкладка Feedback с `entityType: 'LESSON'`
- [✓] `lesson-form.component.ts` — добавлен `FeedbackListComponent` в `imports`
- [✓] `lesson-form.component.spec.ts` — обновлён счётчик табов (5 → 6)
- [✓] `program-form.component.html` — добавлена вкладка Feedback с `entityType: 'PROGRAM'`
- [✓] `program-form.component.ts` — добавлен `FeedbackListComponent` в `imports`
- [✓] `card-form.component.html` — добавлена вкладка Feedback с `entityType: 'CARD'`
- [✓] `card-form.component.ts` — добавлен `FeedbackListComponent` в `imports`, input `entityId`
- [✓] `card-form-tabs.component.ts` — добавлен `TabId` `'feedback'`
- [✓] `card-editor-dialog.component.html` — передаёт `[entityId]="store.editingCardId()"`
- [✓] `card-form.component.spec.ts` — тесты видимости вкладки Feedback
- [✓] `feedback-list.component.ts` — авто-загрузка `loadAllFeedbacks` по `entityType` (вкладки билдеров)
- [✓] `feedback-list.component.spec.ts` — тесты авто-загрузки и фильтрации по сущности

**P5 — AI-промпт**

- [ ] Кнопка «Сформировать промпт» в `/tools/feedback` — генерация текста + копирование в буфер
- [ ] MatDialog с промптом и кнопкой «📋 Копировать»

**P6 — Уведомления (badge в header)**

- [ ] Badge в header: счётчик NEW + UNDER_REVIEW на контент автора
- [ ] Зависит от B1 (`GET /feedback/count`)

### Связанные документы

- `docs/FEATURES/FEEDBACK.md` — создать при реализации
- `docs/API/API-CONTRACT.md` — обновить при изменении эндпоинтов
- `docs/PRODUCT/DOMAIN.md` — обновить доменную модель

---

## 16. Валидация и санитизация

- **Информация** - настройка проверки должна ввестись на строне ввода (в форме), каждое поле может иметь несколько типов проверок.
- **Информация** - по возможности проводить проверки на основании встроенных в Angular механизмов.

- [ ] Настроить валидацию на основании:
  - [ ] типов введенных значений ( number / int / long / string / map / ... )
  - [ ] языковых кодировок ( Russian / Latin )
  - [ ] размеров ( SIZE )
  - [ ] EMAIL [ '.psbank.ru', '... ']
  - [ ] списка значений
  - [ ] диапазон значений

---

## Матрица: файл ↔ задача ↔ документ

> Связь кода, задач и документации. Обновляется при реализации подзадачи.
> Статус: `✓` = verified, `→` = в работе, `⏳` = запланировано, `—` = не применимо.

| Файл (путь)                                                     | Задача         | Документ                           | Статус |
| --------------------------------------------------------------- | -------------- | ---------------------------------- | ------ |
| `entities/program/model/program.types.ts`                       | G17a           | `ARCHITECTURE.program.md`          | ✓      |
| `entities/program/repository/program.repository.ts`             | G17b           | `ARCHITECTURE.program.md`          | ✓      |
| `features/program-builder/components/`                          | G17e           | `ARCHITECTURE.program.md`          | ✓      |
| `features/content-explorer/components/content-explorer-page/`   | G?             | `CONTENT-EXPLORER.md`              | ✓      |
| `features/content-explorer/components/explorer-detail/`         | G?             | `CONTENT-EXPLORER.md`              | ✓      |
| `features/scenario-builder/components/scenario-builder-dialog/` | G?             | `SCENARIO-BUILDER.md`              | ✓      |
| `features/scenario-builder/services/scenario-builder.store.ts`  | G?             | `SCENARIO-BUILDER.md`              | ✓      |
| `features/card-editor/components/card-editor-dialog/`           | G?             | `ARCHITECTURE.card-editor.md`      | ✓      |
| `features/card-editor/components/card-form/`                    | G12b           | `EDITOR-UX.md`                     | ✓      |
| `features/card-select/components/card-focus-shell/`             | Ca3            | `ARCHITECTURE.card-select.md`      | ✓      |
| `features/card-select/components/card-select-page/`             | G14            | `ARCHITECTURE.card-select.md`      | ✓      |
| `entities/chinese/lib/quiz/hanzi-quiz-session.ts`               | H15            | `CJK-CONTENT.md`                   | ✓      |
| `entities/chinese/lib/tone-marks/`                              | G9f            | `CJK-CONTENT.md`                   | ✓      |
| `entities/chinese/ui/pinyin-keyboard/`                          | G9f            | `CJK-CONTENT.md`                   | ✓      |
| `shared/pagination/`                                            | —              | `CARD-CATALOG.md`                  | ✓      |
| `entities/auth/services/auth.store.ts`                          | G7             | `LANGUAGE-PAIR.md`                 | ✓      |
| `entities/user/`                                                | G1, G5         | `ARCHITECTURE.user.md`             | ✓      |
| `features/learning-results/`                                    | G5             | `ARCHITECTURE.learning-results.md` | ✓      |
| `features/home/`                                                | G13            | `ARCHITECTURE.home.md`             | ✓      |
| `features/course-builder/`                                      | G11            | `ARCHITECTURE.course.md`           | ✓      |
| `features/course-catalog/`                                      | G11f           | `COURSE-CATALOG.md`                | ✓      |
| `features/journey/`                                             | —              | `ARCHITECTURE.journey.md`          | ✓      |
| `shared/ui/error-toast/`                                        | G7             | —                                  | ✓      |
| `shared/storage/`                                               | G15            | `ARCHITECTURE.md`                  | ✓      |
| `shared/sync/`                                                  | G15            | `ARCHITECTURE.md`                  | ✓      |
| `entities/content-seed/`                                        | G15            | `ARCHITECTURE.md`                  | ✓      |
| `entities/course/`                                              | G11, G16       | `ARCHITECTURE.course.md`           | ✓      |
| `entities/phonetic/`                                            | G10            | `PHONETIC-CONTENT.md`              | ✓      |
| `shared/utils/markdown-field/`                                  | —              | —                                  | ✓      |
| `shared/utils/pagination/`                                      | —              | `CARD-CATALOG.md`                  | ✓      |
| `shared/utils/cards/`                                           | —              | —                                  | ✓      |
| `shared/export/core/`                                           | Экспорт/импорт | `ARCHITECTURE.export.md`           | ✓      |
| `shared/export/formats/pdf/`                                    | Экспорт/импорт | `ARCHITECTURE.export.md`           | ✓      |
| `entities/card/export.adapter.ts`                               | Экспорт/импорт | `ARCHITECTURE.export.md`           | ✓      |
| `app/app.routes.ts`                                             | G14f           | `ARCHITECTURE.md`                  | ✓      |
| `entities/feedback/models/feedback.store.ts`                    | G19a           | `FEATURES/FEEDBACK.md`             | ✓      |
| `entities/feedback/api/feedback.service.ts`                     | G19a           | `FEATURES/FEEDBACK.md`             | ✓      |
| `entities/feedback/api/feedback-port.conformance.spec.ts`       | G19a           | `FEATURES/FEEDBACK.md`             | ✓      |
| `entities/feedback/components/feedback-widget.component.ts`     | G19b           | `FEATURES/FEEDBACK.md`             | ✓      |
| `app/app.config.ts`                                             | G15            | `ARCHITECTURE.md`                  | ✓      |
| `widgets/sidebar-navigation-left/`                              | G8             | —                                  | ✓      |
| `widgets/main-header/`                                          | —              | —                                  | ✓      |
| `widgets/main-layout/`                                          | —              | —                                  | ✓      |
| `pages/home/`                                                   | G13            | `ARCHITECTURE.home.md`             | ✓      |
| `pages/card-select/`                                            | G14            | `ARCHITECTURE.card-select.md`      | ✓      |
| `pages/content-explorer/`                                       | G?             | `CONTENT-EXPLORER.md`              | ✓      |
| `pages/user/`                                                   | G1, G5, G9g    | `ARCHITECTURE.user.md`             | ✓      |
| `pages/journey/`                                                | —              | `ARCHITECTURE.journey.md`          | ✓      |
| `pages/course-catalog/`                                         | G11f           | `COURSE-CATALOG.md`                | ✓      |
| `pages/scenario-builder/`                                       | G?             | `SCENARIO-BUILDER.md`              | ✓      |
| `pages/card-editor/`                                            | G?             | `ARCHITECTURE.card-editor.md`      | ✓      |
| `entities/feedback/models/feedback.store.ts`                    | G19a           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `entities/feedback/api/feedback.service.ts`                     | G19a           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `entities/feedback/components/feedback-widget.component.ts`     | G19b           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `entities/feedback/components/feedback-list.component.ts`       | G19a           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `widgets/feedback-panel/feedback-panel.component.ts`            | G19d           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `pages/help-feedback-page/`                                     | G19c           | `FEATURES/FEEDBACK.md`             | ⏳     |
| `pages/home-feedback-page/`                                     | G19d           | `FEATURES/FEEDBACK.md`             | ⏳     |
