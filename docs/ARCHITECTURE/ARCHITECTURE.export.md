# ARCHITECTURE.export.md — Подсистема экспорта/импорта LinguaCode

> **Статус:** готово (Этап 1–7) · **Связанные документы:** [EXPORT-IMPORT.md](../FEATURES/EXPORT-IMPORT.md) · [DOMAIN.md](../PRODUCT/DOMAIN.md) · [TASKS.md#экспортимпорт](../../TASKS.md#экспортимпорт)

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
│   │   ├── coursebundle-v2.ts     # Transformer normalized → CourseBundle v2
│   │   ├── coursebundle-v1.ts     # Transformer normalized → CourseBundle v1
│   │   ├── json-serializers.ts    # JSON.stringify + Blob
│   │   ├── json-parsers.ts        # Парсеры: parseCourseBundle, parseScormExport
│   │   ├── json-adapter.ts        # JsonFormatAdapter
│   │   └── index.ts
│   └── index.ts
│
├── types/                         # Domain-agnostic типы
│   ├── export.types.ts            # ExportFormat, ExportOptions, ExportScope, ExportResult, EntityKind
│   ├── import.types.ts            # ImportResult, ImportPreview, ImportFormat, ImportConflict
│   └── index.ts
│
├── services/                      # Angular-сервисы
│   ├── export.service.ts          # ExportService: pipeline orchestration, download
│   ├── import.service.ts          # ImportService: parse, preview, confirm, rollback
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
| `pdf-serializers.ts`  | `describeCardForPdf()`, `generatePdf()`, `buildPdfTocSections()`, `renderTitlePage()`, `renderCard()`, `renderFooter()`, `CardEntry`, `PdfTocLesson/Scenario/Card`                       |
| `pdf-adapter.ts`      | `PdfFormatAdapter` с методами `enrich(context, options)` и `serialize(context)`                                                                                                        |
| `pdf-registration.ts` | `registerPdfFormat()`, `initPdfFormat()` — регистрация в ExportRegistry                                                                                                                |

#### JSON Format

| Файл                  | Назначение                                                                       |
| --------------------- | -------------------------------------------------------------------------------- |
| `coursebundle-v2.ts`  | `transformToV2()`: normalized → CourseBundle v2                                  |
| `coursebundle-v1.ts`  | `transformToV1()`: normalized → CourseBundle v1                                  |
| `json-serializers.ts` | `JSON.stringify` + Blob download                                                 |
| `json-parsers.ts`     | `parseCourseBundle()`, `parseScormExport()` — парсеры для импорта                |
| `json-adapter.ts`     | `JsonFormatAdapter` с методами `enrich(context, options)` и `serialize(context)` |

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
  async exportCourseJson(courseId, version): Promise<ExportResult>;
  async exportEntityJson(entityKind, entityId, version): Promise<ExportResult>;
}
```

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
`ExportOptions` → `ExportContext.scope` → `runExportPipeline()` → `PdfFormatAdapter.enrich()/serialize()`.
Если `scope` не задан, `ExportService.export()` выводит минимальную корневую область из загруженных сущностей (обратная совместимость); названия предков при этом отдельно не запрашиваются. `ExportScope` использует только PDF — JSON-экспорт не меняется.

**Сбор поддерева по kind (`fetchAllEntities`):**

| Корень     | Источники загрузки                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `course`   | `coursesApi.getBundle(courseId)` — без изменений                                                                                                                                                                     |
| `program`  | `programsApi.getById` + `lessonsApi.getByProgramId`; сценарии — merge `scenariosApi.getByLessonId` и `scenariosApi.getByIdBatch(lesson.scenarioIds)`; карточки — `cardsApi.getByIds` для `fixed`/`snapshot`           |
| `lesson`   | `lessonsApi.getById` + тот же merge сценариев; карточки — `cardsApi.getByIds` для `fixed`/`snapshot`                                                                                                                 |
| `scenario` | `scenariosApi.getById` + карточки из `fixed`/`snapshot`                                                                                                                                                               |
| `card`     | `cardsApi.getById`; названия предков — из `scope.ancestors`                                                                                                                                                          |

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
  async preview(file, format): Promise<ImportPreview>;
  async confirm(preview): Promise<boolean>;
  async rollback(): Promise<void>;
}
```

**Pipeline:**

1. `parse(file)` — читает файл, определяет формат
2. `validate(parsed)` — проверяет структуру по schema
3. `normalize(parsed)` — приводит к единой форме
4. `checkConflicts(normalized)` — ищет коллизии с существующим overlay
5. `persist(normalized)` — записывает в overlay через `patchUserContentOverlay`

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
   → format-specific enrichment; context.scope доступен адаптеру
   → PDF: documentTitle/root scope, buildPdfTocSections() (root-agnostic)
   → JSON: CourseBundle v1/v2 transformer

4. SERIALIZE: FormatAdapter.serialize(context, format)
   → Blob / ZIP / JSON string
```

`scope` создаётся в `ExportService` и проходит через весь пайплайн: `runExportPipeline()` кладёт его в `ExportContext`, а `PdfFormatAdapter.enrich()`/`serialize()` используют для заголовка документа, оглавления и имени файла.

## Зависимости между сущностями

```
Course
  └── Program[]
       └── Lesson[]
            └── Scenario[]
                 └── Card[] (fixed cardSource.cardIds)
```

Каждый уровень подтягивает все дочерние сущности через `collectDependencyClosure`.

`ExportService.fetchAllEntities()` собирает поддерево от выбранного корня: `course` — через `getBundle`, `program`/`lesson`/`scenario`/`card` — через точечные API-запросы с merge сценариев (`getByLessonId` + `getByIdBatch`) и загрузкой карточек `fixed`/`snapshot`. Для `card`-корня загружается только сама карточка, а названия предков берутся из `ExportScope.ancestors`.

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

| Тест                              | Покрытие                                 |
| --------------------------------- | ---------------------------------------- |
| `export-pipeline.spec.ts`         | Pipeline orchestration                   |
| `import-pipeline.spec.ts`         | Import orchestration                     |
| `card.adapter.spec.ts`            | CardAdapter: extract, normalize, closure |
| `course.adapter.spec.ts`          | CourseAdapter: full dependency closure   |
| `card-renderers.spec.ts`          | 9 render functions                       |
| `coursebundle-v2.spec.ts`         | Normalized → CourseBundle v2             |
| `coursebundle-v1.spec.ts`         | Normalized → CourseBundle v1             |
| `export-dialog.component.spec.ts` | Parameterized dialog                     |
| `export.service.spec.ts`          | ExportService with mocks                 |
| `import.service.spec.ts`          | ImportService with mocks + conflicts     |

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
