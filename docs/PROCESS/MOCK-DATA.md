# Seed-данные и mock-интерсепторы

Приложение может работать без бэкенда в двух режимах:

- **Seed-контент** — системные курсы в `public/data/export/*.linguacode-course.json`, перечисленные в `public/data/content-manifest.json` (поле `courseFiles`); загружаются `ContentSeedRepository` и кэшируются в IndexedDB.
- **Mock-интерсепторы** — HTTP-ответы для `/api/**` при включённых флагах `use*ApiMock`; данные берутся из seed и пользовательского overlay (`localStorage` + IndexedDB).

## Включение mock-интерсепторов

В `src/environments/environment.ts` установите нужные флажки (по умолчанию все `false`):

```typescript
export const environment: Environment = {
  production: false,
  apiUrl: '/api',
  apiVersion: 'v1',
  authEnabled: false,
  useCardsApiMock: true,
  useScenariosApiMock: true,
  useCoursesApiMock: true,
  useProgramsApiMock: true,
  useLessonsApiMock: true,
  useScormMock: true,
  useLanguagePairsApiMock: true,
  useAuthApiMock: true,
  useReferenceSettingsApiMock: true,
};
```

| Флаг                          | Что мокает                                                           | Интерсептор                           |
| ----------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| `useCardsApiMock`             | `/cards/search`, `/cards/:id`, `/cards/batch`, `/cards/difficulties` | `cardsApiMockInterceptor`             |
| `useScenariosApiMock`         | `/scenarios/search`, `/scenarios/:id`, CRUD                          | `scenariosApiMockInterceptor`         |
| `useCoursesApiMock`           | `/courses/search`, `/courses/:id`, CRUD                              | `coursesApiMockInterceptor`           |
| `useProgramsApiMock`          | `/programs/**`                                                       | `programsApiMockInterceptor`          |
| `useLessonsApiMock`           | `/lessons/**`                                                        | `lessonsApiMockInterceptor`           |
| `useScormMock`                | SCORM-экспорт                                                        | `scormExportMockInterceptor`          |
| `useLanguagePairsApiMock`     | `/language-pairs/**`                                                 | `language-pairs-api.mock.interceptor` |
| `useAuthApiMock`              | `/auth/**`                                                           | auth mock interceptor                 |
| `useReferenceSettingsApiMock` | справочники и настройки                                              | `reference-settings.mock.interceptor` |

Все интерсепторы подключаются через `provideApiHttp()` в `app/app/app.config.ts` и перехватывают только запросы к `environment.apiUrl` (`/api`). Запросы к статическим ассетам (`/data`, `/assets`) идут напрямую через `HttpClient`.

### Справочники: backend vs mock

В production значения справочников (`/cards/kinds`, `/cards/difficulties`, `/content-languages`, `/cards/tags`) загружаются с бэкенда. Frontend-константы для справочников допустимы только в mock-слое (`entities/*/api/mock/`) и используются исключительно при включённых `useXxxApiMock`. Production-код не подставляет локальные списки вместо ответа API — это гарантирует, что UI отражает реальные данные таблиц бэкенда (например, `content_difficulty_levels`).

Это же правило распространяется на каскад иерархии контента:

| Поле             | Таблица               | Источник в production                     |
| ---------------- | --------------------- | ----------------------------------------- |
| Языковая пара    | `language_pairs`      | `GET /language-pairs`                     |
| Привязка к курсу | `education_courses`   | `GET /courses/search` с `languagePairIds` |
| Программа        | `education_programs`  | `GET /programs/by-course/{courseId}`      |
| Урок             | `education_lessons`   | `GET /lessons/by-program/{programId}`     |
| Сценарий         | `education_scenarios` | `GET /scenarios/by-lesson/{lessonId}`     |

Диалоги авторинга обязаны использовать `ContentHierarchyService` / `ContentHierarchySelectorComponent`; статические массивы курсов, программ, уроков и сценариев в production-коде запрещены. `DEFAULT_LANGUAGE_PAIR` и подобные `DEFAULT_*` — только fallback нормализации, не источник опций. Подробности: [ARCHITECTURE.content-hierarchy.md](../ARCHITECTURE/ARCHITECTURE.content-hierarchy.md).

## Структура данных

```
public/data/
├── content-manifest.json          ← version + courseFiles[]
└── export/
    └── v4/                        ← CourseBundle v4 для системных курсов
        ├── course-course.cpp-complete.json
        ├── course-course.demo-card-kinds.json
        ├── course-course.ru-perl-interview.json
        └── course-course.zh-radicals-214.json

scripts/fixtures/v2/               ← legacy v2-источники (не отдаются приложению)
├── course-cpp-complete.linguacode-course.json
├── course-demo-card-kinds.linguacode-course.json
├── course-ru-perl-interview.linguacode-course.json
├── course-zh-a1.linguacode-course.json
├── course-zh-conversation.linguacode-course.json
└── course-zh-radicals-214.linguacode-course.json
```

### content-manifest.json

```json
{
  "version": 43,
  "courseFiles": [
    "/export/v4/course-course.cpp-complete.json",
    "/export/v4/course-course.demo-card-kinds.json",
    "/export/v4/course-course.ru-perl-interview.json",
    "/export/v4/course-course.zh-radicals-214.json"
  ]
}
```

Манифест — единственный источник правды о том, какие CourseBundle-файлы загрузить при старте. Отдельных `cardFiles` / `scenarioFiles` больше нет: карточки, сценарии, уроки и программы вложены в CourseBundle v4.

### Seed-пайплайн

1. Legacy v2-файлы лежат в `scripts/fixtures/v2/` и **не** попадают в `public/`, поэтому service worker (`/data/**/*.json`) их не префетчит.
2. `npm run export:content-seed` запускает [`scripts/v2-to-v4.mjs`](../../scripts/v2-to-v4.mjs:1): собирает 4 v4-файла, восстанавливает `course.authoring`, выставляет `sourceAuthor.login = "system"`, исправляет контентные несоответствия и не переносит ложные `externalReferences`.
3. [`scripts/export-content-seed.mjs`](../../scripts/export-content-seed.mjs:1) проверяет наличие 4 файлов и увеличивает `version` в `public/data/content-manifest.json`.
4. После пересборки карту старых ID можно обновить скриптом `node scripts/generate-legacy-seed-id-map.mjs`.

### Детерминированные ID и миграция

При импорте v4 seed-ID не случайны: курс получает `course.slug`, остальные узлы — `<slug>-<ref с '/' → '-'>` (та же схема, что в CLI-импорте). Фабрика — [`createDeterministicV4IdFactory`](../../src/app/entities/course/utils/course-bundle-v4-import.ts:98), она передаётся из [`normalizeExportCourseCatalog`](../../src/app/entities/course/utils/course-catalog-state.ts:484).

Одноразовая миграция старых v2-ID выполняется в [`legacy-seed-id-migration.ts`](../../src/app/entities/content-seed/legacy-seed-id-migration.ts:60) после `ContentSeedRepository.preload()`:

- `learning-results` — поля `cardId`, `scenarioId`, `lessonId`, `courseId`;
- overlay — ключи и `id` сущностей, `cardIndexMeta`, `deletedSystemIds`;
- `lingua-code.user` — `activeCourseId`, `activeProgramId`, `lastLessonId`, `lastScenarioId`.

Карточки сопоставляются по `card.slug` (в v2 он совпадал с ID), остальные сущности — по [`LEGACY_SEED_ID_MAP`](../../src/app/entities/content-seed/legacy-seed-id-map.ts:10). Флаг выполнения — `lingua-code.legacy-seed-id-migration` (`v4-1`).

### Формат fixture-файлов (legacy)

> Разделы ниже описывают старые fixture-форматы `cards/*.json`, `scenarios/*.json`, `courses/*.json`. Текущий `ContentSeedRepository` их не читает; актуальный контракт — [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md).

**cards/\*.json** — массив карточек:

```json
{
  "cards": [
    {
      "id": "card-001",
      "title": "Выбор перевода",
      "kind": "select",
      "promptKnown": "Как будет «стол»?",
      "optionsLearning": ["mesa", "silla", "suelo", "techo"],
      "correctIndex": 0
    }
  ]
}
```

**scenarios/\*.json** — массив сценариев:

```json
{
  "scenarios": [
    {
      "id": "scenario-001",
      "title": "Базовые существительные",
      "description": "Учим первые слова",
      "authorId": "system",
      "cardSource": {
        "mode": "fixed",
        "cardIds": ["card-001", "card-002"]
      },
      "published": true,
      "languagePair": {
        "source": "ru",
        "target": "es"
      }
    }
  ]
}
```

**courses/\*.json** — курсы и уроки:

```json
{
  "courses": [
    {
      "id": "course-001",
      "title": "Мой курс",
      "description": "Описание курса",
      "authorId": "system",
      "languagePair": { "source": "ru", "target": "es" },
      "lessonIds": ["lesson-001"],
      "published": true,
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "lessons": [
    {
      "id": "lesson-001",
      "courseId": "course-001",
      "title": "Урок 1",
      "description": "Первый урок",
      "scenarioIds": ["scenario-001"],
      "prerequisiteLessonIds": [],
      "order": 0,
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  ]
}
```

## Процесс загрузки

```
┌─────────────────────────────────────────────────────────────────┐
│  1. Приложение запускается                                       │
│     environment.ts → useXxxApiMock = true                       │
│     provideApiHttp() → регистрирует 3 mock-интерсептора         │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  2. ContentSeedRepository.preload()                              │
│     • GET /data/content-manifest.json                           │
│     • Параллельно:                                             │
│       - GET /data/cards/*.json → setCardSeedCache()             │
│       - GET /data/scenarios/*.json → setScenarioSeedCache()     │
│       - GET /data/courses/*.json → setCourseSeedCache()         │
│     • Данные кешируются в памяти (content-seed.cache.ts)        │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  3. Mock-обработчики (Catalog Handlers)                          │
│                                                                    │
│  CardsCatalogMockHandler                                         │
│  ┌──────────────────────────────────────────────────────┐        │
│  │ ensureData():                                        │        │
│  │   1. CardRepository.ensureLoaded() → merge seed     │        │
│  │      + user-content overlay (localStorage)           │        │
│  │   2. card-index-meta загружается из localStorage      │        │
│  │   3. buildCardIndex() → индекс для поиска            │        │
│  └──────────────────────────────────────────────────────┘        │
│                                                                    │
│  ScenariosCatalogMockHandler                                       │
│  ┌──────────────────────────────────────────────────────┐        │
│  │ ensureData():                                        │        │
│  │   1. ContentSeedRepository.preload()                  │        │
│  │   2. loadScenariosFromStorage() → слияние seed       │        │
│  │      + overlay (localStorage)                        │        │
│  └──────────────────────────────────────────────────────┘        │
│                                                                    │
│  CoursesCatalogMockHandler                                         │
│  ┌──────────────────────────────────────────────────────┐        │
│  │ ensureData():                                        │        │
│  │   1. ContentSeedRepository.preload()                  │        │
│  │   2. loadCourseCatalogFromStorage() → слияние seed    │        │
│  │      + overlay (localStorage)                        │        │
│  └──────────────────────────────────────────────────────┘        │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  4. Mock-интерсепторы                                            │
│                                                                    │
│  cardsApiMockInterceptor:                                        │
│  • GET /api/cards/difficulties → CARD_DIFFICULTY_MOCK_OPTIONS   │
│  • GET /api/cards/search → handler.search(criteria)             │
│  • GET /api/cards/:id → handler.getById(id)                     │
│  • POST /api/cards/batch → handler.getByIds(ids)                │
│                                                                    │
│  scenariosApiMockInterceptor:                                    │
│  • GET /api/scenarios/search → handler.search(criteria)         │
│  • GET /api/scenarios/:id → handler.getById(id)                 │
│  • GET /api/scenarios/by-card/:id → handler.findUsingCard(id)   │
│  • POST /api/scenarios → handler.create(payload)                │
│  • PUT /api/scenarios/:id → handler.update(id, payload)         │
│  • DELETE /api/scenarios/:id → handler.delete(id)               │
│                                                                    │
│  coursesApiMockInterceptor:                                      │
│  • GET /api/courses/search → handler.search(criteria)           │
│  • GET /api/courses/:id → handler.getById(id)                   │
│  • GET /api/courses/by-scenario/:id → handler.findUsingScenario │
│  • POST /api/courses → handler.create(payload)                  │
│  • PUT /api/courses/:id → handler.update(id, payload)           │
│  • DELETE /api/courses/:id → handler.delete(id)                 │
└─────────────────────────────────────────────────────────────────┘
```

## Слияние seed + пользовательские данные

Каждый mock-обработчик объединяет два источника:

```
Seed (файлы на диске)  +  Overlay (localStorage)  =  Итоговый каталог
```

### Overlay в localStorage

Ключ: `lingua-code.user-content.v1` (`USER_CONTENT_OVERLAY_KEY`)

```json
{
  "version": 1,
  "scenarios": {
    "scenario-user-001": { ... },
    "scenario-001": { "title": "Обновлённый заголовок" }
  },
  "courses": {
    "course-user-001": { ... }
  },
  "cards": {
    "card-001": { "optionsLearning": ["обновлённый вариант"] }
  },
  "deletedSystemIds": {
    "scenarios": ["scenario-удалённый"],
    "courses": ["course-удалённый"],
    "cards": ["card-удалённый"]
  }
}
```

### Правила слияния

| Источник                   | Поведение                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| **Seed (файлы)**           | Базовая версия данных. Не изменяется при работе приложения.                                    |
| **Overlay (localStorage)** | Переопределяет seed. Содержит полные объекты для новых данных или patch-объекты для изменений. |
| **deletedSystemIds**       | ID системных объектов, удалённых пользователем. Эти объекты не появляются из seed.             |

### Алгоритм для каждой сущности

1. **Объект из seed без изменений** → возвращается как есть.
2. **Объект из seed с patch в overlay** → patch применяется к seed-версии.
3. **Объект из seed с полным объектом в overlay** → overlay полностью заменяет seed.
4. **Новый объект (только в overlay)** → добавляется в каталог.
5. **Удалённый объект (ID в deletedSystemIds)** → исключается из каталога.

## Сохранение изменений

Когда пользователь создаёт, обновляет или удаляет сущность через моки:

```
User Action (CRUD)
    │
    ▼
Mock Handler (create/update/delete)
    │
    ▼
Получение seed из ContentSeedRepository
    │
    ▼
Слияние: seed + overlay → resolved
    │
    ▼
computeXxxOverlay(resolved, seed, previous)
    │  → вычисляет diff
    │  → определяет deletedSystemIds
    │
    ▼
writeUserContentOverlay(overlay)
    │  → localStorage.setItem()
    │
    ▼
Перезапрос данных (UI обновляется)
```

### Функции вычисления overlay

| Сущность | Функция                         | Расположение                       |
| -------- | ------------------------------- | ---------------------------------- |
| Карточки | `computeCardsOverlay()`         | `user-content-overlay.resolver.ts` |
| Сценарии | `computeScenariosOverlay()`     | `user-content-overlay.resolver.ts` |
| Курсы    | `computeCourseCatalogOverlay()` | `user-content-overlay.resolver.ts` |

Каждая функция сравнивает resolved-данные с seed и генерирует минимальный diff.

## Перезагрузка данных

Если нужно перезагрузить данные из файлов (например, после изменения fixture-файлов):

### В коде

```typescript
// Сброс кеша в mock-обработчиках
inject(CardsCatalogMockHandler).resetCache();
inject(ScenariosMockHandler).resetCache();
inject(CoursesMockHandler).resetCache();

// Сброс кеша seed-данных
import { resetContentSeedCache } from 'entities/content-seed/content-seed.cache';
resetContentSeedCache();
```

Последующий запрос к API вызовет повторную загрузку из файлов.

### В браузере

1. Очистить overlay: `localStorage.removeItem('lingua-code.user-content.v1')`.
2. Удалить снапшот seed: DevTools → Application → IndexedDB → база `lingua-code` → store `content-seed` (или удалить базу целиком).
3. Увеличить `version` в `public/data/content-manifest.json`, если изменились CourseBundle-файлы.
4. Перезагрузить страницу — seed загрузится из файлов заново.

## Добавление новых данных

### Шаг 1: Экспортировать CourseBundle v4

Экспортируйте курс из GUI (Проводник контента → «Экспорт») или скриптом `npm run export:course-bundle`. Положите файл в `public/data/export/v4/`:

```
public/data/export/v4/my-course.json
```

Для системных курсов источником служат legacy v2-файлы в `scripts/fixtures/v2/`; после их правки пересоберите seed: `npm run export:content-seed`.

### Шаг 2: Обновить content-manifest.json

```json
{
  "version": 44,
  "courseFiles": [
    "/export/v4/my-course.json"
    // ... остальные
  ]
}
```

Обязательно увеличьте `version` — иначе приложение продолжит использовать старый снапшот IndexedDB.

### Шаг 3: Перезагрузить приложение

При следующей загрузке `ContentSeedRepository` автоматически загрузит новые CourseBundle-файлы.

## Production vs Development

| Окружение                                    | Все `use*ApiMock`                                   |
| -------------------------------------------- | --------------------------------------------------- |
| **Development** (`environment.ts`)           | `false` (включаются вручную для offline-разработки) |
| **Production** (`environment.production.ts`) | `false`                                             |

В production mock-интерсепторы выключены — данные приходят с реального API; системный контент загружается из `public/data/export/` через `ContentSeedRepository`.

## Архитектурные компоненты

| Компонент                      | Расположение                                                   | Роль                              |
| ------------------------------ | -------------------------------------------------------------- | --------------------------------- |
| `ContentSeedRepository`        | `entities/content-seed/content-seed.repository.ts`             | Загрузка CourseBundle из `/data/` |
| `content-seed.cache.ts`        | `entities/content-seed/content-seed.cache.ts`                  | Глобальный кеш seed-данных        |
| `content-seed.idb.ts`          | `entities/content-seed/content-seed.idb.ts`                    | Снапшот seed в IndexedDB          |
| `CardsCatalogMockHandler`      | `entities/card/api/mock/cards-catalog.mock.handler.ts`         | Обработка запросов карточек       |
| `CARD_DIFFICULTY_MOCK_OPTIONS` | `entities/card/api/mock/card-difficulty.mock.ts`               | Mock-справочник уровней сложности |
| `ScenariosCatalogMockHandler`  | `entities/scenario/api/mock/scenarios-catalog.mock.handler.ts` | Обработка запросов сценариев      |
| `CoursesCatalogMockHandler`    | `entities/course/api/mock-catalog.mock.handler.ts`             | Обработка запросов курсов         |
| `cardsApiMockInterceptor`      | `entities/card/api/mock-api.mock.interceptor.ts`               | HTTP-интерсептор карточек         |
| `scenariosApiMockInterceptor`  | `entities/scenario/api/mock-api.mock.interceptor.ts`           | HTTP-интерсептор сценариев        |
| `coursesApiMockInterceptor`    | `entities/course/api/mock-api.mock.interceptor.ts`             | HTTP-интерсептор курсов           |
| `user-content-overlay.*`       | `entities/user/overlay/user-content-overlay.*`                 | Слияние seed + overlay            |
| `provide-api.http.ts`          | `app/api/provide-api.http.ts`                                  | Регистрация интерсепторов         |
