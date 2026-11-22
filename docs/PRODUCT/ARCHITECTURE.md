# Архитектура LinguaCode

Техническое описание frontend-приложения. Бизнес-контекст — в [BUSINESS.md](./BUSINESS.md); доменная модель — в [DOMAIN.md](./DOMAIN.md). Оглавление: [INDEX.md](../INDEX.md).

## Принципы

| Принцип          | Решение                                                     |
| ---------------- | ----------------------------------------------------------- |
| Компоненты       | Angular **standalone**, без NgModule                        |
| Типизация        | `type`, не `interface`                                      |
| Состояние        | **Signal API**; RxJS — только HTTP/WebSocket                |
| UI               | **Angular Material** + SCSS                                 |
| Layout           | CSS **Grid**, предпочтительно `grid-template-areas`         |
| Организация кода | **FSD** (Feature-Sliced Design): 6 слоёв, слайсы по доменам |

## Слои приложения (FSD)

Feature-Sliced Design: **6 слоёв**, импорты направлены **строго вниз** (слой может использовать только себя и слои ниже).

```
src/app/
├── app/        # композиция: app/app.config, app/app.routes, provide-api, interceptors, theme-сервис
├── pages/      # страницы-маршруты (*-page компоненты)
├── widgets/    # layout-оболочки и навигация (header, navigation, main-layout, footer, menu-\*)
├── features/   # изолированные фичи (по одной на сценарий использования)
├── entities/   # доменные слайсы: auth, card, chinese, content-hierarchy, content-seed, course, journey, language-pair, learning, lesson, phonetic, program, scenario, user
└── shared/     # доменно-агностичный код: utils, security, api-инфраструктура, theme-типы, ui
```

Правила направлений (проверяются скриптом `node scripts/audit-fsd.mjs`):

| Слой       | Может импортировать                 |
| ---------- | ----------------------------------- |
| `app`      | всё ниже                            |
| `pages`    | widgets, features, entities, shared |
| `widgets`  | features, entities, shared          |
| `features` | entities, shared                    |
| `entities` | shared                              |
| `shared`   | ничего (только внешние пакеты)      |

### `entities`

Доменные слайсы. Каждый слайс — папка с сегментами:

```
entities/card/
├── model/        # типы и signal-сервисы (store)
├── lib/          # доменная логика, утилиты
├── api/          # API-сервисы и mock-интерцепторы
├── repository/   # data-access
├── storage/      # localStorage-персистентность
├── search/       # поиск
├── mapping/      # мапперы
├── ui/           # доменный UI (card-host, cards/*, card-catalog, pickers, code-highlight)
└── utils/        # утилиты слайса
```

### `features`

Каждая фича — отдельная папка со своей зоной ответственности:

```
features/card-select/
├── components/     # UI фичи
├── services/       # логика и работа с данными
├── types/          # типы, специфичные для фичи
└── utils/          # утилиты фичи
```

- Фичи **не импортируют** друг друга напрямую (запрещены cross-slice импорты).
- Публичный API фичи — через `index.ts` (компоненты, сервисы, типы).
- Сегменты (`components/`, `services/`, `types/`, `utils/`, `models/`) — принятая в проекте конвенция; FSD допускает произвольные имена сегментов.

### `core/` (удалён)

Слой `src/app/core/` **удалён** — shim-баррели больше не нужны. Потребители импортируют напрямую из `entities/*/`, `shared/`, `widgets/`, `app/`. Карта переноса: [ARCHITECTURE.core.md](../ARCHITECTURE/ARCHITECTURE.core.md#куда-переехал-core).

## Архитектура подсистем

Детальный структурный дизайн — в файлах `ARCHITECTURE.<подсистема>.md` (UML-диаграммы в формате Mermaid):

| Подсистема                | Документ                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------- |
| Бывший `core`             | [ARCHITECTURE.core.md](../ARCHITECTURE/ARCHITECTURE.core.md)                           |
| `shared`                  | [ARCHITECTURE.shared.md](../ARCHITECTURE/ARCHITECTURE.shared.md)                       |
| Иерархия контента         | [ARCHITECTURE.content-hierarchy.md](../ARCHITECTURE/ARCHITECTURE.content-hierarchy.md) |
| Практика (`card-select`)  | [ARCHITECTURE.card-select.md](../ARCHITECTURE/ARCHITECTURE.card-select.md)             |
| Dashboard (`home`)        | [ARCHITECTURE.home.md](../ARCHITECTURE/ARCHITECTURE.home.md)                           |
| Путь обучения (`journey`) | [ARCHITECTURE.journey.md](../ARCHITECTURE/ARCHITECTURE.journey.md)                     |
| Редактор карточек         | [ARCHITECTURE.card-editor.md](../ARCHITECTURE/ARCHITECTURE.card-editor.md)             |
| Проводник контента        | [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md)   |
| Сценарии                  | [ARCHITECTURE.scenario-builder.md](../ARCHITECTURE/ARCHITECTURE.scenario-builder.md)   |
| Курсы и каталог           | [ARCHITECTURE.course.md](../ARCHITECTURE/ARCHITECTURE.course.md)                       |
| Учебные треки (`Program`) | [ARCHITECTURE.program.md](../ARCHITECTURE/ARCHITECTURE.program.md)                     |
| Уроки (`Lesson`)          | [ARCHITECTURE.lesson.md](../ARCHITECTURE/ARCHITECTURE.lesson.md)                       |
| Экспорт/импорт            | [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md)                       |
| Результаты обучения       | [ARCHITECTURE.learning-results.md](../ARCHITECTURE/ARCHITECTURE.learning-results.md)   |
| Профиль пользователя      | [ARCHITECTURE.user.md](../ARCHITECTURE/ARCHITECTURE.user.md)                           |
| Роли и зоны доступа       | [ARCHITECTURE.roles-zones.md](../ARCHITECTURE/ARCHITECTURE.roles-zones.md)             |
| Ролевой UI                | [ARCHITECTURE.roles-ui.md](../ARCHITECTURE/ARCHITECTURE.roles-ui.md)                   |
| Подписки и тарифы         | [ARCHITECTURE.subscription.md](../ARCHITECTURE/ARCHITECTURE.subscription.md)           |

## Layout

Shell-приложение. Контент фич — через `<router-outlet>` в `main-layout`.

```
┌──────────────────────────────────────────────────────┐
│ header                                               │
│   menu-cards · menu-tools · menu-help · menu-user    │
├───────────┬──────────────────────────────────────────┤
│ navigation│ main-layout (router-outlet)              │
├───────────┴──────────────────────────────────────────┤
│ footer                                               │
└──────────────────────────────────────────────────────┘
```

### Компоненты layout

| Компонент             | Путь                              | Назначение                                                                                       |
| --------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| MainHeader            | `widgets/main-header`             | Шапка, контейнер для menu-\*                                                                     |
| MenuCards             | `widgets/menu-cards`              | Навигация к карточкам и режимам обучения                                                         |
| MenuTools             | `widgets/menu-tools`              | Инструменты автора: Проводник контента, языковые пары, карточки; «Конструктор курсов» — редирект |
| MenuHelp              | `widgets/menu-help`               | Справка                                                                                          |
| MenuUser              | `widgets/menu-user`               | Профиль пользователя                                                                             |
| SidebarNavigationLeft | `widgets/sidebar-navigation-left` | Боковое меню по ролям (`sidebar-nav-config.ts`)                                                  |
| MainLayout            | `widgets/main-layout`             | Область контента                                                                                 |
| MainFooter            | `widgets/main-footer`             | Подвал                                                                                           |

Компоненты `menu-*` встроены в **header**; боковое **navigation** строится из `sidebar-nav-config.ts` и фильтруется по ролям.

| Пункт (sidebar)    | Маршрут                 | Доступ             |
| ------------------ | ----------------------- | ------------------ |
| Карта              | `/journey`              | все авторизованные |
| Практика           | `/cards/select`         | все авторизованные |
| Обучение           | `/home`                 | все авторизованные |
| Каталог курсов     | `/courses`              | все авторизованные |
| Проводник контента | `/tools/content`        | `authorGuard`      |
| Языковые пары      | `/tools/language-pairs` | `authorGuard`      |
| Карточки           | `/tools/cards`          | `authorGuard`      |
| Админ              | `/admin`                | `adminGuard`       |
| Профиль            | `/user`                 | все авторизованные |

### Grid (SCSS)

```scss
.shell {
  display: grid;
  grid-template-areas:
    'header header'
    'nav    main'
    'footer footer';
  grid-template-columns: auto 1fr;
  grid-template-rows: auto 1fr auto;
  min-height: 100vh;
}
```

## Роутинг

Центральный файл — `src/app/app/app.routes.ts`. Layout — родительский route с дочерними маршрутами фич.

```typescript
// src/app/app/app.routes.ts (схема)
export const routes: Routes = [
  // Auth — вне layout shell
  {
    path: 'login',
    canMatch: [notAuthGuard],
    loadComponent: () =>
      import('../pages/auth/login/login-page.component').then((m) => m.LoginPageComponent),
  },
  { path: 'auth/forgot-password', loadComponent: () => /* ForgotPasswordPageComponent */ },
  { path: 'auth/verify-code', loadComponent: () => /* VerifyCodePageComponent */ },
  { path: 'auth/reset-password', loadComponent: () => /* ResetPasswordPageComponent */ },

  // Main layout shell
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../widgets/main-layout/main-layout.component').then((m) => m.MainLayoutComponent),
    children: [
      { path: '', redirectTo: 'journey', pathMatch: 'full' },
      {
        path: 'home',
        loadComponent: () =>
          import('../pages/home/home-page/home-page.component').then((m) => m.HomePageComponent),
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => /* HomeLearningTabComponent */ },
          { path: 'progress', loadComponent: () => /* LearningProgressComponent */ },
          { path: '**', redirectTo: '', pathMatch: 'full' },
        ],
      },
      { path: 'journey', loadComponent: () => /* JourneyPageComponent */ },
      { path: 'cards/select', loadComponent: () => /* CardSelectPageComponent */ },
      {
        path: 'courses',
        loadComponent: () => /* CourseCatalogPageComponent */,
        children: [
          { path: 'tabs/courses', loadComponent: () => /* CourseCatalogCourseListComponent */ },
          { path: 'tabs/settings', loadComponent: () => /* CourseCatalogSettingsComponent */ },
          { path: 'tabs/programs', loadComponent: () => /* CourseCatalogProgramsComponent */ },
          { path: '**', redirectTo: 'tabs/courses', pathMatch: 'full' },
        ],
      },
      {
        path: 'tools/content',
        canMatch: [authorGuard],
        loadComponent: () => /* ContentExplorerPageComponent */,
      },
      { path: 'tools/courses', redirectTo: 'tools/content', pathMatch: 'full' },
      { path: 'tools/scenario-builder', redirectTo: 'tools/content', pathMatch: 'full' },
      {
        path: 'tools/cards',
        canMatch: [authorGuard],
        loadComponent: () => /* CardEditorPageComponent */,
      },
      { path: 'tools/card-editor', redirectTo: '/tools/cards', pathMatch: 'full' },
      { path: 'tools/card-catalog', redirectTo: '/tools/cards', pathMatch: 'full' },
      {
        path: 'tools/language-pairs',
        canMatch: [authorGuard],
        loadComponent: () => /* LanguagePairRegistryComponent */,
      },
      { path: 'help', loadComponent: () => /* HelpPageComponent */ },
      { path: 'help/scenarios', loadComponent: () => /* HelpUsageScenariosPageComponent */ },
      { path: 'user', loadComponent: () => /* UserPageComponent */ },
      { path: 'settings/languages', redirectTo: 'user' },
      { path: 'language-pairs', redirectTo: 'tools/language-pairs', pathMatch: 'full' },
      {
        path: 'admin',
        canMatch: [adminGuard],
        loadComponent: () => /* AdminPageComponent */,
      },
      { path: '**', redirectTo: 'home' },
    ],
  },
];
```

- Все страницы и фичи подключаются **lazy** (`loadComponent`).
- Auth-маршруты (`/login`, `/auth/*`) находятся **вне** layout shell; `/login` защищён `notAuthGuard`.
- Корневой маршрут `''` редиректит на `/journey` (Journey Map); fallback `**` → `/home` (dashboard).
- После logout/login приложение открывает последний посещённый внутренний URL (`LastVisitedUrlService`, `localStorage`); если URL не сохранён — `/journey`. Deep link, заблокированный `authGuard`, сохраняется в `pending` и поглощается после логина.
- `/home` — родительский маршрут с дочерними `''` (Learning Dashboard) и `progress` (прогресс обучения).
- `/courses` — родительский маршрут с ленивыми вкладками `tabs/courses`, `tabs/settings`, `tabs/programs`.
- `/tools/courses` и `/tools/scenario-builder` — legacy-редиректы на `/tools/content` (`authorGuard`); CRUD курсов и сценариев живёт в Проводнике контента.
- `/tools/cards` и `/tools/language-pairs` защищены `authorGuard`; `/admin` — `adminGuard`.
- `menu-cards` в header ведёт на прохождение карточек (`/cards/select`); sidebar содержит пункты **«Карта»**, **«Практика»**, **«Обучение»**, **«Каталог курсов»**.

## Модель данных

Сущности и типы домена — в [DOMAIN.md](./DOMAIN.md#модели).

Кратко:

- `User`, `Card`, `Scenario`, `Program`, `Course`, `LearningResult`, `CardAppearance`
- `Card` — discriminated union по полю `kind` (13 типов: `select`, `code-select`, `memory`, `symbol`, `sound`, `timed`, `keyboard`, `draw`, `tone`, `reading`, `flip`, `cloze`, `code-trace`)
- Все 13 `CardKind` реализованы
- **Иерархия контента:** `Card → Scenario → Lesson → Program → Course` (G17)
- **Сценарии** — создание и редактирование `Scenario` (`features/scenario-builder/` — общий диалог и store); управление — в Проводнике контента (`/tools/content`); см. [SCENARIO-BUILDER.md](../FEATURES/SCENARIO-BUILDER.md)
- **Конструктор программ** — CRUD `Program` внутри `Course` (`features/program-builder/`)
- **13 типов карточек** (`CardKind`): `select`, `code-select`, `memory`, `symbol`, `sound`, `timed`, `keyboard`, `draw`, `tone`, `reading`, `flip`, `cloze`, `code-trace` — все реализованы.

### Рендер карточек

Общий `CardHostComponent` выбирает компонент по `card.kind`:

```
Card (kind) → CardHostComponent → SelectCardComponent | CodeSelectCardComponent | MemoryCardComponent | SymbolCardComponent | SoundCardComponent | TimedCardComponent | KeyboardCardComponent | DrawCardComponent | ToneCardComponent | ReadingCardComponent | FlipCardComponent | ClozeCardComponent | CodeTraceCardComponent
```

Все 13 типов карточек реализованы и рендерятся через `CardHostComponent`.

## Управление состоянием

### Signal-сервисы

```typescript
@Injectable({ providedIn: 'root' })
export class CardSelectStore {
  readonly cards = signal<readonly Card[]>([]);
  readonly allCardIds = signal<readonly string[]>([]);
  readonly scenarioId = signal<string>('demo-scenario');
  readonly sessionDirection = signal<CardDirection>('known-to-learning');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentIndex = signal(0);
  readonly currentPage = signal(0);
  readonly loadedPages = signal<Set<number>>(new Set());
  readonly pageSize = 25;
  readonly selectedIndex = signal<number | null>(null);
  readonly answerText = signal('');
  readonly memoryComplete = signal(false);
  readonly flipKnown = signal<boolean | null>(null);
  readonly drawSubmitted = signal(false);
  readonly drawAnswer = signal<DrawAnswerPayload | null>(null);
  readonly feedback = signal<CardFeedback>(null);
  readonly completed = signal(false);
  readonly shuffleNonce = signal(0);
  readonly memoryBoardNonce = signal(0);

  // computed
  readonly currentCard = computed(() => this.cards()[this.currentIndex()] ?? null);
  readonly progressLabel = computed(() => `${this.currentIndex() + 1} / ${this.allCardIds().length}`);
  readonly isLastCard = computed(() => /* ... */);
  readonly canCheckAnswer = computed(() => /* ... */);
  readonly canGoNext = computed(() => this.feedback() !== null && !this.completed());

  // actions
  setScenario(scenarioId, allCardIds): Promise<void> { ... }
  loadPage(pageIndex): Promise<void> { ... }
  preloadNext(): void { ... }
  checkAnswer(): boolean | null { ... }
  nextCard(): Promise<void> { ... }
  setSessionDirection(direction): void { ... }
  reset(): void { ... }
}
```

### Правила

| Данные                             | Где хранить                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| UI-состояние фичи                  | signal-сервис внутри `features/*/`                                                    |
| Глобальные настройки, пользователь | `entities/user/model/` (`UserStore`, `UserPersistence`)                               |
| Результаты обучения                | `entities/learning/model/` (`LearningResultsStore`)                                   |
| Сценарии (конструктор)             | `features/scenario-builder/` · [SCENARIO-BUILDER.md](../FEATURES/SCENARIO-BUILDER.md) |
| Ответ API                          | signal; конвертация из Observable через `toSignal()` или `rxResource`                 |

RxJS — **только** на границе HTTP/WebSocket, не в шаблонах и не в компонентах напрямую.

## Данные и API

HTTP-слой собран в `app/api/provide-api.http.ts`:

- `provideApiHttp()` регистрирует `provideHttpClient` с цепочкой интерсепторов: `offlineInterceptor` → `authRefreshInterceptor` → `authInterceptor` → `retryInterceptor` → `timeoutInterceptor` → `errorInterceptor`.
- Mock-интерсепторы (`cardsApiMockInterceptor`, `scenariosApiMockInterceptor`, `coursesApiMockInterceptor`, `programsApiMockInterceptor`, `lessonsApiMockInterceptor`, `scormExportMockInterceptor`, `referenceSettingsApiMockInterceptor`) включаются флагами `environment.use*ApiMock` и добавляются в начало цепочки.
- `provideApiHttpTesting()` всегда включает mock-интерсепторы для smoke-тестов и не использует `withFetch()` (нужен `HttpTestingController`).
- API-клиенты и сервисы — в `entities/*/api/`, общий клиент — `app/api/clients/client-api.service.ts`.
- Базовые типы ответов API и `buildApiUrl` — `shared/api/` (используются `entities/*/api/`).
- Конфигурация — `src/environments/environment.ts` (`apiUrl`, `apiVersion`, `authEnabled`, mock-флаги).
- Состояния загрузки и ошибок — signals в store-сервисах (`AsyncState<T>` из `shared/types/async-state.types.ts`).

## Фичи

### `card-select`

1. Отображение карточки с вопросом и вариантами ответа.
2. Выбор ответа и проверка (верно / неверно).
3. Переход к следующей карточке в сценарии.

|             |                                                 |
| ----------- | ----------------------------------------------- |
| Маршрут     | `/cards/select`                                 |
| Точка входа | `menu-cards` в header, **«Практика»** в sidebar |
| Путь        | `features/card-select/`                         |

### `scenario-builder`

Сценарии: CRUD в `MatDialog` (`cardSource`: fixed / criteria / snapshot). Отдельная страница `/tools/scenario-builder` удалена (мигрирована в Проводник контента); управление сценариями — в дереве Проводника и «Каталоге сценариев» (см. [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md)).

|                 |                                                                                    |
| --------------- | ---------------------------------------------------------------------------------- |
| Маршрут         | `/tools/scenario-builder` → редирект `/tools/content` (`app.routes.ts`)            |
| Точка входа     | Проводник контента: `menu-tools` / sidebar → «Проводник контента»                  |
| Путь            | `features/scenario-builder/` (диалог + store; pages-слой удалён)                   |
| Каталог         | `ScenarioBuilderStore` + `ScenarioSearchService` (scope, пагинация)                |
| Редактор        | `ScenarioBuilderDialogComponent` + `ScenarioEditorFormComponent`                   |
| Пара языков     | [LANGUAGE-PAIR.md](../FEATURES/LANGUAGE-PAIR.md) — `User.preferences.languagePair` |
| Масштабирование | [SCENARIO-BUILDER.md](../FEATURES/SCENARIO-BUILDER.md)                             |

### `card-management` (`features/card-editor/`)

Единый экран **«Карточки»** — поиск по index, CRUD в `MatDialog`, каталог на странице.

|             |                                                               |
| ----------- | ------------------------------------------------------------- |
| Маршрут     | `/tools/cards`                                                |
| Точка входа | `menu-tools` → «Карточки» в header, **«Карточки»** в sidebar  |
| Путь        | `features/card-editor/`                                       |
| Список      | `CardCatalogSearchStore` + `CardSearchService`                |
| Редактор    | `CardEditorDialogComponent` + `CardEditorStore` + `card-form` |

### `content-explorer` (`features/content-explorer/`)

Единая страница управления контентом `/tools/content` (`authorGuard`): дерево `Course → Program → Lesson → Scenario → Card` и detail-панель. Диалоги `course-builder`, `program-builder`, `lesson-builder`, `scenario-builder` открываются из detail-панели; standalone-страницы конструкторов удалены.

|              |                                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Маршрут      | `/tools/content`                                                                                                                              |
| Точка входа  | `menu-tools` / sidebar → «Проводник контента»                                                                                                 |
| Путь         | `features/content-explorer/` + `pages/content-explorer/`                                                                                      |
| Дерево       | `ExplorerTreeComponent` / `ExplorerTreeNodeComponent`                                                                                         |
| Детали       | `ExplorerDetailComponent`                                                                                                                     |
| Документация | [CONTENT-EXPLORER.md](../FEATURES/CONTENT-EXPLORER.md) · [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md) |

### Auth, admin и реестр языковых пар

| Фича / страница   | Маршрут                 | Путь                                      | Доступ                    |
| ----------------- | ----------------------- | ----------------------------------------- | ------------------------- |
| Auth              | `/login`, `/auth/*`     | `pages/auth/`, `entities/auth/`           | `notAuthGuard` / публично |
| Admin             | `/admin`                | `pages/admin/`, `entities/language-pair/` | `adminGuard`              |
| Language registry | `/tools/language-pairs` | `features/language-registry/`             | `authorGuard`             |

## Безопасность

- Секреты — только в `.env` / environment, **не в репозитории**.
- Пользовательский ввод — санитизация через Angular (`DomSanitizer`) при отображении HTML.
- Зависимости — периодический `npm audit`.
- Токены — только в `sessionStorage` (не переживают закрытие вкладки), передача через `Authorization: Bearer` (не в URL/куках).

### API versioning

- Версия API задаётся в `environment.apiVersion` (`v1`), URL строится через `buildApiUrl(path)` → `/api/v1/...`.
- Все API-сервисы и mock-интерсепторы используют `buildApiUrl` — смена версии не требует правок в коде.
- Стратегия: **URI-версионирование** (`/api/v1/...`). Мажорные изменения контракта — новая версия; старые версии поддерживаются до миграции клиентов.

### CORS (требования к бэкенду)

Фронтенд использует `fetch` (`withFetch`) и Bearer-токены, поэтому бэкенд должен отдавать:

| Заголовок                      | Значение                                           |
| ------------------------------ | -------------------------------------------------- |
| `Access-Control-Allow-Origin`  | домен фронтенда (не `*` при использовании токенов) |
| `Access-Control-Allow-Headers` | `Authorization, Content-Type`                      |
| `Access-Control-Allow-Methods` | `GET, POST, PUT, DELETE, OPTIONS`                  |
| `Access-Control-Max-Age`       | `86400` (кэш preflight)                            |

Preflight (`OPTIONS`) — обязателен для `POST/PUT/DELETE` с `Content-Type: application/json`.

### Security headers (хостинг статики)

| Заголовок                 | Значение                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy` | `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:` |
| `X-Content-Type-Options`  | `nosniff`                                                                                           |
| `X-Frame-Options`         | `DENY`                                                                                              |
| `Referrer-Policy`         | `strict-origin-when-cross-origin`                                                                   |
| `Permissions-Policy`      | `camera=(), microphone=(), geolocation=()`                                                          |

### HTTPS

- Обязателен в production: service worker (`ngsw`) и fetch-стратегия требуют secure context.
- HSTS (`Strict-Transport-Security`) — на уровне хостинга/CDN.

## Hanzi Engine (draw-карточки)

Offline stroke-data + TypeScript-движок в `src/app/entities/chinese/` (модель, positioning, rendering, animation, validation, quiz). Данные: `public/assets/hanzi/` (Make Me a Hanzi). Sync: `npm run sync:hanzi`.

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

Интеграция: `draw-canvas`, `draw-card`, grading через `hanzi-stroke-match.utils`. Подробности: [TASKS.md](../../TASKS.md) (H15).

## Content seed + overlay

Системный контент — `ContentSeedRepository` + `public/data/content-manifest.json`. Пользовательские правки — `UserContentOverlay` (`lingua-code.user-content.v1`). Merge в `user-content-overlay.resolver.ts`. Подробности: [ARCHITECTURE.core.md](../ARCHITECTURE/ARCHITECTURE.core.md#content-seed--overlay), [TASKS.md](../../TASKS.md) (G15).

## Офлайн и кэширование

Многоуровневая стратегия офлайн-доступа и кэширования:

### 1. Service Worker (ngsw) — `ngsw-config.json`

- **`app-shell`** (prefetch): `index.html`, JS/CSS-чанки, шрифты, favicon, manifest. Обеспечивает офлайн-запуск приложения.
- **`content-seed`** (prefetch): все `/data/**/*.json` (manifest + фикстуры). Кэш-first: после первой установки контент отдаётся из кэша.
- **`hanzi-stroke-data`** (lazy): `/assets/hanzi/**/*.json` (449 файлов). Ленивая загрузка — кэшируются только реально использованные иероглифы.
- **`api`** (dataGroup, freshness): `/api/**` — network-first с фолбэком на кэш при таймауте (10s) или офлайне; TTL 6 часов, max 100 записей.

Включён только в production-сборке (`provideServiceWorker('ngsw-worker.js', { enabled: environment.production })`).

### 2. IndexedDB — `shared/storage/indexed-db.service.ts`

- **Снапшот seed-контента** (`content-seed.idb.ts`): нормализованные сценарии/курсы/карточки + версия manifest. `ContentSeedRepository.preload()`:
  1. Читает снапшот из IndexedDB параллельно с запросом manifest;
  2. Если версия совпадает — гидратирует in-memory кэш без загрузки фикстур (быстрый старт);
  3. Если manifest недоступен (офлайн) — использует устаревший снапшот;
  4. После сетевой загрузки персистит новый снапшот (best-effort).
- **Очередь офлайн-мутаций** (`shared/sync/sync-queue.service.ts`): запись операций `{ id, kind, payload, createdAt, attempts }`; авто-воспроизведение при возврате сети; отбрасывание после `MAX_SYNC_ATTEMPTS = 3` неудач.

### 3. Очередь мутаций (write-behind sync)

- `SyncQueueService` — общая очередь (enqueue/flush/pendingCount).
- `SyncQueueBootstrap` (`app/sync/`) — регистрирует исполнителей для `card.*`, `scenario.*`, `course.*` операций через API-сервисы.
- `CardEditorStore` — при офлайн/сетевой ошибке мутации ставятся в очередь и применяются локально (оптимистично).

### 4. Обработка ошибок сети

- `offlineInterceptor` — fail-fast для `/api/**` при `navigator.onLine === false`.
- `retryInterceptor` — экспоненциальный backoff (250ms × 2ⁿ, max 2) для идемпотентных GET.
- `timeoutInterceptor` — таймаут 15s с классификацией `kind: 'timeout'`.

## Паттерн стора (Signal API)

Единый паттерн управления состоянием для фич:

1. **Тип состояния** — в `models/<store-name>.ts` (например, `CourseCatalogState` + `initialState`).
2. **Стор** — в `services/<store-name>.store.ts`, обычно `@Injectable({ providedIn: 'root' })` (исключение: `CardEditorStore` предоставляется на уровне компонента/dialoga).
3. **Внутреннее состояние** — `#state = signal<State>({ ...initialState })`.
4. **Селекторы** — `get x(): Signal<T> { return computed(() => this.#state().x); }`.
5. **Мутации** — `setX(value)` через `this.#state.update(...)`; батч-инициализация — `initializeFromPreferences(...)`.
6. **Один стор = одна ответственность**. Пример: `CourseCatalogStore` (каталог) + `DraftsStore` (черновики — объединённый стор для вкладки «Курсы» и настроек) вместо единого god-store.

### Асинхронные состояния (RemoteData)

Для API-bound состояния используется `AsyncState<T>` из `shared/types/async-state.types.ts`:

- `createAsyncState(data)` — начальное состояние;
- `setAsyncLoading / setAsyncSuccess / setAsyncError` — переходы;
- `runAsyncState(state, task, fallback)` — обёртка над Promise: loading → success/error с классификацией ошибки через `getApiErrorMessage`.

Конвенции UI-состояний:

- **loading** — спиннер/скелетон;
- **error** — сообщение + возможность повтора (retry = повторный вызов `load()`);
- **empty** — отдельное состояние «данных нет» (пустой список ≠ ошибке).

## Производительность и бюджеты

Бюджеты сборки заданы в `angular.json` (production) и проверяются на каждом `build:prod` (в CI — шаг «Production build»):

| Тип бюджета         | Warning | Error  | Текущее значение                   |
| ------------------- | ------- | ------ | ---------------------------------- |
| `initial`           | 800 kB  | 1.2 MB | ~784 kB (raw) / ~250 kB (transfer) |
| `bundle`            | 500 kB  | 1 MB   | ~173 kB (максимальный чанк)        |
| `all`               | 3.5 MB  | 4.5 MB | ~2.9 MB (все JS)                   |
| `anyComponentStyle` | 5 kB    | 8 kB   | до ~4.4 kB                         |

Стратегия:

- **Роуты ленивые** (`loadComponent`) — страницы грузятся по требованию; в initial попадают только общие зависимости (Angular, Material, RxJS).
- **Тяжёлые библиотеки** (`jspdf`, `canvg`, `html2canvas`) — в ленивых чанках (экспорт PDF), не в initial.
- **Контент** (hanzi-данные, фикстуры) — статические ассеты, кэшируются ngsw; не входят в JS-бюджеты.
- **Контроль роста**: превышение `maximumError` ломает сборку; `maximumWarning` — сигнал для ревью.

## Локализация (бэклог)

- `@angular/localize`, файлы `src/locale/messages.LANG.ts`.
- Фича `features/locale/` — переключение языка.
- Языки: EN, ZH.

## Связанные документы

- [INDEX.md](../INDEX.md) — оглавление документации
- [BUSINESS.md](./BUSINESS.md) — бизнес-идеи и продуктовое видение
- [DOMAIN.md](./DOMAIN.md) — доменная модель, типы, конструктор сценариев
- [CARD-CATALOG.md](../COMMON/CARD-CATALOG.md) — индекс карточек, поиск, пагинация
- [TASKS.md](../../TASKS.md) — чеклист реализации
- [README.md](../../README.md) — обзор и быстрый старт
- [GIT-RULES.md](../PROCESS/GIT-RULES.md) — Git-процесс
