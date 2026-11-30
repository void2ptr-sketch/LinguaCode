# Backend plan: lossless CourseBundle v4 — новый REST API

Область: `GET /api/v1/courses/{courseId}/bundle` (источник `file_download`) и `POST /api/v1/content/import` (приёмник `file_upload`).
Связанные документы: [API-CONTRACT.md](../docs/API/API-CONTRACT.md:343) · [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md) · [PLAN-FRONTEND.lossless-course-bundle.md](PLAN-FRONTEND.lossless-course-bundle.md) · [PLAN-FRONTEND.lossless-course-bundle.V0.md](PLAN-FRONTEND.lossless-course-bundle.V0.md).

> **Статус:** этап A (новый `CourseExportResponse` + расширенные import-DTO) уже отражён в сгенерированных моделях репозитория. Этапы B (полнота export) и C (prerequisites/timestamps) — ожидаются. Фронтенд может начинать только с полей этапа A.

## 0. Что изменилось в REST API (фактически)

1. `GET /courses/{id}/bundle` возвращает **`CourseExportResponse`** — плоские массивы `courses/programs/lessons/scenarios/cards` + `warnings` ([`courseExportResponse.ts`](../src/app/shared/api/generated/models/courseExportResponse.ts:17)); старый `CourseExportBundle` остаётся legacy ([`courseExportBundle.ts`](../src/app/shared/api/generated/models/courseExportBundle.ts:16)).
2. `Course` в бандле получил `author: AuthorRef { id, login }` (заполняется только в bundle), `requiredTier`, `createdAt`, `practiceSettings` ([`course.ts`](../src/app/shared/api/generated/models/course.ts:14)).
3. Export-DTO программ/уроков/сценариев/карточек получили `slug`, `createdAt`, `authoringIdea`, `ideaUpdatedAt` (частично) — см. §1.
4. Import-DTO получили `practiceSettings` (course), `authoringIdea`/`ideaUpdatedAt` (все), `visibility` (все), `createdAt`/`updatedAt` (все), `requiredTier`, `published`, `slug`, `order`.
5. Автор импорта определяется по JWT; `author.login` используется только для warning `AUTHOR_UNRESOLVED` ([API-CONTRACT](../docs/API/API-CONTRACT.md:564)).
6. `warnings` бандла: `{ code, courseId }` ([`courseExportWarning.ts`](../src/app/shared/api/generated/models/courseExportWarning.ts:11)).

## 1. Этап A: что уже принято

### 1.1. Export

| DTO | Уже отдаёт |
| --- | --- |
| `Course` | `title`, `courseDescription`, `authorId`, `author {id, login}`, `languagePairId`, `languagePair {known, learning}`, `published`, `requiredTier`, `practiceSettings`, `authoring*`, `createdAt`, `updatedAt`, `slug` |
| `ProgramExport` | `id`, `title`, `slug`, `description`, `courseId`, `authorId`, `languagePairId`, `published`, `createdAt`, `updatedAt`, `lessons[]` |
| `LessonExport` | `id`, `title`, `slug`, `description`, `programId`, `languagePairId`, `order`, `prerequisiteLessonIds`, `scenarioIds`, `createdAt`, `updatedAt`, `authoringIdea`, `ideaUpdatedAt` |
| `ScenarioExport` | `id`, `title`, `slug`, `description`, `cardSource`, `published`, `languagePairId`, `authorId`, `createdAt`, `updatedAt`, `authoringIdea`, `ideaUpdatedAt` |
| `CardExport` | `id`, `title`, `slug`, `kind`, `content`, `tags`, `difficulty`, `programId`, `lessonId`, `scenarioId`, `languagePairId`, `createdAt`, `updatedAt`, `authoringIdea`, `ideaUpdatedAt` |
| `CourseExportResponse` | `courses[]`, `programs[]`, `lessons[]`, `scenarios[]`, `cards[]`, `warnings[]` |

### 1.2. Import

| DTO | Новые поля |
| --- | --- |
| `CourseImportNodeDto` | `authoringIdea`, `ideaUpdatedAt`, `practiceSettings` (JSON-строка), `requiredTier`, `visibility`, `createdAt`, `updatedAt`, `languagePair`, `languagePairId`, `slug`, `published` |
| `ProgramImportNodeDto` | `authoringIdea`, `ideaUpdatedAt`, `visibility`, `createdAt`, `updatedAt`, `requiredTier`, `published`, `slug`, `order` |
| `LessonImportNodeDto` | то же |
| `ScenarioImportNodeDto` | то же + `cardSource`, `cardKeys` |
| `CardImportNodeDto` | то же + `kind`, `dataJson`, `tags`, `difficulty`, `scenarioKey` |

## 2. Этап B: чего не хватает в export (блокирует lossless)

| DTO | Добавить | Зачем |
| --- | --- | --- |
| `ProgramExport` | `order`, `requiredTier`, `authoringIdea`, `ideaUpdatedAt` | порядок в курсе, тариф, авторская идея |
| `ProgramExport` | `prerequisiteProgramIds` (JSON-строка) | пререквизиты программ |
| `LessonExport` | `published`, `requiredTier` | видимость и тариф урока |
| `ScenarioExport` | `order`, `requiredTier` | порядок в уроке и тариф |
| `CardExport` | `published`, `requiredTier` | видимость и тариф карточки |
| `CardExport` | `appearance` (или включить в `content`) | кастомная тема/размер шрифта |
| `CardExport` | `meta` / `cardIndexMeta` в `CourseExportResponse` | `pinyin`/`tones` для zh-курсов; в новом response поле `cardIndexMeta` отсутствует |
| Все export-DTO | `visibility` (если контракт должен сохранять видимость) | в import-DTO поле уже есть |
| `CourseExportResponse` | `warnings[].message`/`path` (опционально) | диагностика в UI |

Дополнительно проверить/зафиксировать:

- плоские массивы `lessons/scenarios/cards` заполняются наряду с `programs[].lessons`;
- `LessonExport.scenarioIds` заполнен (иначе фронт догружает сценарии через API);
- `ScenarioExport.cardSource` — JSON-строка/объект, стабильно парсится;
- `CardExport.content` содержит kind-specific поля, `optionsKnown`/`optionsLexemes`, `appearance`, `meta`;
- `CardExport.tags` — JSON-строка, `difficulty` — UPPER_CASE;
- `LessonExport.prerequisiteLessonIds` — JSON-строка (не массив).

## 3. Этап C: import-связи и точные timestamps

| Поле/возможность | Что сделать |
| --- | --- |
| `prerequisiteKeys: string[]` | добавить в `ProgramImportNodeDto`/`LessonImportNodeDto`; связывать во втором проходе по `key → id` |
| `externalPrerequisites: ExternalPrerequisiteDto[]` | `{ kind, slug?, title, relation, fromKey }`; резолв по `slug`, fallback `title`; политика `fail`/`placeholder` |
| `preserveTimestamps?: boolean` | при `true` писать `created_at/updated_at` из запроса; иначе `now()` + warning `TIMESTAMPS_NORMALIZED` |
| `defaults?: { published?, requiredTier?, visibility? }` | явные дефолты; иначе зафиксировать политику «черновик/PRIVATE + warning» |
| `mode=upsert` | идемпотентность по `slug` (курс/программа/урок/сценарий/карточка) |
| warnings | любое неперенесённое поле → warning с `path`/`nodeKey` |

## 4. Семантика, которую нужно зафиксировать в контракте

1. **Автор.** Import: автор/владелец = JWT; `author.login` — только для `AUTHOR_UNRESOLVED`. Экспорт: `author {id, login}` — стабильный идентификатор для диагностики/UI.
2. **`published`/`visibility`.** Решение принимает backend (по V0 — черновик/PRIVATE + warnings). Клиент не должен принудительно отправлять `published=true`/`visibility=PUBLIC`.
3. **`order`.** В bundle — 0-based; backend конвертирует в `lessonOrder` (БД `> 0`). Зафиксировать в API-CONTRACT.
4. **Языковая пара.** `languagePairId` → `languagePair {known, learning}`; при отсутствии пары — `422`/warning, без дефолта `ru/en`.
5. **Timestamps.** `updatedAt`/`createdAt` — информационные; при `preserveTimestamps=false` ставится `now()` + warning.
6. **Warnings.** Экспорт: `{code, courseId}`; импорт: `{code, path, message, nodeKey}`.

## 5. БД

Проверить/добавить:

- `education_courses`: `required_tier`, `practice_settings` JSONB, `visibility`, `slug` UNIQUE, `created_at/updated_at`;
- `education_programs`/`lessons`/`scenarios`: `slug` UNIQUE (partial), `*_order`, `authoring_idea`, `idea_updated_at`, `visibility`, `created_at/updated_at`, `required_tier`, `published`;
- `education_cards`: `published`, `required_tier`, `visibility`, `created_at/updated_at`, `authoring_idea`, `idea_updated_at`, `meta`/JSONB;
- таблицы/колонки prerequisites — поддержка upsert без дублей;
- индексы для `prerequisiteKeys`-резолва.

## 6. Тесты

1. `CourseExportResponse` содержит все поля §1.1 для курса `ru → perl`.
2. `CourseExportResponse.warnings` заполняется для курса без пары.
3. `ProgramExport`/`LessonExport`/`ScenarioExport`/`CardExport` содержат поля §2 (после этапа B).
4. `CardExport.content` парсится фронтовым `CardBackendAdapter` без потерь (kind-specific, `optionsKnown`, `appearance`, `meta`).
5. Import: `practiceSettings`, `authoringIdea`/`ideaUpdatedAt`, `visibility`, `createdAt`/`updatedAt` записываются.
6. Import: `AUTHOR_UNRESOLVED`, `TIMESTAMPS_NORMALIZED`, `PUBLISHED_DEFAULTED` warnings.
7. Import: `prerequisiteKeys` и `externalPrerequisites` связываются (этап C).
8. Round-trip `export → import → export` deep-equal после удаления ID/`exportedAt`.

## 7. Definition of Done по этапам

### Этап A — принят
- [x] `CourseExportResponse` с плоскими массивами и `warnings`.
- [x] `Course.author {id, login}`, `requiredTier`, `createdAt`, `practiceSettings`.
- [x] `slug`/`createdAt`/`authoringIdea`/`ideaUpdatedAt` в export-DTO (частично).
- [x] `practiceSettings`/`authoringIdea`/`ideaUpdatedAt`/`visibility`/`createdAt` в import-DTO.

### Этап B — ожидается
- [ ] `ProgramExport`: `order`, `requiredTier`, `authoringIdea`, `ideaUpdatedAt`, `prerequisiteProgramIds`.
- [ ] `LessonExport`: `published`, `requiredTier`.
- [ ] `ScenarioExport`: `order`, `requiredTier`.
- [ ] `CardExport`: `published`, `requiredTier`, `appearance`, `meta` (или `cardIndexMeta` в response).
- [ ] `visibility` во всех export-DTO (если нужно для round-trip).
- [ ] Проверена согласованность flat/nested массивов и `scenarioIds`.

### Этап C — ожидается
- [ ] `prerequisiteKeys` + `externalPrerequisites` + two-pass.
- [ ] `preserveTimestamps` и `defaults`.
- [ ] `mode=upsert` по `slug`.
- [ ] Warnings для всех нормализаций.

## 8. Передача фронту

Фронт может начинать после этапа A:

- миграция `CoursesApiService.getBundle` на `CourseExportResponse`;
- заполнение v4 полей, которые уже приходят (`course.requiredTier/createdAt/author`, `slug` у program/lesson/scenario/card, `createdAt`, `authoringIdea`/`ideaUpdatedAt` lesson/scenario/card);
- отправка import-полей `practiceSettings`, `authoringIdea`, `ideaUpdatedAt`, `visibility`, `createdAt`.

Полный lossless блокируется этапами B и C. Контрольный экспорт должен содержать поля §2 и `externalReferences[].slug`.

## 9. Риски

| Риск | Митигация |
| --- | --- |
| `CardExport` потерял `meta`/`cardIndexMeta` | вернуть `meta` в `CardExport` или `cardIndexMeta` в response |
| Автор не переносим (JWT) | зафиксировать как ограничение; warning `AUTHOR_UNRESOLVED` |
| `published`/`visibility` принудительно черновые | явная политика `defaults` + UI-warning |
| `order` 0/1-based | контрактный тест + нормализация на backend |
| Внешние prerequisites не резолвятся | `externalPrerequisites` + политика `placeholder`/`fail` |
| Дубли при повторном импорте | `mode=upsert` по `slug` |
