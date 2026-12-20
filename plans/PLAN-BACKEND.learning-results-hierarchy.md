# Backend plan: результаты обучения с иерархией и идемпотентностью

Область: `POST /api/v1/learning/results`, `GET /api/v1/learning/results/{userId}`, `GET /api/v1/learning/progress/{entityType}/{entityId}`.

Связанные документы: [API-CONTRACT.md](../docs/API/API-CONTRACT.md:924) · [ARCHITECTURE.learning-results.md](../docs/ARCHITECTURE/ARCHITECTURE.learning-results.md:1) · [PLAN-FRONTEND.motivational-completion-dialog.md](PLAN-FRONTEND.motivational-completion-dialog.md) · [openapi.json](../src/assets/openapi.json:2045).

> **Статус на 2026-12-12:** бэкенд и OpenAPI обновлены, orval-модели перегенерированы. Проверено: новые поля есть в `LearningResultRequest`/`LearningResult`, `progress.getByEntity` принимает `entityId: string` и поддерживает `COURSE`, у `GET /learning/results/{userId}` появились фильтры иерархии. Осталось проверить на бэкенде идемпотентность/миграцию и обновить frontend-обёртку API (см. frontend-план).

## 1. Проблема

Сейчас `LearningResultRequest` принимает только `cardId` (int64), `scenarioId` (int64) и `correct`:

- [`LearningResultRequest`](../src/assets/openapi.json:7949) — обязательны `cardId`, `correct`;
- сущность [`LearningResult`](../src/assets/openapi.json:7921) содержит `cardId`, `scenarioId`, но **не содержит** `lessonId`, `programId`, `courseId`, `languagePairId`, `direction`;
- `GET /learning/progress/{entityType}/{entityId}` поддерживает только `SCENARIO`, `LESSON`, `PROGRAM` ([openapi](../src/assets/openapi.json:4777)), **без `COURSE`**;
- фронтенд хранит результаты локально и отправляет строковые ID (числовые строки или слаги), а DTO ожидает `int64`;
- при повторной отправке (офлайн/retry) возможны дубликаты — нет ключа идемпотентности.

Из-за этого сервер не может:

1. агрегировать прогресс и точность по уроку, программе и курсу;
2. отдавать данные для мотивационного окна завершения без клиентской агрегации;
3. гарантировать отсутствие дублей при повторной записи.

## 2. Цель

Расширить контракт так, чтобы один ответ пользователя был:

- **идемпотентным** (`clientResultId`);
- **привязанным к иерархии** `Course → Program → Lesson → Scenario → Card`;
- **пригодным для серверной агрегации** прогресса и точности по всем уровням, включая `COURSE`;
- **обратно совместимым** со старыми клиентами.

## 3. Изменения контракта

### 3.1. `POST /learning/results` — запрос

Расширить `LearningResultRequest` аддитивно:

```json
{
  "clientResultId": "b0e1c7a2-6f4d-4a3e-9d1f-2c8b5a7e9f10",
  "cardId": 101,
  "cardRef": "zh-radical-ren",
  "scenarioId": 12,
  "scenarioRef": "scenario-greetings",
  "lessonId": 7,
  "programId": 3,
  "courseId": 42,
  "languagePairId": 5,
  "direction": "KNOWN_TO_LEARNING",
  "correct": true,
  "answeredAt": "2026-12-12T08:00:00Z",
  "timeSpentMs": 4200,
  "attemptNumber": 1,
  "hintUsed": false,
  "optionIndex": 2
}
```

| Поле | Тип | Обязательность | Правило |
| --- | --- | --- | --- |
| `clientResultId` | string (UUID) | **required** | Уникален в рамках пользователя; ключ идемпотентности |
| `cardId` | int64 \| null | oneOf с `cardRef` | Числовой ID карточки |
| `cardRef` | string \| null | oneOf с `cardId` | Числовой ID или slug карточки; бэкенд резолвит |
| `scenarioId` | int64 \| null | optional | Если нет — выводится из карточки |
| `scenarioRef` | string \| null | optional | Числовой ID или slug сценария |
| `lessonId` / `programId` / `courseId` | int64 \| null | optional | **Не доверять клиенту**: сервер пересчитывает по иерархии и игнорирует расхождения (логирует warning) |
| `languagePairId` | int64 \| null | optional | Выводится из курса/карточки |
| `direction` | enum `KNOWN_TO_LEARNING` \| `LEARNING_TO_KNOWN` \| null | optional | Направление сессии |
| `correct` | boolean | **required** | Результат ответа |
| `answeredAt` | date-time \| null | optional | Клиентское время; сервер валидирует и хранит отдельно `created_at` |
| `timeSpentMs` | int64 \| null | optional | Время на ответ |
| `attemptNumber` | int32 \| null | optional | Номер попытки |
| `hintUsed` | boolean \| null | optional | Использована ли подсказка |
| `optionIndex` | int32 \| null | optional | Выбранный вариант |

Правила:

1. `userId` по-прежнему берётся **только из JWT**, в теле не принимается.
2. Должен быть передан `cardId` **или** `cardRef`; иначе `400 CARD_REF_REQUIRED`.
3. Если передан и `cardId`, и `cardRef` и они указывают на разные карточки — `409 CARD_REF_MISMATCH`.
4. `scenarioId`/`scenarioRef`, если переданы, должны совпадать со сценарием карточки — иначе `409 SCENARIO_MISMATCH`.
5. `lessonId`/`programId`/`courseId`, если переданы и не совпадают с иерархией карточки — `409 HIERARCHY_MISMATCH` (или warning + канонические значения; выбрать строгий вариант).

### 3.2. Сущность и БД

Добавить в `learning_results` (или соответствующую таблицу):

| Колонка | Тип | Назначение |
| --- | --- | --- |
| `client_result_id` | uuid / varchar(36) | Идемпотентность |
| `lesson_id` | bigint null | Агрегация по уроку |
| `program_id` | bigint null | Агрегация по программе |
| `course_id` | bigint null | Агрегация по курсу |
| `language_pair_id` | bigint null | Скоуп пары |
| `direction` | varchar(32) null | Направление |
| `time_spent_ms` | bigint null | Метрика |
| `attempt_number` | int null | Метрика |
| `hint_used` | boolean null | Метрика |
| `option_index` | int null | Метрика |
| `answered_at` | timestamptz | Клиентское время ответа |
| `created_at` | timestamptz | Серверное время записи |

Ограничения и индексы:

- `UNIQUE (user_id, client_result_id)`;
- индексы `(user_id, course_id)`, `(user_id, program_id)`, `(user_id, lesson_id)`, `(user_id, scenario_id)`, `(user_id, answered_at)`;
- внешние ключи на `education_lessons`, `education_programs`, `education_courses`, `language_pairs` (по фактическим именам таблиц).

`lesson_id`, `program_id`, `course_id` денормализуются при вставке — это ускоряет агрегацию и убирает необходимость джойнов на чтении.

### 3.3. `POST /learning/results` — ответ

`LearningResultResponse.data` расширить теми же полями иерархии + `clientResultId`, `languagePairId`, `direction`, `createdAt`.

При повторном `clientResultId`:

- вернуть `200 OK` с существующей записью (не создавать дубль);
- либо `201 Created` с `idempotent: true` — выбрать и зафиксировать в контракте.

Рекомендуется `200 OK` + существующая запись, чтобы клиент не различал retry и первый вызов.

### 3.4. `GET /learning/progress/{entityType}/{entityId}`

- добавить `COURSE` в допустимые `entityType`;
- поддержать `entityId` как числовой ID **и** slug: либо `entityId` сделать строкой и резолвить, либо добавить `GET /learning/progress/by-slug/{entityType}/{slug}`;
- для `COURSE` возвращать агрегат по всем сценариям курса (completedCards, totalCards, accuracy, completed, completedAt);
- опционально добавить `GET /learning/progress/{entityType}/{entityId}/breakdown` для разбивки по дочерним уровням (нужно окну для блоков «урок/программа/курс»).

### 3.5. `GET /learning/results/{userId}` — фильтры

Добавить query-параметры:

| Параметр | Тип | Назначение |
| --- | --- | --- |
| `scenarioId` / `scenarioRef` | int64 / string | Результаты сценария |
| `lessonId` | int64 | Результаты урока |
| `programId` | int64 | Результаты программы |
| `courseId` | int64 | Результаты курса |
| `sessionId` | string | Результаты одной сессии (если добавим `sessionId` в запись) |
| `from` / `to` | date-time | Диапазон `answeredAt` |

Без фильтров поведение и пагинация не меняются.

### 3.6. Сессия завершения (опционально, но желательно)

Для мотивационного окна полезен один запрос вместо серии:

```http
GET /api/v1/learning/completions?courseId=42&lessonId=7&scenarioId=12
```

Ответ:

```json
{
  "data": {
    "maxLevel": "COURSE",
    "levels": [
      { "level": "SCENARIO", "entityId": 12, "completed": true, "completedCards": 10, "totalCards": 10, "accuracy": 0.8, "completedAt": "..." },
      { "level": "LESSON", "entityId": 7, "completed": true, "completedCards": 30, "totalCards": 30, "accuracy": 0.83, "completedAt": "..." },
      { "level": "PROGRAM", "entityId": 3, "completed": true, "completedCards": 90, "totalCards": 90, "accuracy": 0.85, "completedAt": "..." },
      { "level": "COURSE", "entityId": 42, "completed": true, "completedCards": 180, "totalCards": 180, "accuracy": 0.86, "completedAt": "..." }
    ],
    "attention": [
      { "kind": "WEAK_SCENARIO", "entityId": 11, "accuracy": 0.55 }
    ]
  }
}
```

Это снимает необходимость клиентской агрегации и гарантирует единый источник истины. Если объём велик — вынести в отдельный тикет, но `COURSE` в `progress` обязателен.

## 4. Серверная логика записи

1. Извлечь `userId` из JWT.
2. Резолвить карточку по `cardId` или `cardRef` (numeric/slug).
3. Определить сценарий: переданный `scenarioId`/`scenarioRef` или сценарий карточки.
4. По иерархии определить `lesson_id`, `program_id`, `course_id`, `language_pair_id`.
5. Проверить доступ: карточка/сценарий/курс опубликованы или принадлежат автору; иначе `403`.
6. Валидировать `answeredAt`: не в будущем более чем на 5 минут; не старше разумного окна (например, 30 дней) — иначе `400 INVALID_ANSWERED_AT`.
7. Вставить запись в транзакции; при конфликте `(user_id, client_result_id)` вернуть существующую.
8. Логировать расхождения переданной и вычисленной иерархии.

## 5. Миграция данных

1. Добавить колонки nullable, чтобы не блокировать выкатку.
2. Backfill существующих записей:
   - `lesson_id`, `program_id`, `course_id` — через joins `cards → scenarios → lessons → programs → courses`;
   - `language_pair_id` — из курса;
   - `client_result_id` — сгенерировать UUID для старых строк.
3. После backfill добавить `NOT NULL` там, где это безопасно (кроме `lesson_id`/`program_id`/`course_id` для карточек вне иерархии).
4. Добавить уникальный индекс `(user_id, client_result_id)`.
5. Записи, которые не удалось привязать к иерархии, оставить с `NULL` и вывести в отчёт.

## 6. OpenAPI и генерация

1. Обновить `LearningResultRequest`, `LearningResult`, `LearningProgress` в [`src/assets/openapi.json`](../src/assets/openapi.json:7921) и `openapi-patched.json`.
2. Добавить `COURSE` в enum `entityType` (если он есть) и в описание `progress.getByEntity`.
3. Перегенерировать клиент orval ([`orval.config.ts`](../orval.config.ts)) — обновятся [`learningResultRequest.ts`](../src/app/shared/api/generated/models/learningResultRequest.ts:11), [`learningResult.ts`](../src/app/shared/api/generated/models/learningResult.ts:11), [`learning-api.generated.ts`](../src/app/entities/learning/api/learning-api.generated.ts:42).
4. Обновить [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:924) и [`ARCHITECTURE.learning-results.md`](../docs/ARCHITECTURE/ARCHITECTURE.learning-results.md:1).

## 7. Тесты (backend)

1. Запись по `cardId` → в ответе и в БД заполнены `lessonId/programId/courseId/languagePairId`.
2. Запись по `cardRef` (slug) → та же иерархия.
3. `cardId` и `cardRef` указывают на разные карточки → `409 CARD_REF_MISMATCH`.
4. Несуществующая карточка → `404 CARD_NOT_FOUND`.
5. Повторный `clientResultId` → дубль не создаётся, возвращается существующая запись.
6. Параллельные одинаковые запросы → ровно одна запись (уникальный индекс).
7. `scenarioId` не соответствует карточке → `409 SCENARIO_MISMATCH`.
8. `GET /learning/progress/COURSE/{id}` → корректные `completedCards/totalCards/accuracy/completed`.
9. Прогресс по slug и по numeric ID даёт одинаковый результат.
10. `GET /learning/results/{userId}` с фильтрами `courseId/lessonId/scenarioId/from/to`.
11. Безопасность: чужой `userId` в URL → `403`; `userId` в теле игнорируется.
12. Миграция: старые записи получили `client_result_id`, иерархия backfill корректна.

## 8. Обратная совместимость и выкатка

- Все новые поля аддитивны; старый фронтенд продолжает отправлять `cardId/scenarioId/correct`.
- `cardId` остаётся обязательным в старом контракте; новый `cardRef` — альтернатива.
- Порядок: бэкенд → регенерация OpenAPI/клиента → фронтенд начинает отправлять `clientResultId` и `direction`, затем использует серверный прогресс.
- При отсутствии `clientResultId` (старый клиент) сервер генерирует UUID сам, но идемпотентность для такого клиента не гарантируется.

## 9. Definition of Done

- [x] `LearningResultRequest` принимает `clientResultId`, `cardRef`, `direction`, `answeredAt`, метрики и опциональную иерархию.
- [ ] `learning_results` содержит `lesson_id`, `program_id`, `course_id`, `language_pair_id`, `client_result_id`; есть уникальный индекс и индексы агрегации.
- [x] `LearningResult` в ответе содержит поля иерархии.
- [x] `progress.getByEntity` поддерживает `COURSE` и slug/numeric `entityId`.
- [ ] Повторный `clientResultId` не создаёт дубль.
- [x] OpenAPI и orval-модели обновлены; `openapi-patched.json` пока не содержит новых полей (orval его не использует).
- [ ] Тесты п. 7 зелёные.
- [ ] Миграция и backfill проверены на копии БД.

### Замечания по проверке OpenAPI

1. `clientResultId` в сгенерированной модели [`learningResultRequest.ts`](../src/app/shared/api/generated/models/learningResultRequest.ts:20) **необязательный**. Если бэкенд требует его для идемпотентности, в OpenAPI нужно `required: ["correct", "clientResultId"]` (или минимум один из `cardId`/`cardRef`).
2. `cardId` и `cardRef` оба необязательные — правило «ровно один из них» не выражено в OpenAPI; оно должно проверяться на сервере и быть описано в `API-CONTRACT.md`.
3. Сгенерированный [`learningProgress.ts`](../src/app/shared/api/generated/models/learningProgress.ts:13) всё ещё содержит `entityId?: number`. Если ответ на запрос по slug возвращает slug, тип нужно расширить до `string`.
4. `openapi-patched.json` устарел, но текущий [`orval.config.ts`](../orval.config.ts:23) читает живой `/v3/api-docs`; для локальной генерации используется [`openapi.json`](../orval.config.local.ts:23).

## 10. Риски

| Риск | Митигация |
| --- | --- |
| Строковые slug-ID у части контента | Поддержать `cardRef`/`scenarioRef` и резолв slug→id на сервере; контрактные тесты на оба варианта |
| Расхождение клиентской и серверной иерархии | Сервер — источник истины, расхождения логировать; строгий `409` для явных конфликтов |
| Дубли при retry/офлайне | `UNIQUE (user_id, client_result_id)` + идемпотентный ответ |
| Долгая миграция большой таблицы | Колонки nullable, backfill батчами, индексы `CONCURRENTLY` |
| Изменение enum `entityType` ломает старых потребителей | Добавление значения аддитивно; старые значения не удалять |
| Объём `GET /learning/completions` | Вынести в отдельный тикет, если не влезает в текущий релиз; `COURSE` в `progress` обязателен |
