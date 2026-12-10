# EXPORT-IMPORT.md — GUI: экспорт, импорт, экспорт-закладки

> **Статус:** готово (Этап 6–8) · **Связанные документы:** [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md) · [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md) · [TASKS.md#экспортимпорт](../../TASKS.md#экспортимпорт)

## Обзор

Подсистема экспорта/импорта предоставляет единый интерфейс для всех сущностей LinguaCode (Card, Scenario, Lesson, Program, Course) в форматах PDF и JSON (CourseBundle).

**JSON-экспорт по умолчанию — CourseBundle v4 (ID-less).** Формат не содержит ID базы: иерархия выражается вложенностью, порядок — позицией в массиве, связи — file-local `ref`. v1/v2/v3 остаются читаемыми (legacy). Полный контракт — [`COURSE-BUNDLE-V4.md`](../FORMATS/COURSE-BUNDLE-V4.md).

## ExportImportPanel — универсальная панель экспорта/импорта

**Файл:** `shared/export/ui/export-import-panel/export-import-panel.component.ts`

Единый компонент, заменяющий все разрозненные UI экспорта/импорта. Поддерживает три режима:

| Режим    | Где                                                 | Как выглядит                                   |
| -------- | --------------------------------------------------- | ---------------------------------------------- |
| `tab`    | Builder-диалоги (Course, Program, Lesson, Scenario) | Полноценная вкладка с заголовками и секциями   |
| `inline` | Content Explorer, карточки                          | Компактные иконки-кнопки в одну строку         |
| `dialog` | Course Catalog                                      | Одна кнопка, открывающая ExportDialogComponent |

**API:**

```html
<app-export-import-panel
  [entityKind]="'course' | 'program' | 'lesson' | 'scenario' | 'card'"
  [entityId]="entityId()"
  mode="tab"
  [showImport]="true"
  [disabled]="readOnly()"
  (actionRequested)="onActionRequested($event)"
/>
```

**События:**

| Событие           | Тип                          | Описание                                                                                                                    |
| ----------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `actionRequested` | `ExportImportRequestedEvent` | Действие: `'pdf-without-hints'`, `'pdf-with-hints'`, `'json'`, `'scorm'`, `'import'`, `'import-scorm'` + опционально `file` |

## Экспорт-закладки в builder-диалогах

Каждый builder-диалог использует `<app-export-import-panel mode="tab">` вместо ручной вкладки «Экспорт». Это устранило ~160 строк дублирующегося HTML-кода.

### Сводная таблица кнопок

| Контекст                 | entityKind | Компонент                              |
| ------------------------ | ---------- | -------------------------------------- |
| Редактирование курса     | `course`   | `<app-export-import-panel mode="tab">` |
| Редактирование программы | `program`  | `<app-export-import-panel mode="tab">` |
| Редактирование урока     | `lesson`   | `<app-export-import-panel mode="tab">` |
| Редактирование сценария  | `scenario` | `<app-export-import-panel mode="tab">` |

**Обработка событий:** каждый диалог получает `ExportImportRequestedEvent` через `(actionRequested)` и делегирует действие `ExportService` или `ImportDialogService`.

| Диалог                    | Обработчик                 | Действия                                                                                                                                                 |
| ------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `course-builder-dialog`   | `onActionRequested(event)` | PDF → `exportCoursePdf()`, JSON → `exportCourseBundle()`, Import → `importDialog.open()` + `importCourseBundle()`, SCORM → `ScormImportService.import()` |
| `program-builder-dialog`  | `onActionRequested(event)` | Placeholder: snackbar «в разработке»                                                                                                                     |
| `lesson-builder-dialog`   | `onActionRequested(event)` | PDF/JSON → `exportService.export()`, Import → placeholder                                                                                                |
| `scenario-builder-dialog` | `onActionRequested(event)` | Placeholder: snackbar «в разработке»                                                                                                                     |

> **Примечание:** CourseImportDialog удалён — используется общий `ImportDialogComponent` из `shared/export/ui/import-dialog/`.

### Идея в CourseBundle

Поля `authoringIdea` и `ideaUpdatedAt` входят в CourseBundle для программы, урока, сценария и карточки:

- v4 сериализует их в узлах `program`, `lesson`, `scenario` и `card` и восстанавливает при импорте;
- v2/v3 сохраняют поля через spread доменных сущностей;
- `ideaUpdatedAt` — серверное поле: клиент не отправляет его в write-payload, но сохраняет при экспорте/импорте;
- закладки `Идея каталога`, `Идея программы`, `Идея урока`, `Идея сценария` и `Идея карточки` доступны во всех соответствующих диалогах.

## Content Explorer: `ExportImportPanel`

**Файл:** `shared/export/ui/export-import-panel/export-import-panel.component.ts`

`ExportImportPanel` встраивается в `ExplorerDetailComponent` отдельным экземпляром для каждого типа узла (course, program, lesson, scenario, card) в режиме `mode="inline"` — компактные иконки-кнопки в строке действий:

```html
<!-- один panel на kind; ниже — пример для course -->
<app-export-import-panel
  [entityKind]="'course'"
  [entityId]="store.selectedNode()!.id"
  mode="inline"
  [showImport]="true"
  [disabled]="acting()"
  (actionRequested)="onExportImportAction($event)"
/>
```

Остальные панели отличаются только `[entityKind]`: `'program'`, `'lesson'`, `'scenario'`, `'card'`.

**Поддержка всех entity kinds:**

| Entity kind | PDF | JSON v4 | Импорт (v4, backend) | SCORM-экспорт (ZIP) | SCORM-импорт (ZIP) |
| ----------- | --- | ------- | -------------------- | ------------------- | ------------------ |
| `course`    | ✅  | ✅      | ✅                   | ✅                  | ✅                 |
| `program`   | ✅  | ✅      | ✅                   | —                   | —                  |
| `lesson`    | ✅  | ✅      | ✅                   | —                   | —                  |
| `scenario`  | ✅  | ✅      | ✅                   | —                   | —                  |
| `card`      | ✅  | ✅      | ✅                   | —                   | —                  |

> SCORM-экспорт и импорт доступны только для курса: backend поддерживает
> `GET /scorm/export/courses/:id` и `POST /scorm/import` (multipart, поле `file`).
> Импорт **всегда создаёт новый курс** (Course → Program → Lesson → Scenario → Card)
> и выполняется через `ScormImportService`; кнопка `cloud_upload` показывается
> в `tab`-режиме (закладка «Экспорт» диалога курса) и в `inline`-режиме
> (правая панель Проводника) только при `entityKind === 'course'`.

> Импорт из Проводника идёт через `POST /api/v1/content/import` (dry-run → confirm). Скрипты [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:189) и [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:184) остаются отдельным путём для seed/SQL; см. [Импорт CourseBundle](#импорт-coursebundle).

**Область экспорта (`ExportScope`):** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его и в PDF, и в JSON v4. Содержимое ограничено узлом, его потомками и цепочкой предков:

| Корень     | PDF (узел + потомки)                                               | JSON v4 (узел + потомки + предки)                           |
| ---------- | ------------------------------------------------------------------ | ----------------------------------------------------------- |
| `course`   | всё дерево курса (Course → Programs → Lessons → Scenarios → Cards) | всё дерево курса; `scope.ancestors = []`                    |
| `program`  | программа + её уроки, сценарии и карточки                          | course-предок + программа + её поддерево                    |
| `lesson`   | урок + его сценарии и карточки                                     | course + program-предки + урок + его поддерево              |
| `scenario` | сценарий + его карточки                                            | course + program + lesson-предки + сценарий + его карточки  |
| `card`     | ровно одна карточка                                                | course + program + lesson + scenario-предки + одна карточка |

JSON v4 всегда содержит полный `course`-контекст (root или предок) и явные `scope`/`root` без ID. Для `card`-корня под `criteria`-сценарием карточка попадает в `detachedCards[]`, `root.detached = true`, а `scenario.cardSource` остаётся `criteria`. Контракт `ExportScope` и node-scoped v4 описаны в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#coursebundle-v4-id-less) и [COURSE-BUNDLE-V4.md § 3.6](../FORMATS/COURSE-BUNDLE-V4.md#36-node-scoped-экспорт).

**Обработчик в `ContentExplorerPageComponent`:**

```typescript
protected async onExportImportAction(event: ExportImportRequestedEvent): Promise<void> {
  const node = this.store.selectedNode();
  if (!node || node.virtual) return;

  if (
    event.entityKind !== undefined &&
    event.entityId !== undefined &&
    (event.entityKind !== node.kind || event.entityId !== node.id)
  ) {
    this.snackBar.open('Выбранный узел изменился. Повторите действие.', 'Закрыть', {
      duration: 5000,
    });
    return;
  }

  switch (event.action) {
    case 'pdf-without-hints': {
      const scope = this.buildExportScope(node);
      await this.exportService.export(node.kind, node.id, 'pdf', { includeHints: false, scope });
      break;
    }
    case 'pdf-with-hints': {
      const scope = this.buildExportScope(node);
      await this.exportService.export(node.kind, node.id, 'pdf', { includeHints: true, scope });
      break;
    }
    case 'json': {
      const scope = this.buildExportScope(node);
      await this.exportService.exportEntityJson(node.kind, node.id, { scope });
      break;
    }
    case 'scorm':
      this.snackBar.open('Экспорт в SCORM в разработке', 'Закрыть', { duration: 5000 });
      break;
    case 'import':
      if (event.file) await this.handleImport(event.file, node);
      break;
  }
}
```

`ExportImportRequestedEvent` теперь несёт `entityKind` и `entityId` (панель всегда их эмитит). Проверка защищает от гонки: если пользователь переключил узел между кликом и выбором файла, действие отменяется.

`buildExportScope(node)` собирает `{ kind, id, title }` из выбранного узла и добавляет `ancestors` (`course`/`program`/`lesson`/`scenario`) из `store.pathOf(node)`; виртуальные узлы и сам корень в `ancestors` не попадают.

Обработчик `json`-ветки оборачивается в `try/catch`: при `ExportAncestorMissingError` или сетевой ошибке показывается snackbar с текстом ошибки, а `ExportService.error()` уже содержит сообщение. Кнопка не должна «молча» падать.

## ExportDialog: параметризованный диалог

**Файл:** `widgets/export-ui/export-dialog/export-dialog.component.ts`

Параметризованный диалог для SCORM (placeholder с подтверждением) и импорта (preview + confirm).

### ExportDialogContext

```typescript
export type ExportAction =
  | { type: 'pdf'; withHints: boolean }
  | { type: 'json'; version: 'v1' | 'v2' | 'v3' | 'v4' }
  | { type: 'scorm' }
  | { type: 'import' };

export type ExportDialogContext = {
  entityKind: 'course' | 'program' | 'lesson' | 'scenario' | 'card';
  exportActions: ExportAction[]; // динамический набор кнопок
  importActions: boolean; // показать кнопку импорта
  data: CourseData | ProgramData | LessonData | ScenarioData | CardData;
};
```

### Использование в builder-диалогах

```typescript
// course-builder-dialog.component.ts
readonly exportDialog = inject(ExportDialogService);

async onExportRequested(): Promise<void> {
  const course = this.store.editingCourse();
  if (!course) return;

  const context: ExportDialogContext = {
    entityKind: 'course',
    exportActions: [
      { type: 'pdf', withHints: false },
      { type: 'pdf', withHints: true },
      { type: 'json', version: 'v4' },
      { type: 'scorm' },
    ],
    importActions: true,
    data: { course },
  };

  const action = await this.exportDialog.open(context);
  if (!action) return;

  await this.exportService.handleExport(action, context);
}
```

## Import Dialog: preview + confirm

**Файл:** `shared/export/ui/import-dialog/import-dialog.component.ts`

Диалог подтверждения импорта CourseBundle v4. Превью уже получено сервисом (`ImportService.preview` → `dryRun=true`), поэтому диалог только показывает план и возвращает `{ confirmed: boolean }`:

1. Пользователь выбирает файл в `ExportImportPanel` (`file_upload`).
2. Страница строит `ImportTarget` из выбранного узла и проверяет ACL (`CREATE_CHILD` на родителе).
3. `ImportService.preview(file, target)` парсит файл, валидирует v4, разрешает `languagePairId` и вызывает backend с `dryRun=true`.
4. `ImportDialogService.open()` показывает версию, `root.kind/title`, режим (`attach` / `create-new-course`), целевой узел, количество сущностей и предупреждения.
5. Подтверждение → `ImportService.confirmImport(preview)` с `dryRun=false` → атомарная запись на backend.
6. Страница обновляет дерево (`refreshNode(parent)` или `loadRoots()`).

Поддерживается только `formatVersion === 4`. Файлы v1–v3 отклоняются сообщением «Поддерживается только CourseBundle v4».

### ImportPreview

```typescript
export type ImportPreview = {
  format: 'json';
  entityCounts: Record<'course' | 'program' | 'lesson' | 'scenario' | 'card', number>;
  conflicts: ImportConflict[]; // всегда [] — конфликты разрешает backend
  totalEntities: number;
  version?: number;
  rootKind?: ExportEntityKind;
  rootTitle?: string;
  target?: ImportTarget;
  mode?: 'attach' | 'create-new-course';
  warnings?: ImportWarning[];
  stats?: ImportStats;
  dryRun?: boolean;
  detached?: boolean;
  fileSize?: number;
};
```

UI-проекция [`ImportPreview`](../../src/app/shared/export/ui/export-dialog/export-dialog.types.ts:6) добавляет `targetTitle` и `warnings: string[]`; `ImportConfirmResult` содержит только `{ confirmed: boolean }` (`bundleJson` удалён — тело запроса собирает сервис).

### ImportConflict

```typescript
export type ImportConflict = {
  entityKind: ExportEntityKind;
  importEntityId: string;
  existingEntityId: string;
  existingTitle?: string;
};
```

## Форматы экспорта

### PDF

- **Что экспортируется:** выбранный узел и его потомки; область задаётся `ExportScope` (`options.scope`):
  - `course` → всё дерево курса (Course → Programs → Lessons → Scenarios → Cards);
  - `program` → программа + её уроки, сценарии и карточки;
  - `lesson` → урок + его сценарии и карточки;
  - `scenario` → сценарий + его карточки;
  - `card` → ровно одна карточка.
- **Опции:** `includeHints: boolean` — включать подсказки/ответы; `scope?: ExportScope` — корневой узел и названия предков
- **Структура:** титул с названием корневого узла и оглавлением (`PdfTocLesson → PdfTocScenario → PdfTocCard`) → по одной карточке на страницу → футер
- **Имя файла:** `<title>.pdf` (заголовок корневого узла санитизируется)
- **Рендеринг:** 9 функций по одной на kind карточки

> `criteria`-сценарии не имеют статических `cardIds`: в PDF остаётся заголовок сценария и строка оглавления без страниц карточек; экспорт при этом не падает.
>
> Подробное описание формата — [PDF-FORMAT.md](../FORMATS/PDF-FORMAT.md): двухпроходная вёрстка оглавления, модель якорей, геометрия кликабельных областей, закладки и ограничения jsPDF. Контракт `ExportScope` — в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#exportservice).

### JSON (CourseBundle v4 — ID-less, node-scoped)

- **Версии:** **v4 — текущая и по умолчанию** для JSON-экспорта; v1/v2/v3 — legacy, остаются читаемыми парсером и импортом.
- **Точка входа:** [`ExportService.exportEntityJson`](../../src/app/shared/export/services/export.service.ts:197) (по умолчанию `bundleVersion: 'v4'`); course-export — [`ExportService.exportCourseJson`](../../src/app/shared/export/services/export.service.ts:177).
- **Что экспортируется:** выбранный узел + все потомки + полная цепочка предков до `course` включительно; соседние поддеревья не попадают.
- **Структура v4:** вложенное дерево без ID базы.

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "sourceAuthor": { "login": "user-123" },
  "scope": {
    "kind": "lesson",
    "ref": "p0/l0",
    "title": "Урок 1",
    "path": [
      { "kind": "course", "ref": "c0", "title": "Курс" },
      { "kind": "program", "ref": "p0", "title": "Программа" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Урок 1" }
    ],
    "ancestors": [
      { "kind": "course", "ref": "c0", "title": "Курс" },
      { "kind": "program", "ref": "p0", "title": "Программа" }
    ]
  },
  "root": { "kind": "lesson", "ref": "p0/l0", "title": "Урок 1" },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Курс",
    "description": "...",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "title": "Программа",
        "description": "...",
        "prerequisiteRefs": [],
        "lessons": [
          {
            "ref": "p0/l0",
            "title": "Урок 1",
            "description": "...",
            "prerequisiteRefs": [],
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "title": "Сценарий",
                "description": "...",
                "published": true,
                "cardSource": { "mode": "fixed" },
                "cards": [
                  {
                    "ref": "p0/l0/s0/c0",
                    "slug": "scalar-context-definition",
                    "kind": "select",
                    "title": "Карточка",
                    "appearance": { "theme": "azure-blue", "fontSize": "md" },
                    "meta": { "pinyin": null, "tones": null },
                    "promptKnown": "...",
                    "optionsLearning": ["..."],
                    "correctIndex": 0
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  "externalReferences": [],
  "stats": { "programs": 1, "lessons": 1, "scenarios": 1, "cards": 1 }
}
```

#### Отличия v4 от v2/v3

| Аспект                | v2/v3                                                                                                  | v4                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| ID базы               | `id`, `courseId`/`programId`/`lessonId`/`scenarioId`, `*Ids`, `languagePairId`, `authorId`             | **Отсутствуют полностью**; валидатор отклоняет ключи `^id$\|Id$` (`V4_ID_FIELD`) |
| Иерархия              | обёртки `{ program, order, lessons }`, `{ lesson, ... }`, `{ scenario, ... }`, `{ card, order, meta }` | прямая вложенность `course.programs[].lessons[].scenarios[].cards[]`             |
| Порядок               | `order` / `sourceOrder`                                                                                | позиция в массиве; `order` — только информационный                               |
| Связи                 | ID-массивы и `prerequisite*Ids`                                                                        | file-local `ref` и `prerequisiteRefs`                                            |
| Карточки              | `cardSource.cardIds` дублирует `cards[]`                                                               | источник истины — вложенный `cards[]`; `cardIds`/`cardRefs` запрещены            |
| Автор / языковая пара | `sourceAuthorId`, `languagePairId`                                                                     | `sourceAuthor.login`, `languagePair { known, learning }`                         |
| Метаданные            | `cards[].meta` + `cardIndexMeta`                                                                       | только `card.meta`                                                               |
| Node-scoped           | `scope.id`, `root.id`, `root.*Id`                                                                      | `scope.ref`, `root.ref`, `externalReferences[].fromRef`                          |

**`ref`** — файловая ссылка, а не ID базы: `p0`, `p0/l2`, `p0/l2/s1`, `p0/l2/s1/c0` (detached-карточки — `.../d0`). Вычисляется из позиции, если не задан явно; уникален в пределах файла; используется в `prerequisiteRefs`. Перестановка элементов меняет `ref`, поэтому сравнивать экспорты нужно по `slug`/`naturalKey`.

**`cardSource` в v4:**

| Режим      | Что в файле                                                                           | Откуда список карточек                       |
| ---------- | ------------------------------------------------------------------------------------- | -------------------------------------------- |
| `fixed`    | `{ "mode": "fixed" }`                                                                 | вложенный `scenario.cards[]`                 |
| `snapshot` | `{ "mode": "snapshot", "frozenAt", "criteria?", "limit?" }`                           | вложенный `scenario.cards[]`                 |
| `criteria` | `{ "mode": "criteria", "criteria", "limit?", "sort?", "seed?", "resolvable": false }` | `cards: []`; результат зависит от целевой БД |

`criteria` санитизирован: `courseId`/`programId`/`lessonId`/`scenarioId`/`languagePairId`/`scope`/`page` удаляются; `resolvable: true` запрещён (`V4_INVALID_CRITERIA`).

**Node-scoped `scope`/`root`:** присутствуют всегда. `scope.path` — `course → ... → root` из `{ kind, ref, title }`; `scope.ancestors` — `path` без последнего элемента; `root` — `{ kind, ref, title, detached? }`. Внешние связи выносятся в `externalReferences` как `{ kind, slug?, title, relation, fromRef }` (без ID).

**Имя файла:** `<kind>-<slug|ref>-<YYYYMMDD>.json`, например `lesson-lesson-zh-greetings-20261120.json`.

#### Legacy: v1/v2/v3

- **v3** — node-scoped, но с ID базы и авторитетными ID-массивами (`programIds`/`lessonIds`/`scenarioIds`/`cardIds`), `cardIndexMeta`, `root.*Id`. Читается парсером и импортом; для новых файлов не используется.
- **v2** — вложенные обёртки без `scope`/`root`; поддерживается импортом/seed и чтением.
- **v1** — плоские массивы; только чтение.

Полный маппинг v2/v3 → v4 — в [`COURSE-BUNDLE-V4.md § 4`](../FORMATS/COURSE-BUNDLE-V4.md#4-маппинг-v2v3--v4).

### Импорт CourseBundle

#### In-app (v4 → backend)

1. [`parseCourseBundleFile`](../../src/app/shared/export/formats/json/json-serializers.ts:162) → [`parseCourseBundleRaw`](../../src/app/shared/export/formats/json/json-serializers.ts:120) различает `formatVersion`; `ImportService` принимает только `4`.
2. [`validateCourseBundle`](../../src/app/entities/course/utils/course-bundle.utils.ts:319) проверяет ID-less контракт v4.
3. [`ImportService.preview`](../../src/app/shared/export/services/import.service.ts:87) разрешает `languagePair {known, learning}` → `languagePairId` через `LanguagePairsApiService.listAll()` и вызывает [`buildContentImportRequest`](../../src/app/shared/export/formats/json/content-import-adapter.ts:103).
4. Адаптер вычисляет `ref` по позиции, оставляет только поддерево `root`, разворачивает его в плоские `courses/programs/lessons/scenarios/cards` с `key`/`parentKey` и собирает `target`/`root`/`criteriaPolicy`.
5. [`ContentImportApiService.import`](../../src/app/shared/export/services/content-import-api.service.ts:26) → `POST /api/v1/content/import` с `dryRun=true` для превью и `dryRun=false` для записи.
6. Backend создаёт узлы parent-first, генерирует ID, обновляет связи и `content_hierarchy` в одной транзакции; возвращает `created`, `stats` и `warnings`.

Правила target: `course` — создание нового курса; `program`/`lesson`/`scenario` — ближайший родитель (`COURSE`/`PROGRAM`/`LESSON`); `card` — родительский `SCENARIO` (`CARD` как target запрещён). Предки из файла не импортируются.

`criteria`-сценарий с карточками переводится в `fixed` через `criteriaPolicy: 'fixed'` (`DEFAULT_CRITERIA_POLICY`). Detached card-root (`root.detached = true`) не импортируется: диалог блокирует подтверждение, `confirmImport` возвращает пустой результат.

`importCourseBundleV4` + `CourseBuilderStore.importCourseBundle` остаются overlay/mock-движком для конструктора курсов и тестов, но не используются production-импортом из Проводника.

#### Импорт в БД (SQL-скрипты)

| Скрипт                                                                          | Вход                         | Поведение                                                                                                                                         |
| ------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:189)                   | v4 / nested seed / flat seed | [`flattenV4Bundle`](../../scripts/import/json-to-sql.mjs:189), seed-ID = `<slug>-<ref>`; ID из файла не используются                              |
| [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:184)     | v4 / nested seed / flat seed | [`flatten_v4_bundle`](../../scripts/import/generate-import-sql.py:184), тот же детерминированный seed-ID                                          |
| [`import-course-bundle.mjs`](../../scripts/import/import-course-bundle.mjs:319) | v4 / v2                      | [`validateV4Bundle`](../../scripts/import/import-course-bundle.mjs:319) + [`normalizeForSeed`](../../scripts/import/import-course-bundle.mjs:606) |

Импорт в БД по контракту v4 идёт **двумя проходами** в одной транзакции: parent-first `INSERT ... RETURNING id`, карта `ref → dbId`, затем второй проход для prerequisites; ID генерирует БД. Текущие SQL-скрипты разворачивают v4 в seed и используют детерминированные seed-ID (`<slug>-<ref>`), а ID из файла не применяют. Команды и ограничения — в [`scripts/import/README.md`](../../scripts/import/README.md).

### Миграция и обратная совместимость

- v4 — формат по умолчанию для JSON-экспорта; v1/v2/v3 не ломаются и продолжают парситься/импортироваться.
- Существующие файлы `export/*.linguacode-course.json` и `public/data/**` не требуют немедленной миграции.
- Маппинг v2/v3 → v4 описан в [`COURSE-BUNDLE-V4.md § 4`](../FORMATS/COURSE-BUNDLE-V4.md#4-маппинг-v2v3--v4); `source/target` в legacy-парах читается как `known/learning`.
- При экспорте в v4 ID из доменных моделей не попадают в файл; при импорте ID создаются заново (overlay или БД).

### Ограничения v4

| Ограничение                   | Детали                                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `criteria` не материализуется | `resolvable: false`; импорт восстанавливает определение, но не гарантирует тот же набор карточек                                                                                                  |
| Общие карточки                | Текущая схема 1:N (`card.scenarioId`); карточка дублируется в каждом сценарии, где используется. Many-to-many — кандидат на v5                                                                    |
| `naturalKey`                  | Колонки/индексы `natural_key` в БД не добавлены; идемпотентный `ON CONFLICT` пока недоступен                                                                                                      |
| `load-seed-to-db.mjs`         | Не расширен под nested v4 seed; поддерживаемые пути — [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:189) и [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:184) |
| Ассеты                        | Бинарные файлы (аудио, изображения, `public/assets/hanzi/*.json`) не встраиваются — только URL                                                                                                    |

Полный контракт, коды ошибок (`V4_ID_FIELD`, `V4_DANGLING_REF`, `V4_DUPLICATE_REF`, `V4_INVALID_CRITERIA`, `V4_INVALID_SNAPSHOT`, `V4_SCOPE_MISMATCH`) и примеры — в [`COURSE-BUNDLE-V4.md`](../FORMATS/COURSE-BUNDLE-V4.md).

## SCORM

**Статус:** готово (ZIP-выгрузка через backend)

`ScormExportService` (`entities/course/api/scorm-export.service.ts`) отправляет запрос на бэкенд `/scorm/export/courses/:id?format=zip` и возвращает бинарный ZIP-Blob (`exportZip()`). Legacy JSON-пакет (`format=json`) доступен через `export()`.

`ExportService.exportScorm(kind, id, { scope })` резолвит родительский курс для вложенных узлов и сохраняет ZIP как `<title>-scorm.zip` (нативный picker с типом `application/zip`).

SCORM доступен **только для курса**: backend экспортирует пакет по `GET /scorm/export/courses/:id`. Поэтому кнопка `cloud_download` показывается в Проводнике контента и диалоге «Редактирование курса», а в диалогах «Редактирование программы/урока/сценария» скрыта. В диалоге «Редактирование карточки» вместо SCORM используется экспорт JSON (CourseBundle).

## Рефакторинг builder-диалогов

### Что изменено

| Файл                                 | Было                              | Стало                                            |
| ------------------------------------ | --------------------------------- | ------------------------------------------------ |
| `course-builder-dialog.component.ts` | `CoursePdfExportService`          | `ExportService`                                  |
| `course-builder.store.ts`            | `pdfExport.export(course, hints)` | `exportService.exportCoursePdf(courseId, hints)` |
| `course-form.component.html`         | Закладка «Экспорт» с кнопками     | Кнопки вызывают `exportService` напрямую         |
| `course-pdf-export.service.ts`       | 1189 строк                        | **Удалён**                                       |
| `course-bundle-import.utils.ts`      | 130 строк                         | Перенесён в `shared/export/formats/json/`        |

### Что добавлено

- Экспорт-закладки в `lesson-builder-dialog`, `scenario-builder-dialog`, `card-editor-dialog`
- `export-tab` в `ExplorerDetailComponent` (замена inline export-кнопок)
- Параметризованный `export-dialog` для SCORM и импорта
- `ExportButtonComponent` — универсальная кнопка экспорта

## Примеры использования

### Экспорт курса в PDF

```typescript
// course-builder-dialog.component.ts
async onExportRequested(type: CourseExportType): Promise<void> {
  const course = this.store.editingCourse();
  if (!course) return;

  if (type === 'pdf-without-hints') {
    await this.exportService.exportCoursePdf(course.id, false);
  } else if (type === 'pdf-with-hints') {
    await this.exportService.exportCoursePdf(course.id, true);
  }
}
```

### Импорт CourseBundle

```typescript
// ContentExplorerPageComponent.handleImport
async handleImport(file: File, node: ExplorerNode): Promise<void> {
  const target = this.buildImportTarget(node); // ближайший родитель
  if (!target || !(await this.importService.canImport(target))) return;

  const preview = await this.importService.preview(file, target);
  if (!preview) return;

  const confirmed = await this.importDialog.open(this.toImportDialogPreview(preview, node));
  if (!confirmed) return;

  const result = await this.importService.confirmImport(preview);
  await this.refreshAfterImport(node);
}
```

> Конструктор курсов (`course-builder-dialog`) пока использует overlay-движок `CourseBuilderStore.importCourseBundle`; унификация с `ImportService` — отдельный этап.

### Экспорт/импорт в Content Explorer

**ExportImportPanel** — универсальная панель в detail-панели для всех типов узлов (`mode="inline"`, отдельный экземпляр на kind). Рендерится в `ExplorerDetailComponent`; обработчик — `ContentExplorerPageComponent.onExportImportAction()`.

| Экспорт               | Метод                                                                                 | Результат                                       |
| --------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| PDF без подсказок     | `exportService.export(kind, id, 'pdf', { includeHints: false, scope })`               | Скачивание PDF                                  |
| PDF с подсказками     | `exportService.export(kind, id, 'pdf', { includeHints: true, scope })`                | Скачивание PDF                                  |
| JSON v4 (node-scoped) | `exportService.exportEntityJson(kind, id, { scope })` — v4 по умолчанию               | `<kind>-<slug>-<date>.json`                     |
| SCORM/xAPI            | Snackbar «в разработке»                                                               | —                                               |
| Импорт JSON           | `importService.canImport()` → `preview()` → `importDialog.open()` → `confirmImport()` | Атомарный импорт на backend (`/content/import`) |

**Область JSON v4:** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его в `exportEntityJson()`. Файл содержит узел, всех потомков и полную цепочку предков:

| Корень     | Что попадает в JSON v4                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| `course`   | всё дерево курса; `scope.ancestors = []`                                          |
| `program`  | course-предок + программа + её уроки, сценарии и карточки                         |
| `lesson`   | course + program-предки + урок + его сценарии и карточки                          |
| `scenario` | course + program + lesson-предки + сценарий + его карточки                        |
| `card`     | course + program + lesson + scenario-предки + одна карточка (или `detachedCards`) |

**Обработчик:**

```typescript
protected async onExportImportAction(event: ExportImportRequestedEvent): Promise<void> {
  const node = this.store.selectedNode();
  if (!node || node.virtual) return;

  if (
    event.entityKind !== undefined &&
    event.entityId !== undefined &&
    (event.entityKind !== node.kind || event.entityId !== node.id)
  ) {
    this.snackBar.open('Выбранный узел изменился. Повторите действие.', 'Закрыть', {
      duration: 5000,
    });
    return;
  }

  switch (event.action) {
    case 'pdf-without-hints':
      await this.exportService.export(node.kind, node.id, 'pdf', {
        includeHints: false,
        scope: this.buildExportScope(node),
      });
      break;
    case 'pdf-with-hints':
      await this.exportService.export(node.kind, node.id, 'pdf', {
        includeHints: true,
        scope: this.buildExportScope(node),
      });
      break;
    case 'json':
      try {
        await this.exportService.exportEntityJson(node.kind, node.id, {
          scope: this.buildExportScope(node),
        });
      } catch {
        // ExportService.error() уже содержит сообщение; toast показан сервисом.
      }
      break;
    case 'scorm':
      this.snackBar.open('Экспорт в SCORM в разработке', 'Закрыть', { duration: 5000 });
      break;
    case 'import':
      if (event.file) await this.handleImport(event.file, node);
      break;
  }
}
```

```html
<!-- explorer-detail.component.html: один panel на kind, mode="inline" -->
<app-export-import-panel
  [entityKind]="'scenario'"
  [entityId]="store.selectedNode()!.id"
  mode="inline"
  [showImport]="true"
  [disabled]="acting()"
  (actionRequested)="onExportImportAction($event)"
/>
```

Аналогичные панели рендерятся для `course`, `program`, `lesson` и `card`. Полный контракт node-scoped JSON v4 — в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#coursebundle-v4-id-less) и [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md).
