# Backend plan: импорт/экспорт CourseBundle v4 без потерь

Область: `GET /api/v1/courses/{courseId}/bundle` (источник `file_download`) и `POST /api/v1/content/import` (приёмник `file_upload`).
Связанные документы: [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md) · [PLAN-BACKEND.language-pair-in-course-bundle.md](PLAN-BACKEND.language-pair-in-course-bundle.md) · [PLAN-FRONTEND.lossless-course-bundle.md](PLAN-FRONTEND.lossless-course-bundle.md).
Эталонный файл для проверки: `/home/alex/Downloads/course-course-ru-perl-interview-20261122.json` (v4, 1 программа / 8 уроков / 35 сценариев / 123 карточки, 7 `externalReferences`).

## 1. Проблема

Round-trip «БД → bundle → v4 → import → БД» теряет данные на стороне бэкенда:

| Потеря | Уровень | Причина |
| --- | --- | --- |
| `practiceSettings` | Course | поля нет в `CourseImportNodeDto` и в import-запросе |
| `requiredTier` курса | Course | нет в bundle-экспорте; импорт не принимает/не пишет |
| Стабильный автор | Course | в bundle отдаётся только числовой `authorId`, после пересоздания БД он не переносим |
| `slug` Program/Lesson/Scenario | Program/Lesson/Scenario | в export-DTO не заполняется либо не доходит до bundle |
| `order` Program/Lesson/Scenario | Program/Lesson/Scenario | в bundle нет фактического порядка, только позиция массива |
| `authoringIdea`/`ideaUpdatedAt` | Program/Lesson/Scenario | нет в import-DTO (для карточек сохраняются через `dataJson`) |
| `prerequisiteLessonIds`/`prerequisiteProgramIds` | Program/Lesson | импорт не принимает и не связывает |
| Внешние prerequisites | Program/Lesson | `externalReferences` не содержат `slug`/`naturalKey`, импорт их игнорирует |
| `createdAt` | Все | импорт ставит `now()`, исходное значение не принимается |
| `published` Lesson/Card | Lesson/Card | в файле отсутствует; дефолт не определён |
| `visibility` | Все | поле есть в import-DTO, но не заполняется и не пишется |

## 2. Цель

1. Bundle отдаёт **все** переносимые поля сущностей, включая стабильные natural keys и зависимости.
2. Import-endpoint принимает эти поля, связывает ссылки в два прохода и пишет их в БД.
3. Дефолты и нормализации явные, с warning-кодами; «тихих» потерь нет.
4. Round-trip `export → import → export` совпадает после нормализации ID и `exportedAt`.

## 3. Изменения контракта

### 3.1. `GET /courses/{id}/bundle` (CourseExportBundle)

Добавить/заполнять реальными значениями:

| Уровень | Поле | Примечание |
| --- | --- | --- |
| Course | `requiredTier` | `FREE/STARTER/GROWTH/PREMIUM` |
| Course | `createdAt` | ISO 8601 |
| Course | `visibility` | строка, дефолт на чтении |
| Course | `author: { login }` | стабильный идентификатор; `authorId` оставить deprecated |
| Course | `practiceSettings` | уже в схеме [`Course`](../src/assets/openapi.json:4618), проверить фактическую отдачу |
| Program | `slug`, `order`, `published`, `requiredTier`, `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility` | порядок — фактический `program_order`, не позиция массива |
| Lesson | `slug`, `order`, `published`, `requiredTier`, `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility` | `lessonOrder` |
| Scenario | `slug`, `order`, `published`, `requiredTier`, `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility` | `scenario_order` |
| Card | `published`, `createdAt`, `visibility` | `authoringIdea`/`ideaUpdatedAt` уже есть |
| Card `dataJson` | `optionsKnown`, `optionsLexemes`, `meta` | сохранять как в БД |
| `externalReferences[]` | `slug`/`naturalKey`, `title`, `relation`, `fromRef` | сейчас фронт кладёт ID в `title`, см. [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:466) |

Дополнительно: параметр `includePrerequisites=true` — включать целевые программы/уроки в дерево (dependency closure), чтобы импорт мог восстановить связи без внешних сущностей.

### 3.2. `POST /api/v1/content/import` (`contentImportRequest`)

Расширить [`contentImportRequest`](../src/assets/openapi.json:6347):

| DTO | Новые поля |
| --- | --- |
| `CourseImportNodeDto` | `practiceSettings?: string` (JSONB), `requiredTier?`, `visibility?`; `createdAt?` уже есть |
| `ProgramImportNodeDto` | `prerequisiteKeys?: string[]`, `authoringIdea?`, `ideaUpdatedAt?`, `visibility?`; `createdAt?` уже есть |
| `LessonImportNodeDto` | то же |
| `ScenarioImportNodeDto` | `authoringIdea?`, `ideaUpdatedAt?`, `visibility?`; `createdAt?` уже есть |
| `CardImportNodeDto` | `visibility?`; `createdAt?` уже есть |
| `ContentImportRequest` | `externalPrerequisites?: ExternalPrerequisiteDto[]`, `preserveTimestamps?: boolean`, `defaults?: ImportDefaultsDto` |

`ExternalPrerequisiteDto`: `{ kind: 'program' | 'lesson', slug?, title, relation: 'prerequisiteProgram' | 'prerequisiteLesson', fromKey }`.

`ImportDefaultsDto`: `{ published?: boolean; requiredTier?: string; visibility?: string }`.

### 3.3. Семантика импорта

1. **Автор.** `author.login` → пользователь. Не найден → текущий пользователь + warning `AUTHOR_UNRESOLVED`. Никогда не использовать числовой `authorId` из файла.
2. **Языковая пара.** Приоритет: `languagePairId` → `languagePair {known, learning}`. Не найдена → `422 LANGUAGE_PAIR_UNKNOWN` (дефолт `ru/en` запрещён).
3. **Prerequisites — два прохода:**
   - проход 1: создать все узлы, собрать `key → id`;
   - проход 2: связать `prerequisiteKeys`; внешние — по `slug` (fallback `title`), иначе placeholder-узел `published:false` + warning `EXTERNAL_PREREQUISITE_PLACEHOLDER` (политика `fail`/`placeholder` — параметр).
4. **Дефолты** (применяются, только если поле отсутствует):
   - `published` → `defaults.published ?? true` + warning `PUBLISHED_DEFAULTED`;
   - `requiredTier` → `FREE`;
   - `visibility` → `PUBLIC`.
5. **Timestamps.** `preserveTimestamps=true` → писать `created_at`/`updated_at` из запроса; иначе `now()` + warning `TIMESTAMPS_NORMALIZED`.
6. **`order`.** Принимать `node.order`; если нет — позиция массива. Конвенция — 0-based; при записи в колонки с `min=1` нормализовать `+1` и зафиксировать в документации.
7. **Case-нормализация.** `kind` (`select` → `SELECT`), `difficulty` (`beginner` → `BEGINNER`), `requiredTier` — как есть (upper).
8. **Идемпотентность.** `mode=upsert` (опция): поиск по `slug`; без `slug` — создание. Конфликт уникального `slug` → warning + skip/update по политике.
9. **Warnings.** Любое неперенесённое/нормализованное поле → warning с `path` и `nodeKey`.
10. **Транзакция.** Весь импорт атомарный; при ошибке — rollback.

## 4. Реализация (псевдокод)

```text
POST /content/import:
  begin tx
  authorId     = resolveAuthor(request.author?.login) ?? currentUser (+warning)
  languagePair = resolveLanguagePair(request.courses[0])
  keyToId      = {}
  # проход 1
  for course   in request.courses:   insert course  (practiceSettings, requiredTier, visibility, timestamps)
  for program  in request.programs:  insert program (slug, order, published, authoringIdea, ...)
  for lesson   in request.lessons:   insert lesson  (...)
  for scenario in request.scenarios: insert scenario(cardSource + cardKeys)
  for card     in request.cards:     insert card    (kind/difficulty normalize, dataJson, createdAt)
  # проход 2
  for program/lesson: prerequisiteIds = map(prerequisiteKeys, keyToId)
  for externalPrerequisites:
      target = find(kind, slug) ?? find(kind, title)
      if !target and policy=placeholder: create draft placeholder
      link prerequisite
  commit
  return { rootId, stats, warnings }
```

## 5. БД

Проверить/добавить:

- `education_courses`: `required_tier`, `practice_settings` (JSONB), `visibility`, `slug` UNIQUE, `created_at`, `updated_at`;
- `education_programs` / `education_lessons` / `education_scenarios`: `slug` UNIQUE (partial), `*_order`, `authoring_idea`, `idea_updated_at`, `visibility`, `created_at`, `updated_at`;
- `education_cards`: `published`, `visibility`, `created_at`, `updated_at`, `authoring_idea`, `idea_updated_at`;
- связующие таблицы prerequisites — поддержка upsert без дублей.

## 6. Тесты (backend)

1. Bundle `ru → perl` содержит `course.requiredTier`, `course.createdAt`, `author.login`, `practiceSettings`, `slug/order` у program/lesson/scenario, `createdAt` у карточек.
2. `externalReferences` содержат `slug` для всех 7 внешних prerequisite-уроков.
3. Import: `practiceSettings` и `requiredTier` курса сохраняются.
4. Import: внутренние prerequisites связываются; внешние — по `slug`; отсутствующие → placeholder + warning.
5. Import: `author.login` резолвится; неизвестный → warning и текущий пользователь.
6. Import: `preserveTimestamps=true` сохраняет `createdAt/updatedAt`; `false` → `now()` + warning.
7. Import: `published` отсутствует → дефолт + warning; `lesson/card` не остаются скрытыми.
8. Import: `kind`/`difficulty` в нижнем регистре корректно пишутся в enum.
9. Round-trip: экспорт → импорт → экспорт deep-equal после удаления ID/`exportedAt`.
10. Негативные: неизвестная пара → 422; дубликат `slug` при `mode=create` → 409/warning.

## 7. Definition of Done

- [ ] OpenAPI (`openapi.json`, `openapi-patched.json`) обновлён; модели перегенерированы.
- [ ] Bundle отдаёт все поля из §3.1, включая `author.login` и `slug` внешних ссылок.
- [ ] Import принимает и пишет все поля из §3.2–3.3.
- [ ] Дефолты и warnings задокументированы в `COURSE-BUNDLE-V4.md`.
- [ ] Тесты §6 зелёные.
- [ ] Эталонный файл импортируется без потерь (кроме ID), проверено SQL-сверкой.

## 8. Порядок выкатки и передача фронту

1. Выкатить backend + OpenAPI.
2. Скачать bundle курса `ru → perl` и убедиться, что в файле есть:
   - `course.requiredTier`, `course.createdAt`, `course.author.login`;
   - `slug`/`order` у program/lesson/scenario;
   - `externalReferences[].slug`;
   - `card.createdAt`/`card.published`.
3. Передать фронту: версию OpenAPI + эталонный файл.
4. **До этого шага фронтенд не начинает изменения** (см. [frontend-план](PLAN-FRONTEND.lossless-course-bundle.md)).

## 9. Риски

| Риск | Митигация |
| --- | --- |
| `author.login` отсутствует в старых данных | fallback `AUTHOR_UNRESOLVED` + текущий пользователь |
| Внешние prerequisites ссылаются на отсутствующие сущности | политика `placeholder`/`fail`, warning |
| `order` 0-based vs 1-based ограничения | явная нормализация + контрактный тест |
| Повторный импорт создаёт дубли | `mode=upsert` по `slug`, уникальные индексы |
| Старые клиенты не шлют новые поля | все поля аддитивные и опциональные; дефолты с warnings |
