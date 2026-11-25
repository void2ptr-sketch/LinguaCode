# Frontend plan: lossless CourseBundle v4 — новый REST API

Область: `Проводник контента → Курс → file_download / file_upload`.
Связанные документы: [API-CONTRACT.md](../docs/API/API-CONTRACT.md:343) · [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md) · [PLAN-BACKEND.lossless-course-bundle.md](PLAN-BACKEND.lossless-course-bundle.md) · [PLAN-FRONTEND.lossless-course-bundle.V0.md](PLAN-FRONTEND.lossless-course-bundle.V0.md).

> **Статус:** backend-этап A уже в репозитории (сгенерированные модели `CourseExportResponse` и расширенные import-DTO). Можно начинать миграцию на новый контракт. Полный lossless блокируется этапами B (поля export) и C (prerequisites/timestamps).

## 0. Новый контракт в двух словах

1. `GET /courses/{id}/bundle` → `CourseExportResponse` (плоские массивы + `warnings`), а не доменный `CourseExportBundle`.
2. В export появились: `course.author {id, login}`, `course.requiredTier`, `course.createdAt`, `slug`/`createdAt`/`authoringIdea`/`ideaUpdatedAt` у дочерних DTO (частично).
3. В import-DTO появились: `practiceSettings` (course), `authoringIdea`/`ideaUpdatedAt` (все), `visibility` (все), `createdAt`/`updatedAt` (все).
4. Автор импорта определяется по JWT; `author.login` — только для warning `AUTHOR_UNRESOLVED`.
5. `published`/`visibility` при импорте контролирует backend (черновик/PRIVATE + warnings) — клиент не форсирует.
6. `prerequisiteKeys`/`externalPrerequisites`/`preserveTimestamps` — ещё не в контракте (этап C).

## 1. Сверка с `PLAN-FRONTEND...V0.md`

V0 — информационный источник, но его структура не соответствует текущему репозиторию:

| V0 | Фактически в репозитории |
| --- | --- |
| «в текущем workspace фронтенда нет» | фронтенд есть, это Angular-проект |
| `coursebundle-v4.types.ts` (новый) | [`course-bundle.types.ts`](../src/app/entities/course/utils/course-bundle.types.ts:380) — расширять |
| `coursebundle-v4.normalize.ts` (новый) | нормализация уже в [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:635) и entity-адаптерах |
| `course-export.action.ts` (новый) | [`ContentExplorerPageComponent.onExportImportAction`](../src/app/pages/content-explorer/content-explorer-page/content-explorer-page.component.ts:1037) + `ExportService` |
| `course-import.action.ts` (новый) | [`ImportService`](../src/app/shared/export/services/import.service.ts:87) + `ContentExplorerPageComponent.handleImport` |
| `import-dialog.component.ts` (новый) | [`shared/export/ui/import-dialog`](../src/app/shared/export/ui/import-dialog/import-dialog.component.ts:1) |
| `course-bundle.service.ts` (новый) | [`CoursesApiService.getBundle`](../src/app/entities/course/api/courses-api.service.ts:518) + generated `CoursesService` |

Новые модули не создаём: расширяем существующие слои.

## 2. Этап A: что можно делать сейчас

### 2.1. API-слой

1. [`CoursesApiService.getBundle`](../src/app/entities/course/api/courses-api.service.ts:518) сейчас делает raw HTTP и типизирует ответ как legacy `CourseExportBundle`. Перевести на generated [`coursesGetBundle`](../src/app/shared/api/generated/courses.ts:455) / [`CourseExportResponse`](../src/app/shared/api/generated/models/courseExportResponse.ts:17).
2. Сохранить нормализацию:
   - `Course` → `CourseExportCourse`: `courseDescription` → `description`, `practiceSettings` JSON-строка → объект, `authoring*` → `authoring`, `languagePair` — без дефолтов, добавить `author`, `requiredTier`, `createdAt`.
   - `ProgramExport` → Program-подобная форма: `description`, `slug`, `published`, `createdAt`; `lessonIds` отсутствует — использовать `programId` уроков/позицию.
   - `LessonExport` → Lesson-подобная форма: `description`, `slug`, `order`, `prerequisiteLessonIds` (JSON-строка → массив), `scenarioIds`, `createdAt`, `authoringIdea`, `ideaUpdatedAt`.
   - `ScenarioExport` → Scenario-подобная форма: `description`, `slug`, `cardSource` (JSON-строка → объект), `published`, `createdAt`, `authoringIdea`, `ideaUpdatedAt`.
   - `CardExport` → `CardBackendAdapter.toCards` (уже парсит `content`, `tags`, `difficulty`, `requiredTier`, `published`, `createdAt`, `authoringIdea`, `ideaUpdatedAt`, `order`).
3. Пробросить `warnings` (`{ code, courseId }`) в UI экспорта.
4. Проверить, что плоские `lessons/scenarios/cards` заполнены; если backend отдаёт только `programs[].lessons` — flatten в адаптере.
5. Legacy mock-форму (`programDescription`/`lessonDescription`/`content` vs доменные поля) определять по наличию полей; не ломать существующие моки.

### 2.2. v4-типы — [`course-bundle.types.ts`](../src/app/entities/course/utils/course-bundle.types.ts:380)

| Тип | Добавить |
| --- | --- |
| `CourseNodeV4` | `requiredTier?`, `createdAt?`, `visibility?`, `author?: { login: string }` |
| `ProgramNodeV4` | `slug?`, `requiredTier?`, `visibility?`, `createdAt?` |
| `LessonNodeV4` | `slug?`, `visibility?`, `createdAt?` (`published`/`requiredTier` уже есть) |
| `ScenarioNodeV4` | `slug?`, `requiredTier?`, `visibility?`, `createdAt?` |
| `CardNodeV4` | `visibility?` (`published`/`requiredTier`/`createdAt` уже есть) |
| `ExternalReferenceV4` | использовать существующий `slug?` ([516](../src/app/entities/course/utils/course-bundle.types.ts:516)) |

`naturalKey` читать как fallback к `slug`.

### 2.3. Экспортёр — [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:172)

1. **Course** ([426](../src/app/shared/export/formats/json/coursebundle-v4.ts:426)): читать `requiredTier`, `createdAt`, `visibility`; автора — `course.author.login` (fallback `sourceAuthorId` → `authorId`); `practiceSettings` уже есть.
2. **Program** ([360](../src/app/shared/export/formats/json/coursebundle-v4.ts:360)): читать `slug` (fallback `naturalKey`), `createdAt`; `published` уже; `order`/`requiredTier`/`authoringIdea` — после этапа B.
3. **Lesson** ([311](../src/app/shared/export/formats/json/coursebundle-v4.ts:311)): читать `slug`, `order`, `createdAt`; `published`/`requiredTier` — после этапа B.
4. **Scenario** ([279](../src/app/shared/export/formats/json/coursebundle-v4.ts:279)): читать `slug`, `createdAt`; `order`/`requiredTier` — после этапа B.
5. **Card** ([172](../src/app/shared/export/formats/json/coursebundle-v4.ts:172)): `createdAt`/`authoringIdea`/`ideaUpdatedAt` уже копируются; `published`/`requiredTier`/`meta` — после этапа B.
6. **Prerequisites** ([455](../src/app/shared/export/formats/json/coursebundle-v4.ts:455), [475](../src/app/shared/export/formats/json/coursebundle-v4.ts:475)): `prerequisiteLessonIds` — JSON-строка, парсить; в `externalReferences` заполнять `slug`/`naturalKey`, если известны.
7. **Дедупликация** `externalReferences` по `kind + slug + relation`.

### 2.4. Валидатор — [`course-bundle.utils.ts`](../src/app/entities/course/utils/course-bundle.utils.ts:448)

- типы/ISO-формат новых timestamps;
- уникальность `slug` в файле;
- `externalReferences` имеют `slug` или `title` + `fromRef`;
- «висячие» `prerequisiteRefs` без `externalReferences` — ошибка.

### 2.5. Импорт-адаптер — [`content-import-adapter.ts`](../src/app/shared/export/formats/json/content-import-adapter.ts:103)

1. [`mapCourse`](../src/app/shared/export/formats/json/content-import-adapter.ts:385): `practiceSettings` (сериализовать в JSON-строку), `requiredTier`, `createdAt`, `visibility`, `authoringIdea`, `ideaUpdatedAt`.
2. [`mapProgram`](../src/app/shared/export/formats/json/content-import-adapter.ts:404) / [`mapLesson`](../src/app/shared/export/formats/json/content-import-adapter.ts:424) / [`mapScenario`](../src/app/shared/export/formats/json/content-import-adapter.ts:441):
   - `slug: node.slug ?? node.naturalKey`;
   - `order: node.order ?? entry.index`;
   - `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility`;
   - `published` — только по политике backend (не форсировать `true`).
3. [`mapCard`](../src/app/shared/export/formats/json/content-import-adapter.ts:469): `createdAt`, `visibility`; `authoringIdea`/`ideaUpdatedAt` — в top-level поля DTO (не только `dataJson`).
4. [`buildCardDataJson`](../src/app/shared/export/formats/json/content-import-adapter.ts:490): оставить только kind-specific + `meta`; не дублировать поля, которые теперь есть в DTO.
5. `externalReferences` → warning до этапа C; не удалять молча.
6. Автор: не отправлять числовой `authorId`; `author.login` — из `bundle.course.author.login`.

### 2.6. ImportService / UI

- Показывать `warnings` импорта и экспорта (новые `CourseExportResponse.warnings`).
- Не форсировать `published=true`/`visibility=PUBLIC`; показывать предупреждение, если backend сделал черновик.
- `preserveTimestamps` — после этапа C.
- При `AUTHOR_UNRESOLVED` — показывать в диалоге.

## 3. Этап B/C: что блокирует полный lossless

| Ждём от backend | Что включим на фронте |
| --- | --- |
| `ProgramExport.order/requiredTier/authoringIdea/ideaUpdatedAt/prerequisiteProgramIds` | заполнение v4 program + prerequisiteRefs |
| `LessonExport.published/requiredTier` | v4 lesson + import |
| `ScenarioExport.order/requiredTier` | v4 scenario + import |
| `CardExport.published/requiredTier/appearance/meta` | v4 card + сохранение темы и pinyin/tones |
| `visibility` в export | round-trip видимости |
| `prerequisiteKeys`/`externalPrerequisites` в import | связывание prerequisites |
| `preserveTimestamps` | точные timestamps |

## 4. Тесты

1. `CourseExportResponse` → v4: все поля этапа A без `undefined`.
2. `Course.author.login` попадает в `sourceAuthor`/`author`.
3. `CardExport.content` парсится `CardBackendAdapter` без потерь; `tags`/`difficulty` нормализуются.
4. `warnings` бандла отображаются в UI экспорта.
5. Import: `practiceSettings`, `authoringIdea`, `ideaUpdatedAt`, `visibility`, `createdAt` уходят в запрос.
6. Import: `published` не форсируется; `author.login` передаётся.
7. Legacy mock-бандл (`CourseExportBundle`) продолжает работать.
8. Round-trip на эталоне после этапов B/C.

## 5. Definition of Done

- [ ] `getBundle` переведён на `CourseExportResponse` (generated endpoint).
- [ ] v4-типы расширены.
- [ ] Экспортёр заполняет все поля этапа A.
- [ ] Импорт-адаптер отправляет все поля этапа A.
- [ ] `warnings` экспорта/импорта отображаются.
- [ ] Legacy mock/`CourseExportBundle` не сломан.
- [ ] Тесты §4 зелёные.
- [ ] После этапов B/C — round-trip без потерь на эталонном файле.

## 6. Риски

| Риск | Митигация |
| --- | --- |
| Backend отдаёт только nested `programs[].lessons` | flatten в `getBundle` |
| `CardExport` без `meta`/`appearance` | запрос в backend (этап B), до этого — warning о потере |
| `published`/`visibility` принудительно черновые | показать warning, не скрывать |
| `author.login` не резолвится | показать `AUTHOR_UNRESOLVED` |
| `order` 0/1-based | использовать `node.order`, тест round-trip |
| Внешние prerequisites | до этапа C — warning, после — `externalPrerequisites` |
| Смешение `slug`/`naturalKey` | единый `readSlug` с fallback |

## 7. Контрольный чек-лист перед стартом

1. Скачать bundle курса `ru → perl`.
2. Убедиться, что в ответе есть `courses[].author.login`, `courses[].requiredTier`, `courses[].createdAt`.
3. Убедиться, что у program/lesson/scenario/card есть `slug`, `createdAt`.
4. Убедиться, что `CourseExportResponse.lessons/scenarios/cards` заполнены.
5. Только после этого — миграция `getBundle` и правки экспортёра.
