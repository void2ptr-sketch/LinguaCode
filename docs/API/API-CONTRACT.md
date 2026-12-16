# API-контракт LinguaCode

Описание HTTP API приложения. Реализация на стороне фронтенда — API-сервисы (`entities/*/api/`), «серверная» часть в dev-режиме — mock-интерсепторы (`entities/*/api/mock/`). Контракт портов: `entities/*/repository/*.port.ts`.

## Соглашения

| Пункт            | Значение                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Базовый URL      | `buildApiUrl(path)` → `${environment.apiUrl}/${environment.apiVersion}${path}` (`/api/v1/...` в dev) |
| Формат           | JSON                                                                                                 |
| Обёртка ответа   | `ApiResponse<T>` → `{ "data": T }`                                                                   |
| Списочные ответы | `ApiListResponse<T>` → `{ "data": T[], "total": number }` (внутри `data`)                            |
| Ошибки           | HTTP status + тело `{ "message": string, "code"?: string, "details"?: unknown }`                     |
| Аутентификация   | `Authorization: Bearer <accessToken>` (см. `authInterceptor` + `AuthTokenStorage`)                   |

Типы обёрток: [`shared/api/api.types.ts`](../../src/app/shared/api/api.types.ts). URL-хелпер: [`shared/api/api-url.ts`](../../src/app/shared/api/api-url.ts). Версия API задаётся в `environment.apiVersion`.

## Языковые пары (`/language-pairs`)

Реализация: `LanguagePairsApiService` · mock: `language-pairs-api.mock.interceptor` (флаг `environment.useLanguagePairsApiMock`, по умолчанию `false`).

| Метод  | Путь                  | Описание                           |
| ------ | --------------------- | ---------------------------------- |
| GET    | `/language-pairs`     | Список всех доступных языковых пар |
| POST   | `/language-pairs`     | Создание пары (201)                |
| PATCH  | `/language-pairs/:id` | Частичное обновление пары          |
| DELETE | `/language-pairs/:id` | Удаление пары                      |

Ответ: `ApiListResponse<LanguagePairDto>`

```typescript
type LanguagePairDto = {
  id: number;
  knownCode: string;
  learningCode: string;
};
```

> **⚠️ Важно: `language_pairs` — глобальный справочник, НЕ настройки пользователя.**
>
> Таблица `language_pairs` (эндпоинт `/api/v1/language-pairs`) — источник списка **всех доступных** языковых пар для карточек «Зеркальная пара» и вложенных карточек «Языковые пары».
>
> **CRUD справочника** (`POST` / `PATCH` / `DELETE /language-pairs`) выполняет только авторская зона `/tools/language-pairs` (`authorGuard`) через `LanguagePairsApiService.create/update/delete`.
>
> **Пользовательские настройки** (выбранные пары, активная пара) хранятся **исключительно** в таблице `users` (поле `preferences`):
>
> - `activeLanguagePairId` — ID активной пары
> - `learningPairs` — массив `{ known, learning }` выбранных пар
>
> Фронтенд работает с настройками пользователя через `PATCH /api/v1/users/me/preferences` (`UserApiService.patchUserPreferences()`). Learner-профиль `/user` читает справочник read-only.
>
> Ошибка: записывать пользовательские настройки в `language_pairs` или выполнять CRUD справочника вне авторской зоны.

## Иероглифы (`/hanzi/glyph`)

Реализация: `HanziApiService` (`entities/chinese/api/`) · потребитель: `HanziDataService`
(фасад кэша/состояний) · флаг `environment.useHanziApi` (по умолчанию `false`).

Контекст `glyph` отвечает только за штриховые модели. Лексические данные
(`/hanzi/entry/**`) draw-карточками не используются.

| Метод | Путь                    | Описание                                                           |
| ----- | ----------------------- | ------------------------------------------------------------------ |
| GET   | `/hanzi/glyph/{glyph}`  | штрихи/`medians`/`radStrokes` одного глифа                         |
| POST  | `/hanzi/glyph/batch`    | пакет штрихов; тело `{ "glyphs": string[] }` (≤ 100)               |
| GET   | `/hanzi/glyph/manifest` | `glyphs[]` для префетча/оффлайна; `page` 0-based, `pageSize` ≤ 300 |

Ответы — в обёртке `ApiResponse<T>` (`{ "data": T }`).

```typescript
type HanziGlyphMedianDto = readonly (HanziPoint | readonly [number, number])[] | string; // backend сериализует медианы черты как JSON-строку

type HanziGlyphDto = {
  glyph: string;
  kind?: string; // 'stroke-model'
  strokes: readonly string[];
  medians: readonly HanziGlyphMedianDto[];
  radStrokes?: readonly number[] | null;
  strokeCount?: number;
  checksum?: string; // sha256 модели, ключ immutable-кэша
  datasetVersion?: string;
  source?: string; // 'MAKE-ME-A-HANZI' | 'ARPHIC'
  updatedAt?: string;
};

type HanziGlyphBatchResponse = {
  items: Readonly<Record<string, HanziGlyphDto>>; // по значению glyph
  order?: readonly string[];
  missing?: readonly string[];
};

type HanziGlyphManifestDto = {
  datasetVersion?: string;
  datasetChecksum?: string;
  generatedAt?: string;
  count?: number;
  glyphs: readonly { glyph: string; strokeCount?: number; checksum?: string }[];
  page?: number;
  pageSize?: number;
  total?: number;
};
```

Правила:

- `medians` в ответе бэкенда приходят массивом JSON-строк (`["[[483, 736], ...]", ...]`). `toHanziCharacterJson` парсит каждую строку в массив точек; некорректная строка превращается в пустую черту, а не в исключение.
- `GET /hanzi/glyph/{glyph}?v={checksum}` — immutable-кэш (`Cache-Control: max-age=31536000, immutable`), `ETag = checksum`; без `?v` — `max-age=86400, must-revalidate`.
- `404 HANZI_GLYPH_NOT_FOUND` → `HanziDataService` переводит глиф в `missing`; `5xx`/сеть/таймаут (`10s`) → `error`.
- Батч дедуплицируется и чанкуется по 100; порядок результата — `order[]`, отсутствующие — `missing[]`.
- `HanziApiService` не кэширует; кэш и in-flight дедупликация остаются в `HanziDataService`.
- PWA: `dataGroups.hanzi-api` (`/api/v1/hanzi/**`, freshness, `maxAge: 30d`); `assetGroup hanzi-stroke-data` сохраняется как fallback.
- Golden-тесты читают локальные фикстуры через `HANZI_GOLDEN_FIXTURES_BASE_PATH` и от бэкенда не зависят.

## Карточки (`/cards`)

Реализация: `CardsApiService` · порт `CardCatalogPort` · mock `cardsApiMockInterceptor`.

| Метод  | Путь                    | Описание                                  |
| ------ | ----------------------- | ----------------------------------------- |
| GET    | `/cards/search`         | Поиск по критериям + пагинация + facets   |
| GET    | `/cards/:id`            | Карточка по ID/Slug (404 при отсутствии)  |
| POST   | `/cards/batch/retrieve` | Пакетное получение по `{ ids: string[] }` |
| POST   | `/cards`                | Создание карточки (201)                   |
| PUT    | `/cards/:id`            | Обновление карточки                       |
| DELETE | `/cards/:id`            | Удаление карточки                         |

> **Важно:** эндпоинт `GET /cards/:id` принимает **строковый ID** (numeric или slug). Бэкенд сначала пытается распарсить как число (`Long`), при ошибке ищет по slug (`findBySlug`). Это позволяет фронтенду использовать контентные идентификаторы типа `draw-radical-001`.

> **Порядок карточки (`card_order`).** В API `Card.order` / `CardCreateRequest.order` /
> `CardUpdateRequest.order` зарезервированы под позицию карточки внутри сценария.
> Порядок принадлежит связи «сценарий → карточка» (карточка может использоваться
> в нескольких сценариях), поэтому в БД его следует хранить в
> `scenario_cards.card_order`, а не в `cards`. До появления поля фронтенд берёт
> порядок из `cardSource.cardIds` / `Scenario.resolvedCardIds`. См.
> [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md#сортировка-узлов-дерева).

Критерии поиска (`CardSearchCriteria`): `query`, `knownLanguage`, `learningLanguage`,
`languagePairId`, `programId`, `lessonId`, `scenarioId`, `courseId`, `tags`, `difficulty`,
`kinds`, `published`, `scope`, `page` (`page` / `pageSize`), `sort`. Параметры
сериализуются через `buildCardSearchParams`; `scope: 'all'` включает черновики.

| Параметр                                             | Тип                                        | Описание                        |
| ---------------------------------------------------- | ------------------------------------------ | ------------------------------- |
| `query`                                              | string                                     | Поиск по `title`                |
| `knownLanguage` / `learningLanguage`                 | string                                     | ISO-коды языков                 |
| `languagePairId`                                     | number                                     | ID языковой пары                |
| `courseId` / `programId` / `lessonId` / `scenarioId` | number                                     | Фильтр по иерархии              |
| `difficulty`                                         | `beginner\|intermediate\|advanced\|expert` | Сложность (в query — uppercase) |
| `kinds`                                              | string[]                                   | Типы карточек                   |
| `tags`                                               | string[]                                   | Теги                            |
| `published`                                          | boolean                                    | Явный фильтр публикации         |
| `scope`                                              | `mine\|all\|published`                     | Авторский режим                 |
| `page` / `pageSize`                                  | number                                     | Пагинация                       |

### Запись карточки (`CardCreateRequest` / `CardUpdateRequest`)

Реализация: `CardBackendAdapter.toCreatePayload()` / `toUpdatePayload()`.

| Поле                                                 | Create   | Update   | Описание                                                     |
| ---------------------------------------------------- | -------- | -------- | ------------------------------------------------------------ |
| `title`                                              | required | optional | 1–200 символов                                               |
| `kind`                                               | required | optional | Uppercase enum типа карточки                                 |
| `dataJson`                                           | optional | optional | JSON-строка контента                                         |
| `tags`                                               | optional | optional | JSON-строка массива тегов                                    |
| `difficulty`                                         | optional | optional | `BEGINNER/INTERMEDIATE/ADVANCED/EXPERT`                      |
| `requiredTier`                                       | required | optional | `FREE/STARTER/GROWTH/PREMIUM`; на update сохраняется текущий |
| `languagePairId`                                     | optional | optional | ID языковой пары                                             |
| `courseId` / `programId` / `lessonId` / `scenarioId` | optional | optional | Иерархия обучения                                            |
| `order`                                              | optional | optional | Позиция в сценарии (≥ 1)                                     |
| `published`                                          | optional | optional | Публикация                                                   |
| `slug`                                               | optional | optional | Пустой/blank не отправляется — бэкенд генерирует             |
| `authoringIdea`                                      | optional | optional | Markdown-идея карточки; пустая строка очищает значение       |

> `id`, `authorId`, `createdAt`, `updatedAt`, `ideaUpdatedAt` фронтенд не отправляет.
> `ideaUpdatedAt` — серверное поле: клиент только читает его из ответа и сохраняет при экспорте/импорте.

### Справочник тегов карточек (`/cards/tags`)

Реализация: `TagsService`.

| Метод | Путь                       | Описание                           |
| ----- | -------------------------- | ---------------------------------- |
| GET   | `/cards/tags`              | Все уникальные теги                |
| GET   | `/cards/tags/course/:id`   | Теги карточек конкретного курса    |
| GET   | `/cards/tags/program/:id`  | Теги карточек конкретной программы |
| GET   | `/cards/tags/lesson/:id`   | Теги карточек конкретного урока    |
| GET   | `/cards/tags/scenario/:id` | Теги карточек конкретного сценария |

Ответ: `ApiListResponse<ReferenceOptionDto>` — `{ "code": string, "label": string }`.

### Справочник типов карточек (`/cards/kinds`)

Реализация: `CatalogService` (через `CardKindsService`).

| Метод | Путь           | Описание              |
| ----- | -------------- | --------------------- |
| GET   | `/cards/kinds` | Список типов карточек |

Ответ: `ApiListResponse<ReferenceOptionDto>` — только типы карточек (`select`, `memory`, …).

### Справочник сложностей карточек (`/cards/difficulties`)

Реализация: `CatalogService` (через `CardDifficultiesService`).

| Метод | Путь                  | Описание                                                |
| ----- | --------------------- | ------------------------------------------------------- |
| GET   | `/cards/difficulties` | Уровни сложности из таблицы `content_difficulty_levels` |

Ответ: `ApiListResponse<ReferenceOptionDto>` — `{ "code": "beginner", "label": "Начальный уровень" }`.

> **Принцип:** production-значения справочников (типы, сложности, языки, теги) приходят с бэкенда. Frontend-константы для справочников допустимы только в mock-слое (`entities/*/api/mock/`) и используются исключительно при включённых `useXxxApiMock`; production-код не подставляет локальные списки вместо ответа API.

## Сценарии (`/scenarios`)

Реализация: `ScenariosApiService` · порт `ScenarioCatalogPort` · mock `scenariosApiMockInterceptor`.

| Метод  | Путь                           | Описание                           |
| ------ | ------------------------------ | ---------------------------------- |
| GET    | `/scenarios/search`            | Поиск + пагинация                  |
| GET    | `/scenarios/:id`               | Сценарий по ID                     |
| POST   | `/scenarios`                   | Создание сценария (201)            |
| PUT    | `/scenarios/:id`               | Обновление сценария (403 на чужой) |
| DELETE | `/scenarios/:id`               | Удаление сценария                  |
| GET    | `/scenarios/by-card/:cardId`   | Сценарии, использующие карточку    |
| POST   | `/scenarios/:id/cards`         | Добавить карточку в `cardSource`   |
| DELETE | `/scenarios/:id/cards/:cardId` | Удалить карточку из `cardSource`   |
| PATCH  | `/scenarios/:id/cards/:cardId` | Переставить карточку (`{ order }`) |

Привязка карточек реализована через сгенерированный `ScenarioCardsService`
(`scenariosAddCard` / `scenariosRemoveCard` / `scenariosMoveCard`) и обёрнута в
`ScenariosApiService.addCard()` / `removeCard()` / `moveCard()`. Операции атомарные:
бэкенд синхронизирует `scenario.cardSource.cardIds`, `card.scenarioId` и иерархию
(`courseId` / `programId` / `lessonId`), а также нормализует `order` (1-based).
Для сценариев с `cardSource.mode = 'criteria'` операции возвращают `409 Conflict`.

Пейлоад записи: `ScenarioWritePayload` (`title`, `description`, `cardSource`, `published`, `languagePairId?`, `courseId?`, `programId?`, `lessonId?`, `requiredTier?`, `authoringIdea?`).

> **`languagePairId`** — опционально. Numeric ID из `language_pairs.id`. Фронтенд передаёт `languagePairId`; поле `languagePair` (code pair) устарело и не передаётся. Бэкенд разрешает `languagePairId` → `languagePair` через кэш `LanguagePairsApiService`.

### Поля `ScenarioWritePayload`

| Поле                  | Create   | Update   | Описание                                  |
| --------------------- | -------- | -------- | ----------------------------------------- |
| `title`               | required | optional | Название (1–200 символов)                 |
| `scenarioDescription` | optional | optional | Описание (из `description`)               |
| `cardSource`          | required | optional | JSON-строка                               |
| `published`           | optional | optional | Опубликовать                              |
| `courseId`            | optional | optional | ID курса (Long)                           |
| `programId`           | optional | optional | ID программы (Long)                       |
| `lessonId`            | optional | optional | ID урока (Long)                           |
| `languagePairId`      | optional | optional | ID языковой пары (Long)                   |
| `requiredTier`        | required | optional | `FREE` / `STARTER` / `GROWTH` / `PREMIUM` |
| `order`               | optional | optional | Порядок в уроке (≥ 1)                     |
| `authoringIdea`       | optional | optional | Markdown-идея сценария                    |

> **`requiredTier`** — обязательное поле при создании (по умолчанию `FREE`). На update — опционально, по умолчанию сохраняется текущее значение.
> **`ideaUpdatedAt`** — серверное поле: клиент не отправляет его в payload, но читает из ответа и сохраняет при экспорте/импорте.
> **`courseId`**, **`programId`**, **`lessonId`** — опциональные ссылки на иерархию обучения. Бэкенд может игнорировать `courseId` в mapper'е (обрабатывается в service layer).

### Параметры поиска сценариев (`GET /scenarios/search`)

| Параметр           | Тип    | Обязательный | Описание                                          |
| ------------------ | ------ | ------------ | ------------------------------------------------- |
| `query`            | string | Нет          | Текстовый поиск по названию                       |
| `authorId`         | string | Нет          | Фильтр по автору                                  |
| `scope`            | string | Нет          | `mine` / `all` / `published`                      |
| `cardSourceMode`   | string | Нет          | `fixed` / `snapshot` / `criteria`                 |
| `knownLanguage`    | string | Нет          | Язык-источник (ISO-код)                           |
| `learningLanguage` | string | Нет          | Язык-цель (ISO-код)                               |
| `courseId`         | string | Нет          | Фильтр по курсу                                   |
| `lessonId`         | string | Нет          | Фильтр по уроку (backend `search` его игнорирует) |
| `page`             | number | Да           | Номер страницы (0-based)                          |
| `size`             | number | Да           | Размер страницы (Spring-параметр)                 |
| `pageSize`         | number | Нет          | Дублируется для mock-интерсептора                 |

> **Автоинкремент `order`.** Отдельного endpoint'а `max(order)` нет. `ScenariosApiService.getNextOrder()`
> постранично читает `/scenarios/search` (`page` / `size`), берёт максимум `order`
> (`scenario_order` как fallback) и возвращает `max + 1`. Эндпоинт `/scenarios`
> для этого не подходит: он игнорирует `lessonId` и применяет tier-фильтрацию,
> поэтому возвращает только доступные сценарии (часто с `order = 0`).

## Программы (`/programs`)

Реализация: `ProgramsApiService` · порт `ProgramCatalogPort` · mock `programsApiMockInterceptor`.

| Метод  | Путь                                         | Описание                               |
| ------ | -------------------------------------------- | -------------------------------------- |
| GET    | `/programs/search`                           | Поиск + пагинация                      |
| GET    | `/programs/:id`                              | Программа по ID (`ProgramWithLessons`) |
| GET    | `/programs/by-course/:courseId`              | Программы курса (без уроков)           |
| GET    | `/programs/by-course/:courseId/with-lessons` | Программы курса с уроками              |
| POST   | `/programs`                                  | Создание программы (201)               |
| PUT    | `/programs/:id`                              | Обновление программы (403 на чужой)    |
| PATCH  | `/programs/:programId/move`                  | Перенос программы в другой курс        |
| DELETE | `/programs/:id`                              | Удаление программы                     |

Пейлоад записи: `ProgramWritePayload` (`courseId`, `title`, `description`, `lessonIds`, `order`, `requiredTier`, `languagePairId?`, `published?`).
Пейлоад переноса: `ProgramMoveRequest` (`courseId`). Бэкенд сохраняет ID программы, уроки, сценарии, карточки и результаты обучения, а `languagePairId` выводит из целевого курса. Перенос в курс другой языковой пары возвращает `409 Conflict`.

### Поля `ProgramWritePayload`

| Поле                 | Create   | Update   | Описание                                                                                       |
| -------------------- | -------- | -------- | ---------------------------------------------------------------------------------------------- |
| `title`              | required | optional | Название (1–200 символов)                                                                      |
| `programDescription` | optional | optional | Описание для каталога (из `description`)                                                       |
| `courseId`           | required | —        | ID родительского курса (BIGINT); для смены курса используйте `PATCH /programs/:programId/move` |
| `requiredTier`       | required | required | `FREE` / `STARTER` / `GROWTH` / `PREMIUM`                                                      |
| `order`              | optional | optional | Порядок в курсе (по умолчанию 0)                                                               |
| `languagePairId`     | optional | optional | Пара языков (извлекается из курса)                                                             |
| `published`          | —        | optional | Опубликовать (только update)                                                                   |

> **`requiredTier`** — обязательное поле. Без него бэкенд возвращает 400 Bad Request.
> **`languagePairId`** — опционально. Фронтенд извлекает из `Course` при создании.
> **`lessonIds`** — не передаётся в payload (управляется через lesson-builder). При create бэкенд создаёт пустой массив.
> **`authorId`** — не передаётся, бэкенд подставляет из токена.
> **`ownerId`** — не передаётся, бэкенд подставляет из токена (аналогично `authorId`).

## Уроки (`/lessons`)

Реализация: `LessonsApiService` · порт `LessonsCatalogPort` · mock `lessonsApiMockInterceptor`.

| Метод  | Путь                             | Описание                                   |
| ------ | -------------------------------- | ------------------------------------------ |
| GET    | `/lessons/:id`                   | Урок по ID                                 |
| GET    | `/lessons/by-program/:programId` | Уроки программы (сортировка по `order`)    |
| GET    | `/lessons/by-course/:courseId`   | Уроки курса (сортировка по `order`)        |
| POST   | `/lessons`                       | Создание урока (201)                       |
| PUT    | `/lessons/:id`                   | Обновление урока                           |
| PATCH  | `/lessons/:lessonId/move`        | Перенос урока в другой трек                |
| DELETE | `/lessons/:id`                   | Удаление урока (каскад на cards/scenarios) |

Пейлоад создания: `LessonCreatePayload` (`programId`, `title`, `description`, `order`, `prerequisiteLessonIds`, `languagePairId?`, `courseId?`, `authoringIdea?`).
Пейлоад обновления: `LessonUpdatePayload` (`title`, `description`, `order`, `prerequisiteLessonIds`, `languagePairId?`, `courseId?`, `authoringIdea?`).
Пейлоад переноса: `LessonMoveRequest` (`programId`). Бэкенд сохраняет ID урока, сценарии и пререквизиты, а `courseId` / `languagePairId` выводит из целевого трека.

### Поля `LessonCreatePayload`

| Поле                    | Тип      | Описание                                    |
| ----------------------- | -------- | ------------------------------------------- |
| `programId`             | string   | ID программы (обязательное)                 |
| `title`                 | string   | Название (1–200 символов)                   |
| `description`           | string   | Описание урока                              |
| `order`                 | number   | Порядок в программе (> 0)                   |
| `prerequisiteLessonIds` | string[] | JSON-массив ID пререквизитов (опционально)  |
| `languagePairId`        | number   | ID языковой пары (извлекается из программы) |
| `courseId`              | string   | ID курса (извлекается из программы)         |
| `authoringIdea`         | string   | Markdown-идея урока (опционально)           |

### Поля `LessonUpdatePayload`

| Поле                    | Тип      | Описание                                   |
| ----------------------- | -------- | ------------------------------------------ |
| `title`                 | string   | Название (1–200 символов)                  |
| `description`           | string   | Описание урока                             |
| `order`                 | number   | Порядок в программе (> 0)                  |
| `prerequisiteLessonIds` | string[] | JSON-массив ID пререквизитов (опционально) |
| `languagePairId`        | number   | ID языковой пары (опционально)             |
| `courseId`              | string   | ID курса (опционально)                     |
| `authoringIdea`         | string   | Markdown-идея урока (опционально)          |

> **`prerequisiteLessonIds`** — строка (JSON), а не массив. Фронтенд сериализует/десериализует через `stringifyPrerequisiteLessonIds` / `parsePrerequisiteLessonIds`.
> **`ideaUpdatedAt`** — серверное поле: клиент не отправляет его в payload, но читает из ответа и сохраняет при экспорте/импорте.
> **`programId`** — не передаётся в update-пейлоаде; для переноса используется `PATCH /lessons/:lessonId/move`.
> **`scenarioIds`** — не передаётся в payload (управляется через scenario-builder).
> **`languagePairId`** и **`courseId`** — наследуются из родительской программы при создании; на update — опционально, по умолчанию сохраняется текущее значение.

## Курсы (`/courses`)

Реализация: `CoursesApiService` · порт `CourseCatalogPort` · mock `coursesApiMockInterceptor`.

| Метод | Путь              | Описание                             |
| ----- | ----------------- | ------------------------------------ |
| GET   | `/courses/search` | Поиск + пагинация                    |
| GET   | `/courses/:id`    | Курс с уроками (`CourseWithLessons`) |

### Параметры поиска (`GET /courses/search`)

| Параметр           | Тип    | Описание                                         |
| ------------------ | ------ | ------------------------------------------------ |
| `page`             | number | Номер страницы (0-based)                         |
| `pageSize`         | number | Размер страницы                                  |
| `query`            | string | Свободный текстовый запрос                       |
| `authorId`         | string | Фильтр по ID автора                              |
| `scope`            | string | Область: `mine` / `all` / `published`            |
| `knownLanguage`    | string | Фильтр по известному языку (ContentLanguage код) |
| `learningLanguage` | string | Фильтр по изучаемому языку (ContentLanguage код) |
| `languagePairIds`  | number | Массив ID языковых пар (множественный)           |

> **`knownLanguage`** / **`learningLanguage`** — коды языков из `ContentLanguage` (например, `ru`, `en`, `zh`). Фронтенд передаёт эти параметры через `activeLanguagePairCriteria()` для фильтрации курсов по языковой паре пользователя. Бэкенд должен поддерживать фильтрацию по этим параметрам.
> | GET | `/courses/:id/journey` | Курс с программами и уроками для карты |
> | GET | `/courses/:id/bundle` | Экспорт-пакет (`CourseExportBundle`) |
> | GET | `/courses/by-scenario/:scenarioId` | Курсы, использующие сценарий |
> | GET | `/courses/scorm/export/courses/:id` | Экспорт в SCORM/xAPI (`ScormExportBundle`) |
> | POST | `/courses` | Создание курса (201) |
> | PUT | `/courses/:id` | Обновление курса (403 на чужой) |
> | DELETE | `/courses/:id` | Удаление курса |

Пейлоад записи: `CourseWritePayload` (`title`, `description`, `published`, `languagePairId?`, `languagePair?`, `programs[]`, `authoring?`, `practiceSettings?`, `requiredTier?`, `slug?`).
На бэкенд отправляется: `courseDescription` (из `description`), `authorId` (из UserStore).
`requiredTier` отправляется как есть; `slug` отправляется только если не пустая строка (бэкенд автогенерирует из `title`).

> **`languagePairId`** — опционально. Numeric ID из `language_pairs.id`. Фронтенд передаёт `languagePairId` и (для обратной совместимости) `languagePair` (code pair). Бэкенд предпочитает `languagePairId`.

### Экспортный бандл курса (`GET /courses/:id/bundle`)

Ответ — `CourseExportResponse`: `courses[]`, `programs[]`, `lessons[]`, `scenarios[]`, `cards[]` и `warnings[]`.

| Поле                       | Тип                             | Описание                                                                           |
| -------------------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| `courses[].languagePairId` | `number \| null`                | Numeric FK; сохраняется для обратной совместимости                                 |
| `courses[].languagePair`   | `{ known?, learning? } \| null` | Коды языков, разрешённые из `language_pairs`; `null`/нет поля, если пара не задана |
| `warnings[].code`          | `string`                        | Машиночитаемый код, например `COURSE_LANGUAGE_PAIR_MISSING`                        |
| `warnings[].courseId`      | `number`                        | ID курса, к которому относится предупреждение                                      |

> **`languagePair` в бандле — источник истины для v4-экспорта.** Фронтенд не подставляет дефолт `ru/en`: `CoursesApiService.getBundle()` нормализует курсы (пара из бандла → резолв по `languagePairId` через `/language-pairs` → отсутствие), а `transformToV4` при отсутствии/неполной паре прерывает экспорт с ошибкой. `warnings` пробрасываются в `CourseExportBundle` и показываются в UI экспорта.

### Настройки практики (`practiceSettings`)

```typescript
type CoursePracticeSettings = {
  mode: 'guided' | 'open';
  requireLessonForScenarios?: boolean;
  enforceLessonPrerequisites?: boolean;
  allowDifficultyFilter?: boolean;
};
```

- `mode` — режим навигации: `guided` (линейный) или `open` (свободный выбор сценариев)
- `requireLessonForScenarios` — обязательный выбор урока для доступа к сценариям
- `enforceLessonPrerequisites` — принудительные предусловия уроков
- `allowDifficultyFilter` — фильтр по сложности (beginner/intermediate/advanced)
- Хранится как JSONB в бэкенде
- Фронтенд автоматически парсит JSONB-строку в объект при получении от API

### Экспорт-пакет (`CourseExportBundle`)

Используется инструментами автора (экспорт в CourseBundle JSON, PDF):

```typescript
type CourseExportBundle = {
  courses: readonly Course[]; // курсы (seed + overlay)
  programs: readonly Program[]; // программы (seed + overlay)
  lessons: readonly Lesson[]; // уроки (seed + overlay)
  scenarios: readonly Scenario[]; // все сценарии
  cards: readonly Card[]; // все карточки
  cardIndexMeta?: Record<string, CardIndexMetaOverride>; // метаданные индекса (опционально)
};
```

> **Примечание:** `cardIndexMeta` может быть пустым или отсутствовать в ответе бэкенда — фронтенд обрабатывает это как `{}`. Утилитарный слой (`collectCourseBundle`) преобразует flat-массивы во вложенную структуру v2 для экспорта.

### Экспорт в SCORM/xAPI (`ScormExportBundle`)

Используется для интеграции с корпоративными системами обучения (LMS: Moodle, SCORM Cloud). Полная иерархия `Course → Program → Lesson → Scenario → Card`.

Реализация: `ScormExportService` (backend) · mock `scormExportMockInterceptor` · типы `scorm-export.types.ts`.

| Параметр | Значение              | Описание                                                    |
| -------- | --------------------- | ----------------------------------------------------------- |
| `format` | `json` (по умолчанию) | `json` — JSON-объект, `zip` — ZIP-архив с `imsmanifest.xml` |

Ответ: `ScormExportBundle`:

```typescript
type ScormExportBundle = {
  format: 'linguacode-scorm-export';
  version: number;
  exportedAt: string;
  manifest: ScormManifest; // SCORM organization hierarchy
  courses: readonly Course[];
  programs: readonly Program[];
  lessons: readonly Lesson[];
  scenarios: readonly Scenario[];
  cards: readonly Card[];
  xapiStatements: readonly XapiStatement[];
};
```

`ScormManifest` описывает иерархию SCORM 2004:

```typescript
type ScormManifest = {
  identifier: string;
  title: string;
  description: string;
  organizations: readonly ScormOrganization[];
};

type ScormOrganization = {
  identifier: string;
  title: string;
  description: string;
  default: boolean;
  order: number;
  items: readonly ScormLessonItem[];
};

type ScormLessonItem = {
  identifier: string;
  title: string;
  description: string;
  order: number;
  resources: readonly ScormResource[];
};

type ScormResource = {
  identifier: string;
  type: 'card' | 'scenario' | 'lesson';
  href: string;
  title: string;
};
```

xAPI statements для аналитики:

```typescript
type XapiStatement = {
  id: string;
  actor: XapiActor;
  verb: XapiVerb;
  object: XapiObject;
  timestamp: string;
  context: XapiContext;
};
```

> **Важно:** mock-данные хранятся в `public/data/export/<courseId>-scorm.json`; флаг `useScormMock` в `environment` включает/отключает mock-интерсептор.

## Контент: импорт и права (`/content`)

Реализация: сгенерированные `ContentImportService`, `ContentAccessService`, `ContentAclService`, `ContentVisibilityService` (`src/app/shared/api/generated/`). Фасад импорта — `ContentImportApiService`; оркестрация — `ImportService` (`shared/export/services/`). Модели — `src/app/shared/api/generated/models/`.

### Импорт CourseBundle v4 (`POST /content/import`)

| Метод | Путь              | Описание                                | Успех                  |
| ----- | ----------------- | --------------------------------------- | ---------------------- |
| POST  | `/content/import` | Атомарный импорт пакета CourseBundle v4 | `201`, dry-run — `200` |

Тело — **плоский** `ContentImportRequest`, а не вложенное v4-дерево. Клиент разворачивает дерево адаптером [`buildContentImportRequest`](../../src/app/shared/export/formats/json/content-import-adapter.ts:103).

```typescript
type ContentImportRequest = {
  formatVersion: 4; // обязателен, поддерживается только 4
  dryRun?: boolean; // true — валидация и план без записи
  mode?: 'attach'; // единственный поддерживаемый режим
  criteriaPolicy?: string; // политика criteria-сценариев с карточками
  target?: ContentImportTargetDto; // обязателен для attach (кроме course)
  root: { type: string; key?: string; detached?: boolean };
  author?: { login?: string }; // не резолвится в пользователя
  courses?: CourseImportNodeDto[]; // максимум один
  programs?: ProgramImportNodeDto[];
  lessons?: LessonImportNodeDto[];
  scenarios?: ScenarioImportNodeDto[];
  cards?: CardImportNodeDto[];
  detachedCards?: JsonNode[]; // никогда не импортируются
};
```

Узлы связаны file-local ключами `key` / `parentKey` (это `ref` v4-дерева), `order` — 0-based индекс внутри родителя. Для `program`/`lesson`/`scenario`/`card` предки из файла не импортируются: backend привязывает корень к `target`.

**Target (`ContentImportTargetDto`)** — две эквивалентные формы:

| Форма    | Поля                                                      |
| -------- | --------------------------------------------------------- |
| plan     | `{ type, id }`                                            |
| contract | `{ kind, courseId?, programId?, lessonId?, scenarioId? }` |

`type`/`kind` — `COURSE` / `PROGRAM` / `LESSON` / `SCENARIO`. **`CARD` как target запрещён**: карточка прикрепляется к родительскому сценарию (`{ type: 'SCENARIO', id: scenarioId }`).

Правила target по кнопке `file_upload`:

| Кнопка в Проводнике | `root.type` | `target`                               | `mode`                |
| ------------------- | ----------- | -------------------------------------- | --------------------- |
| Курс                | `COURSE`    | —                                      | создание нового курса |
| Программа           | `PROGRAM`   | `{ type: 'COURSE', id: courseId }`     | `attach`              |
| Урок                | `LESSON`    | `{ type: 'PROGRAM', id: programId }`   | `attach`              |
| Сценарий            | `SCENARIO`  | `{ type: 'LESSON', id: lessonId }`     | `attach`              |
| Карточка            | `CARD`      | `{ type: 'SCENARIO', id: scenarioId }` | `attach`              |

**Ответ `ContentImportResponse`:**

```typescript
type ContentImportResponse = {
  rootId?: number;
  rootType?: string;
  version?: number;
  dryRun?: boolean;
  created?: {
    course?: CreatedNode;
    programs?: CreatedNode[];
    lessons?: CreatedNode[];
    scenarios?: CreatedNode[];
    cards?: CreatedNode[];
  };
  warnings?: { code?: string; path?: string; message?: string; nodeKey?: string }[];
  stats?: {
    courses?: number;
    programs?: number;
    lessons?: number;
    scenarios?: number;
    cards?: number;
    totalNodes?: number;
    detachedSkipped?: number;
    detachedCardsSkipped?: number;
    warningsCount?: number;
  };
};
```

`CreatedNode` = `{ key?, type?, id?, slug?, parentId?, order? }`.

**HTTP-коды:**

| Код   | Значение                                        |
| ----- | ----------------------------------------------- |
| `201` | Пакет импортирован                              |
| `200` | dry-run или detached-пакет (ничего не записано) |
| `400` | Невалидный bundle                               |
| `401` | Требуется авторизация                           |
| `403` | Нет `CREATE_CHILD` на родителе                  |
| `404` | Target или пользователь не найден               |
| `413` | Payload слишком большой                         |
| `422` | `criteriaPolicy` отклонена backend              |

**Транзакционность и иерархия.** Импорт выполняется одной транзакцией: узлы создаются parent-first, ID генерирует БД, связи `programIds`/`lessonIds`/`scenarioIds`/`cardSource` и записи `content_hierarchy` обновляет backend. Автор и владелец определяются по JWT; `author.login` сравнивается с текущим пользователем только для warning `AUTHOR_UNRESOLVED`.

### Права доступа к контенту

| Метод  | Путь                                                   | Описание                                                                                                   |
| ------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/content/{entityType}/accessible`                     | ID сущностей, доступных с `permission` (query: `permission`, `page`, `size`) → `{ data: number[], total }` |
| GET    | `/content/{entityType}/{entityId}/permissions`         | Список ACL → `{ data: ContentAclDto[], total }`                                                            |
| POST   | `/content/{entityType}/{entityId}/permissions`         | Выдать право (`GrantPermissionRequest`)                                                                    |
| DELETE | `/content/{entityType}/{entityId}/permissions/{aclId}` | Отозвать право                                                                                             |
| PUT    | `/content/{entityType}/{entityId}/visibility`          | Сменить видимость (`UpdateVisibilityRequest`)                                                              |

**Энумы:**

- `entityType`: `COURSE` | `PROGRAM` | `LESSON` | `SCENARIO` | `CARD`
- `permission`: `VIEW` | `CREATE_CHILD` | `UPDATE` | `DELETE` | `PUBLISH` | `MANAGE_ACL` | `REVIEW` | `TRANSFER_OWNER` | `MANAGE`
- `effect`: `ALLOW` | `DENY`
- `subjectType`: `USER` | `ROLE`
- `visibility`: `PUBLIC` | `UNLISTED` | `PRIVATE`

`GrantPermissionRequest` = `{ subjectType, subjectId, permission, effect?, inherit?, expiresAt? }`. `ContentAclDto` добавляет `id`, `entityType`, `entityId`, `grantedBy`, `createdAt`.

> `ImportService.canImport(target)` использует `GET /content/{entityType}/accessible` с `permission=CREATE_CHILD` на родителе. Проверка fail-open: при ошибке ACL запрос всё равно отправляется, финальное решение — `403` от backend. Для создания курса ACL-проверка не выполняется.

## Пользователь (`/users`)

Реализация: `UserApiService` · порт `UserPort` · mock `userApiMockInterceptor`.

| Метод | Путь        | Описание                                 |
| ----- | ----------- | ---------------------------------------- |
| GET   | `/users/me` | Профиль пользователя (query: `userId`)   |
| PUT   | `/users/me` | Обновление профиля (`UpdateUserPayload`) |

> **Важно:** оба эндпоинта извлекают `userId` из JWT-токена (через `Authentication`Spring Security). `userId` не передаётся в query-параметрах или теле запроса. Авторизация на этих эндпоинтах проверяет ownership через JWT. Пейлоад обновления: `UpdateUserPayload` (`displayName?`, `preferences?`).

## Языки (`/languages`)

Реализация: `LanguageApiService`.

| Метод  | Путь                 | Описание                               |
| ------ | -------------------- | -------------------------------------- |
| GET    | `/languages`         | Список всех языков (activeFlag фильтр) |
| GET    | `/languages/:id`     | Язык по ID                             |
| GET    | `/languages/by-code` | Язык по ISO-коду (`?code=ru`)          |
| POST   | `/languages`         | Создание языка (201)                   |
| PATCH  | `/languages/:id`     | Частичное обновление языка             |
| DELETE | `/languages/:id`     | Удаление языка (204)                   |

Пейлоад создания: `LanguageCreatePayload` (`code`, `displayName`, `nativeName`, `writingDir`, `supportsTones`, `supportsPinyin`, `fontFamily`, `activeFlag`).

> **Примечание:** эндпоинт `GET /languages` возвращает только активные языки (activeFlag=true). Для полного списка используйте `GET /languages` без фильтрации на фронтенде.

## Справочники (`/reference`)

Реализация: `CatalogService` (через generated API-клиенты).

| Метод | Путь                 | Описание       |
| ----- | -------------------- | -------------- |
| GET   | `/content-languages` | Языки контента |
| GET   | `/font-sizes`        | Размеры шрифта |
| GET   | `/learning/statuses` | Статусы уроков |

Ответ: `ApiListResponse<ReferenceOptionDto>` — `{ "code": string, "label": string }`.

## Reference Settings (`/reference/settings`)

Реализация: `AppSettingsService` (обёртка над `ReferenceSettingsService` из `shared/api/generated/`).
Все эндпоинты требуют `@PreAuthorize("isAuthenticated()")`. В dev-режиме при `authEnabled: false`
запросы идут напрямую на бэкенд без токена — mock-интерсептор должен быть включён.

| Метод | Путь                             | Описание                |
| ----- | -------------------------------- | ----------------------- |
| GET   | `/reference/settings/validation` | Правила валидации       |
| GET   | `/reference/settings/pagination` | Настройки пагинации     |
| GET   | `/reference/settings/sync`       | Настройки синхронизации |
| GET   | `/reference/settings/chinese`    | Настройки китайского    |

Ответ: `ApiOneResponse<T>` — обёртка `{ "data": T }`.

### ValidationRulesResponse

| Поле                   | Тип     | Описание                      |
| ---------------------- | ------- | ----------------------------- |
| `maxTitleLength`       | number  | Максимальная длина заголовка  |
| `maxDescriptionLength` | number  | Максимальная длина описания   |
| `maxTagsPerEntity`     | number  | Максимальное количество тегов |
| `requireTags`          | boolean | Обязательны ли теги           |

### PaginationSettingsResponse

| Поле              | Тип    | Описание                     |
| ----------------- | ------ | ---------------------------- |
| `defaultPageSize` | number | Размер страницы по умолчанию |
| `maxPageSize`     | number | Максимальный размер страницы |

### SyncSettingsResponse

| Поле                 | Type   | Описание                    |
| -------------------- | ------ | --------------------------- |
| `maxBatchSize`       | number | Максимальный размер батча   |
| `syncTimeoutSeconds` | number | Таймаут синхронизации (сек) |

### ChineseSettingsResponse

| Поле             | Тип     | Описание                                     |
| ---------------- | ------- | -------------------------------------------- |
| `showPinyin`     | boolean | Показывать Пиньинь                           |
| `showTones`      | boolean | Показывать тоны                              |
| `showHanzi`      | boolean | Показывать Ханьзи                            |
| `pinyinPosition` | string  | Позиция Пиньиня: `above` / `below` / `right` |

> **Fallback:** при ошибке или отсутствии данных в БД фронтенд использует дефолтные значения:
> `maxTitleLength: 200`, `maxDescriptionLength: 2000`, `maxTagsPerEntity: 10`, `requireTags: false`,
> `defaultPageSize: 50`, `maxPageSize: 200`, `maxBatchSize: 500`, `syncTimeoutSeconds: 300`,
> `showPinyin: true`, `showTones: true`, `showHanzi: true`, `pinyinPosition: 'above'`.

## Восстановление пароля (`/auth`)

Реализация: `PasswordRecoveryService` (backend only).

| Метод | Путь                    | Описание                        |
| ----- | ----------------------- | ------------------------------- |
| POST  | `/auth/forgot-password` | Запрос 6-значного кода на email |
| POST  | `/auth/verify-code`     | Проверка кода                   |
| POST  | `/auth/reset-password`  | Сброс пароля по токену          |

Пейлоад `PasswordForgotRequest`: `{ "email": string }`.
Пейлоад `PasswordVerifyCodeRequest`: `{ "email": string, "code": string }`.
Пейлоад `PasswordResetRequest`: `{ "resetToken": string, "newPassword": string }`.

> **Примечание:** в dev-режиме код возвращается в ответе; в production — отправка email без раскрытия факта регистрации.

## Поведение обучения (`/learning`)

Реализация: `BehaviorAnalysisService` (backend only).

| Метод | Путь                            | Описание                              |
| ----- | ------------------------------- | ------------------------------------- |
| GET   | `/learning/behavior/snapshot`   | Полный снапшот поведения пользователя |
| GET   | `/learning/behavior/weak-cards` | Список слабых карточек                |
| GET   | `/learning/behavior/pace`       | Аналитика темпа обучения              |
| GET   | `/learning/behavior/difficulty` | Кривая сложности по типам карточек    |

Параметр `accuracyThreshold` (default: `0.5`) — порог точности для слабых карточек.

Ответы:

- `/snapshot` → `ApiOneResponse<UserBehaviorDto>`
- `/weak-cards` → `ApiListResponse<LearningWeakCardProfileDto>`
- `/pace` → `ApiOneResponse<LearningPaceDto>`
- `/difficulty` → `ApiOneResponse<LearningDifficultyCurveDto>`

> **Примечание:** все эндпоинты извлекают `userId` из JWT-токена — поле `userId` не передаётся в запросе.

## Подписка (`/subscription`)

Реализация: `SubscriptionService` (backend only).

| Метод | Путь                     | Описание                             |
| ----- | ------------------------ | ------------------------------------ |
| GET   | `/subscription/status`   | Текущий статус подписки пользователя |
| POST  | `/subscription/activate` | Активация подписи (webhook, admin)   |

Ответ `/status` → `ApiOneResponse<SubscriptionStatusDto>`.

## Обратная связь (`/feedback`)

Реализация: `FeedbackService` (backend only). Политика работы с обращениями,
роли и правила редактирования — в [FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md).
Контракты и критерии приёмки — в
[BACKEND-TICKETS.feedback.md](./BACKEND-TICKETS.feedback.md).

| Метод | Путь                     | Описание                                       |
| ----- | ------------------------ | ---------------------------------------------- |
| POST  | `/feedback`              | Создать обращение (201); `409` при активном    |
| GET   | `/feedback/:id`          | Детали обращения                               |
| PUT   | `/feedback/:id`          | Редактировать содержимое (автор, `NEW`)        |
| GET   | `/feedback/my`           | Мои обращения (paginated, фильтры)             |
| GET   | `/feedback`              | Все обращения (автор/админ, фильтры)           |
| GET   | `/feedback/active`       | Активное обращение по сущности (`200` / `204`) |
| PATCH | `/feedback/:id`          | Сменить статус и `authorReply`                 |
| GET   | `/feedback/:id/comments` | Уточнения обращения                            |
| POST  | `/feedback/:id/comments` | Добавить уточнение (201)                       |
| GET   | `/feedback/count`        | Счётчик `NEW + UNDER_REVIEW` в scope роли      |

Параметры `GET /feedback` (автор/админ):

- `status`, `severity`, `feedbackType` — мульти-значения (повтор параметра или CSV,
  например `status=NEW,UNDER_REVIEW`);
- `entityType`, `entityId`, `userId` (учитывается только администратором);
- `sort` — `createdAt|updatedAt|severity|status` + `,ASC|,DESC` (по умолчанию
  `createdAt,DESC`);
- `pageable` (`page`, `size` ≤ 100).

Scope определяется сервером по JWT: `ROLE_AUTHOR` — только
`contentAuthorId = currentUserId`, `ROLE_ADMIN` — все, `ROLE_USER` — `403`.

Параметры `GET /feedback/my`: `status`, `severity`, `feedbackType` (мульти),
`entityType`, `entityId`, `active`, `pageable`. Список всегда ограничен текущим
пользователем.

`GET /feedback/count?contentAuthorId=` считает `NEW + UNDER_REVIEW`: пользователь —
свои, автор — по своему контенту, админ — все (или по конкретному `contentAuthorId`).

Пейлоад создания: `FeedbackCreateRequest` (`entityType`, `entityId`,
`feedbackType`, `severity`, `description`, `suggestedFix`).

Пейлоад редактирования: `FeedbackUpdateRequest` (`feedbackType`, `severity`,
`description`, `suggestedFix`, `version`). `version` опционален: при передаче
сервер сверяет его с текущей версией (оптимистическая блокировка), иначе
конкурентность защищается JPA `@Version`.

Пейлоад смены статуса: `FeedbackStatusUpdateRequest` (`status`, `authorReply` —
до 1000 символов, обязателен только при `REJECTED`, `version` опционален).
Допустимые переходы: `NEW → UNDER_REVIEW | RESOLVED | REJECTED`,
`UNDER_REVIEW → NEW | RESOLVED | REJECTED`; терминальные статусы — только чтение.

Пейлоад уточнения: `FeedbackCommentCreateRequest` (`body`, до 1000 символов);
комментарии доступны только для `NEW` / `UNDER_REVIEW`.

Конфликты (`409`) возвращают машиночитаемый код (`ACTIVE_FEEDBACK_EXISTS`,
`FEEDBACK_NOT_EDITABLE`, `FEEDBACK_CLOSED`, `STALE_VERSION`,
`INVALID_STATUS_TRANSITION`), а также `existingFeedbackId` (для активного
обращения) и/или `currentVersion` (актуальная версия записи при конфликте
версий). Дополнительно: `403 SELF_REVIEW_FORBIDDEN` (автор разбирает своё
обращение), `403 FORBIDDEN_SCOPE` (`ROLE_USER` на `GET /feedback`),
`400 AUTHOR_REPLY_REQUIRED` (`REJECTED` без ответа).

Настройки уведомлений: поле `feedbackResultChannel`
(`NONE | IN_APP | EMAIL | BOTH`) в `UserPreferences`, доступно через
`GET/PATCH /users/me/preferences`. В MVP UI показывает только `IN_APP` и `NONE`.

Справочники обратной связи:

| Метод | Путь                   | Описание               |
| ----- | ---------------------- | ---------------------- |
| GET   | `/feedback/types`      | Типы обратной связи    |
| GET   | `/feedback/statuses`   | Статусы обратной связи |
| GET   | `/feedback/severities` | Уровни серьёзности     |

Ответ: `ApiListResponse<ReferenceOptionDto>`.

## SCORM (`/scorm`)

Реализация: `ScormImportService` / SCORM export (backend only).

| Метод | Путь                               | Описание                                                   |
| ----- | ---------------------------------- | ---------------------------------------------------------- |
| POST  | `/scorm/import`                    | Импорт курса из SCORM ZIP (201)                            |
| GET   | `/scorm/export/courses/{courseId}` | Экспорт курса: `format=json` (legacy), `json-v2` или `zip` |

`format=zip` возвращает валидный SCORM-пакет (`application/zip`); `includeXapi` управляет генерацией xAPI-утверждений (по умолчанию `false` для ZIP).

Параметры: `file` (MultipartFile, required), `authorId` (Long, required), `title` (String, optional).

Ответ: `ApiOneResponse<ScormImportResult>` — содержит counts созданных сущностей.

## Справочники подписок (`/subscription`)

Реализация: `SubscriptionService` (backend only).

| Метод | Путь                          | Описание              |
| ----- | ----------------------------- | --------------------- |
| GET   | `/subscription/payment-tiers` | Список тарифов оплаты |

Ответ: `ApiListResponse<ReferenceOptionDto>`.

## Админ (`/admin`)

Реализация: `AdminTierService` (backend only).

| Метод | Путь             | Описание                  |
| ----- | ---------------- | ------------------------- |
| GET   | `/admin/content` | Админ-тарифы для контента |

Ответ: `ApiListResponse<ReferenceOptionDto>`.

## Аутентификация (`/auth`)

Реализация: `AuthApiService` · порт `AuthPort` · стор `AuthStore` · хранилище `AuthTokenStorage` (sessionStorage) · навигация `LastVisitedUrlService` (localStorage).

| Метод | Путь            | Описание                                                |
| ----- | --------------- | ------------------------------------------------------- |
| POST  | `/auth/login`   | Вход по `{ email, password }` → `AuthSession`           |
| POST  | `/auth/refresh` | Обновление токенов по `{ refreshToken }` → `AuthTokens` |
| POST  | `/auth/logout`  | Выход (best-effort)                                     |

Типы: `AuthSession` (`userId`, `accessToken`, `refreshToken` — соответствует backend `AuthResponse`), `AuthTokens` (`accessToken`, `refreshToken`).

Поток:

- `AuthStore.restoreSession()` — при старте приложения (только при `environment.authEnabled`): валидный access-токен → сессия; истёкший → refresh.
- `authRefreshInterceptor` — при ответе 401 (кроме `/auth/*`) выполняет single-flight refresh и повторяет запрос с новым токеном.
- Токены хранятся в `sessionStorage` (не переживают закрытие вкладки).
- `LastVisitedUrlService` — запоминает последний внутренний URL в `localStorage`:
  - `lingua-code.last-visited-url.<userId>` — точка возврата конкретного пользователя;
  - `lingua-code.last-visited-url.pending` — URL, на который пытался попасть анонимный пользователь (deep link или истёкшая сессия).
    После успешного логина открывается `pending`, затем URL пользователя, иначе `/journey`. `/login`, `/auth/*` и внешние URL не сохраняются.

## Обучение (`/learning`)

Реализация: `LearningApiService` (orval-обёртка) · порт `LearningCatalogPort` ·
запись через `LearningResultRecorderService` · mock `learningApiMockInterceptor`
(в dev не зарегистрирован — запросы идут в реальный backend).

| Метод | Путь                                 | Описание                                  |
| ----- | ------------------------------------ | ----------------------------------------- |
| POST  | `/learning/results`                  | Запись результата (`LearningResult`)      |
| GET   | `/learning/results/:userId`          | Результаты пользователя (пагинация)       |
| GET   | `/learning/accuracy/:userId/:cardId` | Точность по карточке (`CardAccuracyData`) |

### Тело `POST /learning/results`

`LearningResultRequest` (все поля кроме `correct` опциональны):

| Поле                                  | Тип                                        | Назначение                                        |
| ------------------------------------- | ------------------------------------------ | ------------------------------------------------- |
| `clientResultId`                      | `string` (≤ 36)                            | Ключ идемпотентности (фронт передаёт `result.id`) |
| `cardId`                              | `number`                                   | Числовой ID карточки                              |
| `cardRef`                             | `string`                                   | Slug карточки (если ID не числовой)               |
| `scenarioId`                          | `number`                                   | Числовой ID сценария                              |
| `scenarioRef`                         | `string`                                   | Slug сценария                                     |
| `lessonId` / `programId` / `courseId` | `number`                                   | Иерархия (сервер может вывести из карточки)       |
| `languagePairId`                      | `number`                                   | ID языковой пары                                  |
| `direction`                           | `KNOWN_TO_LEARNING` \| `LEARNING_TO_KNOWN` | Направление сессии                                |
| `correct`                             | `boolean`                                  | Результат ответа (обязателен)                     |
| `answeredAt`                          | ISO 8601                                   | Клиентское время ответа                           |
| `timeSpentMs`                         | `number`                                   | Время на ответ                                    |
| `attemptNumber`                       | `number`                                   | Номер попытки                                     |
| `hintUsed`                            | `boolean`                                  | Использована ли подсказка                         |
| `optionIndex`                         | `number`                                   | Выбранный вариант                                 |

`LearningResult` в ответе содержит иерархию (`lessonId`, `programId`, `courseId`,
`languagePairId`), `clientResultId`, метрики и `createdAt`.

> **Важно:** эндпоинт `POST /learning/results` извлекает `userId` из JWT-токена — поле `userId` не должно передаваться в теле запроса. Эндпоинты `GET /learning/results/{userId}` и `GET /learning/accuracy/{userId}/{cardId}` принимают `userId` в URL; бэкенд проверяет ownership через `@PreAuthorize` (только владелец может читать свои результаты). Тип точности: `CardAccuracyData` (`cardId`, `totalAttempts`, `correctAttempts`, `accuracy`).

## IPA Notation (`/alphabet/ipa`)

Реализация: сгенерированный [`IpaNotationService`](../../src/app/shared/api/generated/ipa-notation.ts:166) (Orval, тег `IPA Notation`). Все эндпоинты требуют авторизации; без токена — `401`.

| Метод | Путь                                    | Ответ                          | Назначение                                           |
| ----- | --------------------------------------- | ------------------------------ | ---------------------------------------------------- |
| GET   | `/alphabet/ipa/vowel/pivot`             | `IpaVowelPivotViewList`        | Гласные: подъём × ряд, пары неогубленный/огубленный  |
| GET   | `/alphabet/ipa/vowel/grid`              | `IpaVowelGridViewList`         | Гласные построчно с признаками                       |
| GET   | `/alphabet/ipa/consonant/pivot`         | `IpaConsonantPivotViewList`    | Согласные: способ × место, пары глухой/звонкий       |
| GET   | `/alphabet/ipa/consonant/grid`          | `IpaConsonantGridViewList`     | Согласные построчно с признаками                     |
| GET   | `/alphabet/ipa/consonant/other-symbols` | `IpaOtherSymbolsViewList`      | Знаки вне стандартных осей таблицы                   |
| GET   | `/alphabet/ipa/consonant/nonpulmonic`   | `IpaNonpulmonicViewList`       | Имплозивы, кликсы, эективы                           |
| GET   | `/alphabet/ipa/suprasegmental`          | `IpaSuprasegmentalViewList`    | Тоны и супрасегменталы                               |
| GET   | `/alphabet/ipa/phoneme`                 | `IpaPhonemeViewList`           | Полный каталог фонем                                 |
| GET   | `/alphabet/ipa/inventory`               | `IpaGlyphViewList`             | Графемы эталонной орфографии `und-Latn-fonipa` (NFC) |
| GET   | `/alphabet/ipa/segment?ipa=`            | `IpaSegmentViewList`           | Сегментация IPA-строки по longest-match              |
| GET   | `/alphabet/ipa/check`                   | `IpaCheckViewList`             | Сверка фонем по орфографиям                          |
| GET   | `/alphabet/ipa/check/summary`           | `IpaOrthographyReportViewList` | Сводка exact/composite/orphan и well-formed %        |
| GET   | `/alphabet/ipa/check/orphans`           | `IpaOrphanViewList`            | Фонемы с символами вне инвентаря                     |
| GET   | `/alphabet/ipa/check/coverage`          | `IpaCoverageViewList`          | Частота использования глифов инвентаря               |

Особенности контракта:

- все ответы — обёртка `{ data, total }`, без параметров пагинации;
- `segment` обязателен параметр `ipa`; пустая строка не отправляется;
- отдельного эндпоинта «одна фонема по id/символу» нет — детали берутся из загруженного списка;
- аудио и озвучка в контракте отсутствуют;
- `check*` — диагностика для авторов и админов, в UI скрыта от обычных пользователей;
- дизайн раздела: [`ipa-dictionary-screens.md`](../DESIGN/ipa-dictionary-screens.md:1).

## Mock vs реальный бэкенд

- Dev: `useCardsApiMock` / `useScenariosApiMock` / `useCoursesApiMock` / `useProgramsApiMock` / `useLessonsApiMock` / `useUsersApiMock` / `useLearningApiMock` / `useScormMock` = `true` — ответы отдают mock-интерсепторы (данные: content seed + user overlay в `localStorage`).
- Production: флаги `false` — запросы идут на `environment.apiUrl` реального бэкенда.
- Auth: `authEnabled` = `false` в dev (mock-бэкенд не требует токенов); `true` в production включает restore-сессии и refresh-интерсептор.
- Контракт должен совпадать: порты + conformance-тесты (`*.port.conformance.spec.ts`) проверяют, что API-сервис и mock-хендлер структурно реализуют один и тот же порт.
- Слой legacy-хранилищ (`courses-storage`, `scenarios-storage`, `CardRepository`) — внутренняя реализация mock-бэкенда; фронтенд через API-сервисы.

## Не реализовано на фронтенде

Следующие эндпоинты реализованы на бэкенде, но ещё не имеют фронтенд-сервисов:

| Домен               | Эндпоинты                                                                                                                                                        | Приоритет |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Password Recovery   | `POST /auth/forgot-password`, `POST /auth/verify-code`, `POST /auth/reset-password`                                                                              | Medium    |
| Learning Behavior   | `GET /learning/behavior/*` (4 эндпоинта)                                                                                                                         | Low       |
| Subscription        | `GET /subscription/status`, `POST /subscription/activate`                                                                                                        | Low       |
| SCORM Import        | `POST /scorm/import`                                                                                                                                             | Low       |
| Feedback            | `POST /feedback`, `GET /feedback/:id`, `PUT /feedback/:id`, `GET /feedback/my`, `GET /feedback/active`, `PATCH /feedback/:id`, `GET/POST /feedback/:id/comments` | Medium    |
| Feedback References | `GET /feedback/types`, `/statuses`, `/severities`                                                                                                                | Low       |
| Font Sizes          | `GET /font-sizes`                                                                                                                                                | Low       |
| Learning Statuses   | `GET /learning/statuses`                                                                                                                                         | Low       |
| Payment Tiers       | `GET /subscription/payment-tiers`                                                                                                                                | Low       |
| Admin Tiers         | `GET /admin/content`                                                                                                                                             | Low       |
