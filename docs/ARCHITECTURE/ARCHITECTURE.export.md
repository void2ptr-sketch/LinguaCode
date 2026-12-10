# ARCHITECTURE.export.md — Подсистема экспорта/импорта LinguaCode

> **Статус:** готово (Этап 1–7) · **Связанные документы:** [EXPORT-IMPORT.md](../FEATURES/EXPORT-IMPORT.md) · [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md) · [DOMAIN.md](../PRODUCT/DOMAIN.md) · [TASKS.md#экспортимпорт](../../TASKS.md#экспортимпорт)

## Обзор

Единая подсистема для экспорта и импорта всех сущностей LinguaCode (Card, Scenario, Lesson, Program, Course) в форматах PDF и JSON (CourseBundle). Заменяет разрозненные сервисы (`CoursePdfExportService`, `course-bundle-import.utils`, `course-import-dialog`) на модульную архитектуру.

## Цели

- **Единая точка** для всех импортов/экспортов в `shared/export/core/`
- **Модульность**: Card / Scenario / Lesson / Program / Course экспортируются независимо
- **Сокращение дублирования**: `CoursePdfExportService` (1189 строк) → adapter + renderers
- **Расширяемость**: новый формат = 2 файла (enricher + serializer)
- **Progress tracking**: сигналы прогресса для крупных экспортов
- **Import preview + rollback**: превью перед импортом, откат при конфликтах

## Структура проекта

```
src/app/shared/export/
├── core/                          # Domain-agnostic ядро
│   ├── export-pipeline.ts         # Orchestrator: extract → normalize → enrich → serialize
│   ├── import-pipeline.ts         # Импорт: parse → validate → normalize → persist
│   ├── entity-adapter.ts          # EntityAdapter<T> интерфейс
│   ├── format-adapter.ts          # FormatAdapter<T> интерфейс
│   ├── export-context.ts          # Context: entities, options, enriched data
│   ├── import-context.ts          # Context для импорта
│   ├── export-registry.ts         # Registry: adapters + format steps
│   ├── import-registry.ts         # Registry: import parsers + validators
│   └── index.ts
│
├── formats/                       # Format-специфичные шаги
│   ├── pdf/
│   │   ├── jspdf.types.ts         # jsPDFInstance, jsPDFConstructor
│   │   ├── pdf-enricher.ts        # TOC из authoring.idea, buildTOC
│   │   ├── card-renderers.ts      # 9 функций рендеринга карточек
│   │   ├── pdf-serializers.ts     # generatePdf, renderTitlePage, renderFooter
│   │   ├── pdf-adapter.ts         # PdfFormatAdapter
│   │   ├── pdf-registration.ts    # registerPdfFormat(), initPdfFormat()
│   │   └── index.ts
│   ├── json/
│   │   ├── coursebundle-v4.ts     # Transformer normalized → CourseBundle v4 (ID-less, default)
│   │   ├── coursebundle-v3.ts     # Transformer normalized → CourseBundle v3 (legacy node-scoped)
│   │   ├── coursebundle-v2.ts     # Transformer normalized → CourseBundle v2
│   │   ├── coursebundle-v1.ts     # Transformer normalized → CourseBundle v1
│   │   ├── json-serializers.ts    # JSON.stringify + Blob, parseCourseBundleRaw
│   │   ├── json-parsers.ts        # Парсеры: extractEntitiesFromBundle, parseScormExport
│   │   ├── content-import-adapter.ts # v4 (nested) → flat ContentImportRequest
│   │   ├── json-adapter.ts        # JsonFormatAdapter
│   │   └── index.ts
│   └── index.ts
│
├── types/                         # Domain-agnostic типы
│   ├── export.types.ts            # ExportFormat, ExportOptions, ExportScope, ExportResult, EntityKind
│   ├── import.types.ts            # ImportResult, ImportPreview, ImportMode, ImportTarget, ImportWarning, ImportStats
│   └── index.ts
│
├── services/                      # Angular-сервисы
│   ├── export.service.ts          # ExportService: pipeline orchestration, download
│   ├── import.service.ts          # ImportService: v4 → dryRun preview → backend import
│   ├── content-import-api.service.ts # Promise-фасад над POST /content/import
│   └── index.ts
│
└── ui/                            # UI-компоненты (FSD: shared/ui)
    └── export-tab/
        ├── export-tab.component.ts
        ├── export-tab.component.html
        ├── export-tab.component.scss
        └── index.ts
```

**Entity Adapters** в `entities/*/export.adapter.ts` — знают о доменных моделях, mapping-слой.

**GUI-компоненты** в `widgets/export-ui/` — переиспользуемые панели и диалоги.

## Архитектура слоёв

### `shared/export/core/` — domain-agnostic ядро

| Файл                 | Назначение                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `export-pipeline.ts` | Orchestrator: `runExportPipeline(registry, entityKind, entityId, format, options, allEntities)` |
| `import-pipeline.ts` | Orchestrator: `runImportPipeline(registry, file, format)`                                       |
| `entity-adapter.ts`  | Интерфейс `EntityAdapter<T>`: `extract()`, `normalize()`, `collectDependencyClosure()`          |
| `format-adapter.ts`  | Интерфейс `FormatAdapter<T>`: `enrich()`, `serialize()`                                         |
| `export-context.ts`  | `ExportContext`: entityKind, entityId, format, options, scope, entities, enriched, progress     |
| `export-registry.ts` | `ExportRegistry`: регистрация и получение Entity/Format адаптеров                               |
| `import-context.ts`  | `ImportContext`: file, format, parsed data                                                      |
| `import-registry.ts` | `ImportRegistry`: регистрация парсеров и валидаторов                                            |

**Зависимости:** ничего из `src/app` — только внешние пакеты.

### `shared/export/formats/` — format-специфичные шаги

#### PDF Format

| Файл                  | Назначение                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jspdf.types.ts`      | Типы `jsPDFInstance`, `jsPDFConstructor`                                                                                                                                               |
| `pdf-enricher.ts`     | `parseIdeaStages()`, `generateDefaultStages()`, `buildLessonPageMap()`, константы                                                                                                      |
| `card-renderers.ts`   | 9 функций рендеринга: `renderSelectCard`, `renderCodeSelectCard`, `renderMemoryCard`, `renderSymbolCard`, `renderOptionCard`, `renderKeyboardCard`, `renderDrawCard`, `renderToneCard` |
| `pdf-serializers.ts`  | `describeCardForPdf()`, `generatePdf()`, `buildPdfTocSections()`, `renderTitlePage()`, `renderCard()`, `renderFooter()`, `CardEntry`, `PdfTocLesson/Scenario/Card`                     |
| `pdf-adapter.ts`      | `PdfFormatAdapter` с методами `enrich(context, options)` и `serialize(context)`                                                                                                        |
| `pdf-registration.ts` | `registerPdfFormat()`, `initPdfFormat()` — регистрация в ExportRegistry                                                                                                                |

#### JSON Format

| Файл                  | Назначение                                                                       |
| --------------------- | -------------------------------------------------------------------------------- |
| `coursebundle-v4.ts`  | `transformToV4()`: normalized → CourseBundle v4 (ID-less; **по умолчанию**)      |
| `coursebundle-v3.ts`  | `transformToV3()`: normalized → CourseBundle v3 (legacy, node-scoped)            |
| `coursebundle-v2.ts`  | `transformToV2()`: normalized → CourseBundle v2 (legacy)                         |
| `coursebundle-v1.ts`  | `transformToV1()`: normalized → CourseBundle v1 (legacy)                         |
| `json-serializers.ts` | `JSON.stringify` + Blob download; `parseCourseBundleRaw`/`parseCourseBundleFile` |
| `json-parsers.ts`     | `extractEntitiesFromBundle()` (v1–v4), `parseScormExport()`                      |
| `json-adapter.ts`     | `JsonFormatAdapter`: выбор версии, `enrich()`/`serialize()`                      |

**FSD-зависимости:** `formats/` импортирует `CourseBundle` типы из `entities/course/utils/` — это mapping-слой, допустимый в FSD. eslint и audit-fsd имеют исключения для `shared/export/formats/`.

### `shared/export/services/` — Angular-сервисы

#### ExportService

```typescript
@Injectable({ providedIn: 'root' })
export class ExportService {
  readonly loading = signal(false);
  readonly progress = signal<ExportProgress>({ percent: 0, status: 'idle' });
  readonly error = signal<string | null>(null);

  async export(entityKind, entityId, format, options: ExportOptions): Promise<ExportResult>;
  async exportCoursePdf(courseId, withHints): Promise<ExportResult>;
  async exportCourseJson(courseId, version: ExportBundleVersion = 'v4'): Promise<ExportResult>;
  async exportEntityJson(
    entityKind,
    entityId,
    options: ExportOptions | ExportBundleVersion = {},
  ): Promise<ExportResult>;
  async exportScorm(entityKind, entityId, options: ExportOptions = {}): Promise<ExportResult>;
}
```

`exportScorm()` выгружает SCORM-пакет через backend (`GET /scorm/export/courses/:id?format=zip`) и сохраняет его как `<title>-scorm.zip` (picker с типом `application/zip`). Для вложенных узлов предварительно резолвится родительский курс.

`ExportBundleVersion = 'v1' | 'v2' | 'v3' | 'v4'`. Если версия не задана, `ExportService` и [`JsonFormatAdapter`](../../src/app/shared/export/formats/json/json-adapter.ts:66) подставляют `'v4'`; явные `v1`/`v2`/`v3` сохраняются для обратной совместимости.

**Контракт области экспорта (`ExportScope`):**

```typescript
export type ExportScope = {
  kind: 'course' | 'program' | 'lesson' | 'scenario' | 'card';
  id: string;
  title: string;
  ancestors?: {
    course?: { id: string; title: string };
    program?: { id: string; title: string };
    lesson?: { id: string; title: string };
    scenario?: { id: string; title: string };
  };
};
```

`ExportScope` передаётся в `options.scope` и протягивается по цепочке
`ExportOptions` → `ExportContext.scope` → `runExportPipeline()` → `PdfFormatAdapter.enrich()/serialize()` и
`JsonFormatAdapter.enrich()/serialize()`.
Если `scope` не задан, `ExportService.export()` выводит минимальную корневую область из загруженных сущностей (обратная совместимость); названия предков при этом отдельно не запрашиваются.

- **PDF** использует `scope` для заголовка, оглавления и имени файла.
- **JSON v4** использует `scope`, `context.ancestors` и `context.entityKind` для построения node-scoped ID-less пакета (см. [CourseBundle v4](#coursebundle-v4-id-less)).
- **JSON v3** — legacy node-scoped с ID (см. [Node-scoped JSON export (legacy v3)](#node-scoped-json-export-legacy-v3)).
- **JSON v1/v2** сохраняют прежнее поведение и `scope` не читают.

**Сбор поддерева по kind (`fetchAllEntities`):**

| Корень     | Источники загрузки                                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `course`   | `coursesApi.getBundle(courseId)` — без изменений                                                                                                                                                            |
| `program`  | `programsApi.getById` + `lessonsApi.getByProgramId`; сценарии — merge `scenariosApi.getByLessonId` и `scenariosApi.getByIdBatch(lesson.scenarioIds)`; карточки — `cardsApi.getByIds` для `fixed`/`snapshot` |
| `lesson`   | `lessonsApi.getById` + тот же merge сценариев; карточки — `cardsApi.getByIds` для `fixed`/`snapshot`                                                                                                        |
| `scenario` | `scenariosApi.getById` + карточки из `fixed`/`snapshot`                                                                                                                                                     |
| `card`     | `cardsApi.getById`; названия предков — из `scope.ancestors`                                                                                                                                                 |

Все коллекции дедуплицируются по `id`. Entity-адаптеры используют `programIds`/`lessonIds`/`scenarioIds`/`cardIds` только для порядка и приоритета: фактически загруженные дети не отбрасываются, даже если ID-массив устарел.

**Pipeline:**

1. `fetchAllEntities(entityKind, entityId)` — загружает поддерево выбранного узла через API
2. `options.scope ?? deriveScope(...)` — определяет область экспорта и передаёт её в `runExportPipeline()`
3. `runExportPipeline(registry, entityKind, entityId, format, resolvedOptions, allEntities)` — запускает extract → normalize → enrich → serialize
4. `downloadBlob(result.blob, result.fileName)` — скачивает результат

**Зависимости:** `CoursesApiService`, `ScenariosApiService`, `LessonsApiService`, `CardsApiService`, `ProgramsApiService`.

#### ImportService

```typescript
@Injectable({ providedIn: 'root' })
export class ImportService {
  readonly loading = signal(false);
  readonly previewState = signal<ImportPreview | null>(null);
  readonly error = signal<string | null>(null);

  async preview(file: File | Blob, target?: ImportTarget | null): Promise<ImportPreview | null>;
  async confirmImport(preview: ImportPreview): Promise<ImportResult>;
  async canImport(target: ImportTarget | null): Promise<boolean>;
}
```

**Pipeline:**

1. `parseCourseBundleFile(file)` — только `formatVersion === 4`; legacy v1–v3 отклоняются.
2. `validateCourseBundle(bundle)` — ID-less контракт v4.
3. `validateTarget(bundle, target)` — `root.kind` обязан совпадать с `target.kind`; для `course` target не нужен.
4. `resolveLanguagePairId(bundle)` — `{ known, learning }` → `languagePairsApi.listAll()` → `languagePairId`.
5. `buildContentImportRequest(bundle, { target, dryRun, languagePairId })` — плоский `ContentImportRequest` (см. [content-import-adapter](#адаптер-v4--contentimportrequest)).
6. `ContentImportApiService.import(request)` — `POST /api/v1/content/import`; `dryRun=true` для preview, `dryRun=false` для записи.
7. `preview()` сохраняет `pending` (bundle + target + languagePairId + criteriaPolicy) и возвращает `ImportPreview`; `confirmImport()` проверяет, что передан тот же preview, и выполняет запись.

`canImport(target)` проверяет `CREATE_CHILD` на родителе через `ContentAccessService` (`GET /content/{entityType}/accessible`). Для `course` проверка не выполняется; при ошибке ACL — fail-open (backend вернёт `403`). `rollback` удалён: импорт атомарен на backend.

#### `content-import-adapter.ts` — адаптер v4 → ContentImportRequest

`buildContentImportRequest(bundle, options)` — единственное место маппинга вложенного v4 в плоский контракт backend:

| Шаг        | Что делает                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Индексация | Обходит дерево, вычисляет `ref` по позиции (`p0`, `p0/l0`, `p0/l0/s0`, `p0/l0/s0/c0`, detached — `.../d0`)                                          |
| Поддерево  | `selectSubtree()` оставляет только `root` и его потомков; предки из файла не импортируются                                                          |
| Узлы       | `mapCourse/mapProgram/mapLesson/mapScenario/mapCard` → `key`/`parentKey`, `order` = 0-based индекс, `published`, `requiredTier`, `languagePairId`   |
| Сценарий   | `cardSource` копируется как есть; `cardKeys` — `ref` вложенных карточек; для `criteria` карточки включаются только при `criteriaPolicy === 'fixed'` |
| Карточка   | `dataJson` = kind-specific поля + `meta` + `authoringIdea`/`ideaUpdatedAt`; `tags` из `card.tags` или `card.meta.tags`; `scenarioKey` = родитель    |
| Target     | `program → { type: 'COURSE', id: courseId }`, `lesson → PROGRAM`, `scenario → LESSON`, `card → SCENARIO` (`CARD` запрещён)                          |

Локальные предупреждения: `EXTERNAL_REFERENCES_IGNORED`, `DETACHED_ROOT`, `CRITERIA_POLICY_APPLIED`, `LANGUAGE_PAIR_UNRESOLVED` (из сервиса).

### `entities/*/export.adapter.ts` — Entity Adapters

| Адаптер           | Назначение                                                                     | Зависимости                              |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------------------------- |
| `CardAdapter`     | `extract(cards)`, `normalize(cards)`, `collectDependencyClosure` (Card — leaf) | CardRepository (для разрешения card IDs) |
| `ScenarioAdapter` | `extract(scenarios)`, `normalize(scenarios)`, `collectDependencyClosure`       | CardRepository (для cardSource.cardIds)  |
| `LessonAdapter`   | `extract(lessons)`, `normalize(lessons)`, `collectDependencyClosure`           | ScenarioRepository                       |
| `ProgramAdapter`  | `extract(programs)`, `normalize(programs)`, `collectDependencyClosure`         | LessonRepository                         |
| `CourseAdapter`   | `extract(course)`, `normalize(course)`, `collectDependencyClosure`             | ProgramRepository (рекурсивно)           |

**FSD:** Adapters живут в `entities/*/` — они знают о доменных моделях, это mapping-слой, допустимый в FSD.

### `widgets/export-ui/` — GUI-компоненты

| Компонент        | Назначение                                                       |
| ---------------- | ---------------------------------------------------------------- |
| `export-dialog/` | Параметризованный диалог для SCORM и импорта (preview + confirm) |
| `import-dialog/` | Диалог импорта: выбор файла, preview, подтверждение              |
| `export-button/` | Универсальная кнопка экспорта для builder-диалогов               |
| `export-tab/`    | Tab-панель для встраивания в `ExplorerDetailComponent`           |

## Pipeline: Extract → Normalize → Enrich → Serialize

```
1. EXTRACT: EntityAdapter.collectDependencyClosure(type, id)
   → flat maps: { courses, programs, lessons, scenarios, cards }
   → реализовано в entities/*/export.adapter.ts

2. NORMALIZE: EntityAdapter.normalize(entities)
   → normalized entities with consistent shape
   → реализовано внутри collectDependencyClosure

3. ENRICH: FormatAdapter.enrich(context, format)
   → format-specific enrichment; context.scope и context.ancestors доступны адаптеру
   → PDF: documentTitle/root scope, buildPdfTocSections() (root-agnostic)
   → JSON: CourseBundle v1–v4 transformer (v4 — ID-less node-scoped, default)

4. SERIALIZE: FormatAdapter.serialize(context, format)
   → Blob / ZIP / JSON string
```

`scope` создаётся в `ExportService` и проходит через весь пайплайн: `runExportPipeline()` кладёт его в `ExportContext`, а `PdfFormatAdapter.enrich()`/`serialize()` используют для заголовка документа, оглавления и имени файла. Для JSON v3/v4 [`runExportPipeline`](../../src/app/shared/export/core/export-pipeline.ts:79) дополнительно заполняет `ExportContext.ancestors` из `allEntities`, чтобы `JsonFormatAdapter` мог встроить полную цепочку предков, не расширяя `ExtractedEntities` (PDF-поведение не меняется).

## Зависимости между сущностями

```
Course
  └── Program[]
       └── Lesson[]
            └── Scenario[]
                 └── Card[] (fixed cardSource.cardIds)
```

Каждый уровень подтягивает все дочерние сущности через `collectDependencyClosure`.

`ExportService.fetchAllEntities()` собирает поддерево от выбранного корня: `course` — через `getBundle`, `program`/`lesson`/`scenario`/`card` — через точечные API-запросы с merge сценариев (`getByLessonId` + `getByIdBatch`) и загрузкой карточек `fixed`/`snapshot`. Для не-course корней дополнительно загружается цепочка предков (см. [CourseBundle v4](#coursebundle-v4-id-less) и [legacy v3](#node-scoped-json-export-legacy-v3)); предки попадают в `allEntities`, но entity-адаптеры не включают их в `ExtractedEntities` — они доступны только через `ExportContext.ancestors`.

## Node-scoped JSON export (legacy v3)

> **Статус:** legacy. v3 остаётся читаемым и импортируемым, но JSON-экспорт по умолчанию — v4. Актуальный контракт — [CourseBundle v4](#coursebundle-v4-id-less) и [`COURSE-BUNDLE-V4.md`](../FORMATS/COURSE-BUNDLE-V4.md).

### Goals

- Каждая кнопка `file_download` в `Проводнике контента` (`Курс`, `Программа`, `Урок`, `Сценарий`, `Карточка`) скачивает JSON, ограниченный выбранным узлом: сам узел + все потомки + минимальная цепочка предков, необходимых для воссоздания БД.
- Форма payload зависит только от `root.kind`.
- Файл самодостаточен: ни одна ссылка не указывает на сущность вне файла (кроме явно помеченных `externalReferences`).
- Тот же файл является эталонным seed/mock-форматом для `public/data/export/*.json` и будущего `file_upload`-импорта.
- Все форматы продолжают идти через единый pipeline `shared/export/**`; второго пути экспорта нет.

### Decision: envelope `formatVersion: 3`

Почему v3, а не additive-v2:

- v3 делает `scope`, `root`, `sourceOrder`, `externalReferences`, `detachedCards` и авторитетные ID-массивы частью контракта — потребитель может их валидировать.
- v2 остаётся читаемым и не меняется; v1 остаётся читаемым. v3 структурно совместим с v2 (`course` + `programs[]` nesting) плюс явные метаданные, поэтому будущий импорт переиспользует обход `extractFromV2()`.
- Файл всегда содержит полный `course`-контекст, поэтому контракт seed-normalizer (`bundle.course` + `programs[]`) продолжает работать после добавления ветки v3.

Типы (добавляются в `src/app/entities/course/utils/course-bundle.types.ts`):

```ts
export type CourseBundleEntityKind = 'course' | 'program' | 'lesson' | 'scenario' | 'card';

export type CourseBundleScopePathEntry = {
  kind: CourseBundleEntityKind;
  id: string;
  title: string;
};

export type CourseBundleScope = {
  kind: CourseBundleEntityKind;
  id: string;
  title: string;
  /** course → ... → root (включительно). */
  path: CourseBundleScopePathEntry[];
  /** course → ... → parent (без root). */
  ancestors: CourseBundleScopePathEntry[];
  /** Только для card-root: как карточка прикреплена к родительскому сценарию. */
  cardAttachment?: 'cardSource' | 'detached';
};

export type CourseBundleRoot = {
  kind: CourseBundleEntityKind;
  id: string;
  title: string;
  courseId: string;
  programId?: string;
  lessonId?: string;
  scenarioId?: string;
  /** true, если card-root экспортирована отдельно от criteria-сценария. */
  detached?: boolean;
};

export type CourseBundleExternalReference = {
  kind: 'program' | 'lesson' | 'card';
  id: string;
  relation: 'prerequisiteProgram' | 'prerequisiteLesson' | 'cardUsedByScenario';
  fromId: string;
};

export type CourseBundleStats = {
  programs: number;
  lessons: number;
  scenarios: number;
  cards: number;
};

export type CourseBundleV3 = {
  formatVersion: 3;
  exportedAt: string;
  sourceAuthorId?: string;
  scope: CourseBundleScope;
  root: CourseBundleRoot;
  /** Полный course-контекст (root или предок), programIds отфильтрован. */
  course: Course;
  /** Только экспортируемое поддерево; предки-обёртки включены. */
  programs: ProgramBundle[];
  /** Производная проекция cards[].meta: cardId → meta. */
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
  externalReferences: CourseBundleExternalReference[];
  /** Только для card-root под criteria-сценарием. */
  detachedCards?: CardBundle[];
  stats: CourseBundleStats;
};
```

`CourseBundleV2 = CourseBundle` (alias для обратной совместимости). В `ProgramBundle`, `LessonBundle`, `ScenarioBundle`, `CardBundle` добавляется опциональное поле `sourceOrder?: number`. `CourseBundleTyped = CourseBundleV1 | CourseBundle | CourseBundleV3`.

### Payload per root kind

| Root kind  | course                 | programs[]          | lessons[]          | scenarios[]          | cards[]      | course.programIds          | program.lessonIds         | lesson.scenarioIds          | scenario.cardSource.cardIds                                                      |
| ---------- | ---------------------- | ------------------- | ------------------ | -------------------- | ------------ | -------------------------- | ------------------------- | --------------------------- | -------------------------------------------------------------------------------- |
| `course`   | root course (full)     | все из closure      | все                | все                  | все          | все включённые program IDs | все включённые lesson IDs | все включённые scenario IDs | отфильтрованы до включённых карточек                                             |
| `program`  | ancestor course (full) | только root program | все его lessons    | все                  | все          | `[root.programId]`         | все включённые lesson IDs | все включённые scenario IDs | отфильтрованы                                                                    |
| `lesson`   | ancestor course        | ancestor program    | только root lesson | все его scenarios    | все          | `[ancestor.programId]`     | `[root.lessonId]`         | все включённые scenario IDs | отфильтрованы                                                                    |
| `scenario` | ancestor course        | ancestor program    | ancestor lesson    | только root scenario | его карточки | `[ancestor.programId]`     | `[ancestor.lessonId]`     | `[root.scenarioId]`         | отфильтрованы; `criteria` без изменений                                          |
| `card`     | ancestor course        | ancestor program    | ancestor lesson    | ancestor scenario    | root card    | `[ancestor.programId]`     | `[ancestor.lessonId]`     | `[ancestor.scenarioId]`     | `fixed`/`snapshot`: `[root.cardId]`; `criteria`: без изменений + `detachedCards` |

Общее для всех корней:

- `scope.path` = `course → ... → root`, `scope.ancestors` = `path` без последнего элемента.
- `root` = координаты выбранного узла; `courseId` обязателен, остальные — по наличию.
- `sourceAuthorId` = `course.authorId` (fallback `options.sourceAuthorId`).
- `exportedAt` = `new Date().toISOString()`.
- `stats` = количество включённых сущностей.

### Ancestor policy

- `course` — без предков.
- `program` — course.
- `lesson` — course + program.
- `scenario` — course + program + lesson.
- `card` — course + program + lesson + scenario.

Предки включаются как полные доменные объекты с той же конвенцией опускания избыточных parent-ref, что и во v2-обёртках:

- `Program` опускает `courseId`; `Lesson` — `programId`/`courseId`; `Scenario` — `lessonId`/`courseId`/`programId`; `Card` — `courseId`/`programId`/`lessonId`/`scenarioId`. Цепочка родителей явно лежит в `scope.path`/`root`.
- `course` — верхнеуровневый, поэтому сохраняет все поля.

Дочерние ID-массивы предков фильтруются до экспортируемого поддерева:

- `course.programIds` — только экспортированные program IDs.
- `program.lessonIds` — только экспортированные lesson IDs.
- `lesson.scenarioIds` — только экспортированные scenario IDs.
- `scenario.cardSource.cardIds` (`fixed`/`snapshot`) — только экспортированные card IDs; `criteria` сохраняет отсутствие статических ID.
- `prerequisiteProgramIds` / `prerequisiteLessonIds` — только ID, присутствующие в файле; внешние удаляются из массива и записываются в `externalReferences`.

Если предок отсутствует (не загружен и нет в `scope.ancestors`), экспорт падает с `ExportAncestorMissingError { kind, id, rootKind, rootId }`; частичный файл не создаётся.

### Descendant closure

- Closure строится по фактически загруженным сущностям, а не только по ID-массивам (контракт `orderEntitiesByIds`). Загруженные, но отсутствующие в исходном ID-массиве дети **дописываются** в конец массива в детерминированном порядке.
- `fixed`: включаются все `cardSource.cardIds`; `cards[]` и `cardSource.cardIds` согласованы.
- `snapshot`: включаются `cardIds`, `criteria`, `limit`, `frozenAt`; `cardIds` фильтруются до включённых карточек.
- `criteria`: включается определение сценария (`criteria`, `limit`, `sort`, `seed`) и **ноль** статических карточек; `cards[] = []`.
- Shared cards: карточка встраивается ровно один раз глобально (первое DFS-вхождение); остальные сценарии внутри поддерева сохраняют её ID в `cardSource.cardIds`. Сценарии вне поддерева не экспортируются — их использование находится вне scope и не является dangling-ссылкой в этом файле.
- Prerequisites вне поддерева: удаляются из авторитетного массива и записываются в `externalReferences`.
- Card-root под `criteria`-сценарием: `scenario.cardSource` остаётся `criteria`; карточка экспортируется в `detachedCards[]`, `root.detached = true`, `scope.cardAttachment = 'detached'`. Импорт должен создать карточку со `scenarioId` из `root.scenarioId`, не меняя `cardSource`.

### ID arrays are canonical

- `course.programIds`, `program.lessonIds`, `lesson.scenarioIds`, `scenario.cardSource.cardIds` — авторитетны для состава и порядка.
- `programs[].lessons[].scenarios[].cards[]` — денормализованное представление того же набора; каждая сущность присутствует ровно один раз глобально.
- Трансформер обязан **пересобирать** ID-массивы из включённого набора, не копировать устаревшие исходные массивы и не терять загруженные сущности. Это соответствует `entity-ordering.ts`.
- Любой ID в авторитетном массиве разрешается ровно в одну встроенную сущность соответствующего kind.

### Order rules

- Wrapper `order` — непрерывный `0..n-1` внутри экспортируемого родителя; относительный порядок сохраняется (`entity.order`, затем исходный индекс как tiebreaker).
- `entity.order` для program/lesson/scenario/card равен wrapper `order`.
- `sourceOrder` на каждой обёртке хранит исходный порядок для lossless re-import.
- `course.order` сохраняется как есть (course не является ребёнком в файле).
- Shared card: `card.order` — порядок в owning-сценарии (первое вхождение); порядок связи в других сценариях задаётся последовательностью их `cardSource.cardIds`.

### Metadata

- `cards[].meta` — канонический источник. Приоритет слияния: `card.meta` > `bundle.cardIndexMeta` (course-root) > `loadCardIndexMetaOverrides()` (локальный overlay) > извлечение из `card.promptLexeme` > `{ pinyin: null, tones: null }`.
- `pinyin` и `tones` — всегда присутствующие ключи; отсутствующие значения нормализуются в `null` (обязательно для zh).
- Верхнеуровневый `cardIndexMeta` — производная проекция: ровно `{ [card.id]: cards[].meta }`; независимым источником истины не является.
- `sourceAuthorId` = `options.sourceAuthorId ?? course.authorId`.
- `exportedAt` = ISO timestamp.

### File name

`<kind>-<slug>-<YYYYMMDD>.json`

- `kind` = `root.kind`.
- `slug` = первое непустое из: `rootEntity.slug` (санитизированный), ASCII-slug из `root.title` (lowercase, `[a-z0-9-]`, максимум 48 символов), санитизированный `root.id`.
- Если всё пусто — `export`.
- Примеры: `course-course-zh-a1-20261120.json`, `program-course-zh-a1-program-20261120.json`, `lesson-lesson-zh-greetings-20261120.json`.
- `getExportFileName()` продолжает работать для v1/v2; для v3/v4 используется [`getScopedJsonFileName`](../../src/app/shared/export/formats/json/json-serializers.ts:99).

### Scope propagation

Точные изменения:

- `ExportOptions.bundleVersion?: ExportBundleVersion` (`'v1' | 'v2' | 'v3' | 'v4'`).
- `ExportContext.ancestors: ExportAncestors` — `{ course?, program?, lesson?, scenario? }` из `NormalizedEntity`.
- `ExportService.exportEntityJson(entityKind, entityId, options?: ExportOptions | ExportBundleVersion)`: строковый третий аргумент нормализуется в `{ bundleVersion }`; по умолчанию `v4`; `scope` и `sourceAuthorId` пробрасываются.
- `ExportService.exportCourseJson(courseId, version: ExportBundleVersion = 'v4')`.
- `ExportService.fetchAllEntities()` для не-course корней загружает предков (см. таблицу ниже) и кладёт их в тот же `allEntities`; entity-адаптеры фильтруют потомков по `_id` и **не** добавляют предков в `ExtractedEntities`.
- `runExportPipeline()` заполняет `context.ancestors` из `allEntities` + `scope` + полей root-сущности перед `formatAdapter.enrich()`.
- `JsonFormatAdapter.enrich(context, options)` читает `context.scope`, `context.entityKind`, `context.entityId`, `context.ancestors` и выбирает v1/v2/v3/v4.
- `transformToV4(entities, ancestors, scope, entityKind, entityId, options): CourseBundleV4`; `transformToV3(...)` сохранён для legacy.
- `getExportFileName()` остаётся для v1/v2; `getScopedJsonFileName()` — для v3/v4.
- `EntityAdapter.collectDependencyClosure(id, allEntities)` во всех пяти адаптерах обязан учитывать `id` (root-фильтрация), чтобы движок был корректен даже при полном каталоге в `allEntities`.

Ancestor loading:

| Root kind  | Откуда берутся предки                                                    |
| ---------- | ------------------------------------------------------------------------ |
| `course`   | нет                                                                      |
| `program`  | `coursesApi.getById(program.courseId)` — используются только поля course |
| `lesson`   | `programsApi.getById(lesson.programId)` + course                         |
| `scenario` | `lessonsApi.getById(scenario.lessonId)` + program + course               |
| `card`     | `scenariosApi.getById(card.scenarioId)` + lesson + program + course      |

Fallback: сначала поля сущности, затем `scope.ancestors`. Отсутствие предка — ошибка, а не частичный файл.

### Invariants

1. **Self-contained**: всё необходимое для воссоздания экспортируемого поддерева есть в файле.
2. **No dangling refs**: каждый ID в `course.programIds`, `program.lessonIds`, `lesson.scenarioIds`, `scenario.cardSource.cardIds`, `detachedCards[].card.id` разрешается ровно в одну встроенную сущность; prerequisite-массивы содержат только встроенные ID.
3. **Global uniqueness**: каждая пара `(kind, id)` встречается ровно один раз (повторяются только ссылки).
4. **Deterministic order**: DFS в порядке ID-массивов; дописанные сущности — по `sourceOrder`/`order`/исходному индексу; `order` непрерывен от 0.
5. **Metadata completeness**: у каждой карточки есть ключи `meta.pinyin` и `meta.tones` (значения могут быть `null`); верхнеуровневый `cardIndexMeta` равен проекции `cards[].meta`.
6. **Scope consistency**: `scope.kind/id` = `root.kind/id`; `scope.path` заканчивается root; `scope.ancestors` = `path` без последнего элемента.
7. **No unrelated entities**: только root + потомки + цепочка предков; соседние поддеревья отсутствуют.

### Migration note (v3 → v4)

- `json-parsers.ts`: [`extractEntitiesFromBundle`](../../src/app/shared/export/formats/json/json-parsers.ts:196) поддерживает v1–v4; v3-обход (`extractFromV3`) сохранён для чтения legacy.
- `course-catalog-state.ts`: [`isExportFormat`](../../src/app/entities/course/utils/course-catalog-state.ts:448) принимает `formatVersion` 2 и 4; [`normalizeExportCourseCatalog`](../../src/app/entities/course/utils/course-catalog-state.ts:483) для v4 делегирует в [`importCourseBundleV4`](../../src/app/entities/course/utils/course-bundle-v4-import.ts:69).
- `public/data/export/*.json`: v2/v3-файлы остаются валидными; новые экспорты — v4.
- `ExportService.exportEntityJson('course', id)` по умолчанию отдаёт v4; для legacy можно явно передать `{ bundleVersion: 'v3' }`.

## CourseBundle v4 (ID-less)

> **Полный контракт:** [`COURSE-BUNDLE-V4.md`](../FORMATS/COURSE-BUNDLE-V4.md) — типы, инварианты, примеры, маппинг v2/v3 → v4, план импорта. Ниже — только привязка к архитектуре и коду.

### Типы

Все типы живут в [`course-bundle.types.ts`](../../src/app/entities/course/utils/course-bundle.types.ts:359):

| Тип                    | Назначение                                                                                                       | Ссылка                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `CourseBundleV4`       | Корневой пакет: `formatVersion: 4`, `scope`, `root`, `course`, `externalReferences?`, `detachedCards?`, `stats?` | [`CourseBundleV4`](../../src/app/entities/course/utils/course-bundle.types.ts:531)       |
| `ProgramNodeV4`        | Программа: `ref?`, `naturalKey?`, `prerequisiteRefs?`, `lessons[]`                                               | [`ProgramNodeV4`](../../src/app/entities/course/utils/course-bundle.types.ts:439)        |
| `LessonNodeV4`         | Урок: `ref?`, `prerequisiteRefs?`, `scenarios[]`                                                                 | [`LessonNodeV4`](../../src/app/entities/course/utils/course-bundle.types.ts:422)         |
| `ScenarioNodeV4`       | Сценарий: `cardSource`, `cards[]`                                                                                | [`ScenarioNodeV4`](../../src/app/entities/course/utils/course-bundle.types.ts:408)       |
| `CardNodeV4`           | Карточка: `ref?`, `slug?`, `kind`, `meta?`, kind-specific поля                                                   | [`CardNodeV4`](../../src/app/entities/course/utils/course-bundle.types.ts:381)           |
| `ScenarioCardSourceV4` | `fixed` / `snapshot` / `criteria` (`resolvable: false`)                                                          | [`ScenarioCardSourceV4`](../../src/app/entities/course/utils/course-bundle.types.ts:360) |
| `CourseBundleScopeV4`  | `kind`, `ref`, `title`, `path[]`, `ancestors[]`, `cardAttachment?`                                               | [`CourseBundleScopeV4`](../../src/app/entities/course/utils/course-bundle.types.ts:482)  |
| `CourseBundleRootV4`   | `kind`, `ref`, `title`, `detached?`                                                                              | [`CourseBundleRootV4`](../../src/app/entities/course/utils/course-bundle.types.ts:495)   |

`CourseBundleTyped = CourseBundleV1 | CourseBundle | CourseBundleV3 | CourseBundleV4` ([`CourseBundleTyped`](../../src/app/entities/course/utils/course-bundle.types.ts:548)).

### Pipeline

```
ExportService.exportEntityJson(kind, id, options?)     // default bundleVersion = 'v4'
  → runExportPipeline(...)                              // ancestors для v3/v4
  → JsonFormatAdapter.enrich(context, options)          // version ?? 'v4'
  → transformToV4(entities, ancestors, scope, kind, id)
  → JsonFormatAdapter.serialize(context)
```

| Шаг                         | Файл                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| Публичный API, default `v4` | [`export.service.ts:197`](../../src/app/shared/export/services/export.service.ts:197)     |
| Сбор предков для v3/v4      | [`export-pipeline.ts:79`](../../src/app/shared/export/core/export-pipeline.ts:79)         |
| Выбор ветки `v4`            | [`json-adapter.ts:66`](../../src/app/shared/export/formats/json/json-adapter.ts:66)       |
| Трансформер                 | [`coursebundle-v4.ts:70`](../../src/app/shared/export/formats/json/coursebundle-v4.ts:70) |
| Сериализация/имя файла      | [`json-serializers.ts`](../../src/app/shared/export/formats/json/json-serializers.ts:99)  |

`transformToV4` строит вложенное дерево и **не эмитит** ключей, матчащих `^id$|Id$`; `ref` вычисляется из позиции (`p0`, `p0/l2`, `p0/l2/s1`, `p0/l2/s1/c0`), `prerequisiteRefs` резолвятся в файле, `cardSource` не содержит `cardIds`.

### Node-scoped v4 и `externalReferences`

- `scope.path` — `course → ... → root` из `{ kind, ref, title }`; `scope.ancestors` — `path.slice(0, -1)`.
- `root` — `{ kind, ref, title, detached? }`; `scope.kind/ref` совпадают с `root`.
- Узлы-предки усечены до одного ребёнка на каждом уровне; их `ref` отражают позицию в **усечённом** файле.
- Всё, что за пределами поддерева, выносится в `externalReferences`: `{ kind, slug?, title, relation, fromRef }` — без ID.
- card-root под `criteria`-сценарием: `cards: []`, карточка в `detachedCards[]`, `root.detached = true`, `scope.cardAttachment = 'detached'`; `scenario.cardSource` остаётся `criteria`.
- Политики внешних ссылок: `skip` (по умолчанию), `fail`, `placeholder` (узел `placeholder: true`).

### Парсинг и in-app импорт

| Шаг                          | Код                                                                                                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Разбор `formatVersion` 1–4   | [`parseCourseBundleRaw`](../../src/app/shared/export/formats/json/json-serializers.ts:120), [`parseCourseBundleFile`](../../src/app/shared/export/formats/json/json-serializers.ts:162) |
| Валидация ID-less контракта  | [`validateCourseBundle`](../../src/app/entities/course/utils/course-bundle.utils.ts:319)                                                                                                |
| Preview (dry-run)            | [`ImportService.preview`](../../src/app/shared/export/services/import.service.ts:87)                                                                                                    |
| Адаптер v4 → плоский request | [`buildContentImportRequest`](../../src/app/shared/export/formats/json/content-import-adapter.ts:103)                                                                                   |
| Вызов backend                | [`ContentImportApiService.import`](../../src/app/shared/export/services/content-import-api.service.ts:26)                                                                               |
| Запись (confirm)             | [`ImportService.confirmImport`](../../src/app/shared/export/services/import.service.ts:184)                                                                                             |

Production-импорт из Проводника не пишет в overlay: backend одной транзакцией создаёт `Course`/`Program`/`Lesson`/`Scenario`/`Card` parent-first, генерирует ID, восстанавливает `programIds`/`lessonIds`/`scenarioIds`/`cardSource` и записи `content_hierarchy`, затем возвращает `created`/`stats`/`warnings`.

Overlay-путь [`importCourseBundleV4`](../../src/app/entities/course/utils/course-bundle-v4-import.ts:69) + `CourseBuilderStore.importCourseBundle` остаётся для конструктора курсов, mock и тестов: два прохода, карта `ref → localId`, локальные ID генерируются (`crypto.randomUUID()`), `ref` в `id` не записывается.

### Валидация

[`validateCourseBundleV4`](../../src/app/entities/course/utils/course-bundle.utils.ts:366) вызывается до импорта (и в `ImportService.preview`, и в скриптах). Основные коды:

| Код                   | Условие                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `V4_ID_FIELD`         | Ключ матчит `^id$\|Id$` на любой глубине                                                            |
| `V4_DANGLING_REF`     | `prerequisiteRefs[]` не резолвится и нет `externalReferences`                                       |
| `V4_DUPLICATE_REF`    | Два узла с одинаковым `ref`                                                                         |
| `V4_INVALID_CRITERIA` | `criteria.resolvable !== false`                                                                     |
| `V4_INVALID_SNAPSHOT` | `snapshot` без `frozenAt`                                                                           |
| `V4_SCOPE_MISMATCH`   | `scope.kind/ref !== root.kind/ref`, `path` не заканчивается root, `ancestors !== path.slice(0, -1)` |

Дополнительно: `V4_INVALID_REF`, `V4_UNSUPPORTED_VERSION`, `V4_META_REQUIRED`, `V4_ORDER_IGNORED` (warning), `V4_STATS_MISMATCH` (warning).

### Импорт в БД

| Скрипт                                                                          | Функция                                               |
| ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [`import-course-bundle.mjs`](../../scripts/import/import-course-bundle.mjs:319) | `validateV4Bundle` + `normalizeForSeed` (seed-файлы)  |
| [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:189)                   | `flattenV4Bundle`: seed-ID = `<slug>-<ref>`           |
| [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:184)     | `flatten_v4_bundle`: тот же детерминированный seed-ID |

ID из файла не используются. Целевой алгоритм импорта в БД — parent-first `INSERT ... RETURNING id`, карта `ref → dbId`, затем второй проход для prerequisites; ID генерирует БД. Текущие SQL-скрипты разворачивают v4 в seed и применяют детерминированные seed-ID (`<slug>-<ref>`), не используя ID из файла.

### Тесты

| Тест                                                                                          | Покрытие                                                             |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [`coursebundle-v4.spec.ts`](../../src/app/shared/export/formats/json/coursebundle-v4.spec.ts) | Вложенность без обёрток, `ref`, отсутствие ID-полей, `detachedCards` |
| [`course-v4.fixture.json`](../../scripts/fixtures/course-v4.fixture.json)                     | Эталонная v4-фикстура                                                |
| [`import-course-bundle.test.mjs`](../../scripts/import-course-bundle.test.mjs)                | Seed-нормализация v4, детерминированные ID                           |

## Отношение к старому коду

| Старый файл                                 | Действие                                               |
| ------------------------------------------- | ------------------------------------------------------ |
| `CoursePdfExportService` (1189 строк)       | **Удалён** — заменён `shared/export/formats/pdf/`      |
| `course-bundle-import.utils.ts` (130 строк) | **Удалён** — заменён `shared/export/formats/json/`     |
| `course-import-dialog`                      | **Перенесён** в `widgets/export-ui/import-dialog/`     |
| `CourseExportType` / `ProgramExportType`    | **Удалены** — кнопки вызывают `ExportService` напрямую |

## Расширяемость

Добавление нового формата (например, CSV):

1. Создать `shared/export/formats/csv/csv-adapter.ts` — `CsvFormatAdapter`
2. Создать `shared/export/formats/csv/csv-enricher.ts` — enrichment для CSV
3. Создать `shared/export/formats/csv/csv-registration.ts` — `registerCsvFormat()`
4. Вызвать `registerCsvFormat()` в `initExportRegistry()`
5. Добавить `{ type: 'csv' }` в `ExportAction`

**Новый формат = 2-3 файла + регистрация в registry.**

## Тесты

| Тест                                   | Покрытие                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| `export-pipeline.spec.ts`              | Pipeline orchestration                                                         |
| `import-pipeline.spec.ts`              | Import orchestration                                                           |
| `card.adapter.spec.ts`                 | CardAdapter: extract, normalize, closure, root filtering                       |
| `course.adapter.spec.ts`               | CourseAdapter: full dependency closure                                         |
| `card-renderers.spec.ts`               | 9 render functions                                                             |
| `coursebundle-v2.spec.ts`              | Normalized → CourseBundle v2                                                   |
| `coursebundle-v3.spec.ts`              | v3 per root kind, ancestor embedding, ID filtering, order, no-dangling         |
| `coursebundle-v4.spec.ts`              | v4: вложенность, `ref`, отсутствие ID-полей, `detachedCards`                   |
| `coursebundle-v1.spec.ts`              | Normalized → CourseBundle v1                                                   |
| `json-adapter.scope.spec.ts`           | `context.scope`/`context.ancestors` propagation, v1/v2/v3/v4 selection         |
| `json-filename.spec.ts`                | Node-specific file name, slug fallback, date suffix                            |
| `export.service.ancestors.spec.ts`     | Ancestor loading per kind, missing ancestor error, scope forwarding            |
| `export-dialog.component.spec.ts`      | Parameterized dialog                                                           |
| `export.service.spec.ts`               | ExportService with mocks                                                       |
| `content-import-adapter.spec.ts`       | v4 → flat request per root kind, `dataJson`, `criteriaPolicy`, detached, `ref` |
| `import.service.spec.ts`               | dryRun preview, confirm, legacy rejection, target mismatch, ACL `CREATE_CHILD` |
| `content-explorer-page.export.spec.ts` | JSON button per kind triggers scoped download, error toast on failure          |

Перенесённые тесты:

- `course-pdf-export.service.spec.ts` → `card-renderers.spec.ts`
- `course-bundle-import.utils.spec.ts` → `coursebundle-v2.spec.ts`
- `course-import-dialog.component.spec.ts` → `import-dialog.component.spec.ts`

## Зависимости DI

```
ExportRegistry (core)
  ├── EntityAdapters (entities/*/export.adapter.ts)
  └── FormatAdapters (shared/export/formats/*/pdf-adapter.ts, json-adapter.ts)

ExportService (services)
  ├── ExportRegistry (через initExportRegistry)
  ├── CoursesApiService, ScenariosApiService, LessonsApiService, CardsApiService, ProgramsApiService
  └── ExportDialogService (widgets/export-ui/export-dialog/)

ExportDialogService (widgets)
  └── ExportService (для делегирования SCORM и импорта)
```
