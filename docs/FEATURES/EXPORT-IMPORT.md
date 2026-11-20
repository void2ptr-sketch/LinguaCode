# EXPORT-IMPORT.md — GUI: экспорт, импорт, экспорт-закладки

> **Статус:** готово (Этап 6–8) · **Связанные документы:** [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md) · [TASKS.md#экспортимпорт](../../TASKS.md#экспортимпорт)

## Обзор

Подсистема экспорта/импорта предоставляет единый интерфейс для всех сущностей LinguaCode (Card, Scenario, Lesson, Program, Course) в форматах PDF и JSON (CourseBundle).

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

| Событие           | Тип                          | Описание                                                                                                  |
| ----------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `actionRequested` | `ExportImportRequestedEvent` | Действие: `'pdf-without-hints'`, `'pdf-with-hints'`, `'json'`, `'scorm'`, `'import'` + опционально `file` |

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

| Диалог                    | Обработчик                 | Действия                                                                                                          |
| ------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `course-builder-dialog`   | `onActionRequested(event)` | PDF → `exportCoursePdf()`, JSON → `exportCourseBundle()`, Import → `importDialog.open()` + `importCourseBundle()` |
| `program-builder-dialog`  | `onActionRequested(event)` | Placeholder: snackbar «в разработке»                                                                              |
| `lesson-builder-dialog`   | `onActionRequested(event)` | PDF/JSON → `exportService.export()`, Import → placeholder                                                         |
| `scenario-builder-dialog` | `onActionRequested(event)` | Placeholder: snackbar «в разработке»                                                                              |

> **Примечание:** CourseImportDialog удалён — используется общий `ImportDialogComponent` из `shared/export/ui/import-dialog/`.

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

| Entity kind | PDF | JSON v3 | Импорт (v3) |
| ----------- | --- | ------- | ----------- |
| `course`    | ✅  | ✅      | ⏳ future   |
| `program`   | ✅  | ✅      | ⏳ future   |
| `lesson`    | ✅  | ✅      | ⏳ future   |
| `scenario`  | ✅  | ✅      | ⏳ future   |
| `card`      | ✅  | ✅      | ⏳ future   |

**Область экспорта (`ExportScope`):** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его и в PDF, и в JSON v3. Содержимое ограничено узлом, его потомками и цепочкой предков:

| Корень     | PDF (узел + потомки)                                               | JSON v3 (узел + потомки + предки)                           |
| ---------- | ------------------------------------------------------------------ | ----------------------------------------------------------- |
| `course`   | всё дерево курса (Course → Programs → Lessons → Scenarios → Cards) | всё дерево курса; `scope.ancestors = []`                    |
| `program`  | программа + её уроки, сценарии и карточки                          | course-предок + программа + её поддерево                    |
| `lesson`   | урок + его сценарии и карточки                                     | course + program-предки + урок + его поддерево              |
| `scenario` | сценарий + его карточки                                            | course + program + lesson-предки + сценарий + его карточки  |
| `card`     | ровно одна карточка                                                | course + program + lesson + scenario-предки + одна карточка |

JSON v3 всегда содержит полный `course`-контекст (root или предок) и явные `scope`/`root`; это позволяет будущему импорту воссоздать БД. Для `card`-корня под `criteria`-сценарием карточка попадает в `detachedCards[]` и не меняет `cardSource`. Контракт `ExportScope` и полный JSON v3-контракт описаны в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#node-scoped-json-export-content-explorer).

**Обработчик в `ContentExplorerPageComponent`:**

```typescript
protected async onExportImportAction(event: ExportImportRequestedEvent): Promise<void> {
  const node = this.store.selectedNode();
  if (!node || node.virtual) return;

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
      if (event.file) await this.handleImport(event.file);
      break;
  }
}
```

`buildExportScope(node)` собирает `{ kind, id, title }` из выбранного узла и добавляет `ancestors` (`course`/`program`/`lesson`/`scenario`) из `store.pathOf(node)`; виртуальные узлы и сам корень в `ancestors` не попадают.

Обработчик `json`-ветки оборачивается в `try/catch`: при `ExportAncestorMissingError` или сетевой ошибке показывается snackbar с текстом ошибки, а `ExportService.error()` уже содержит сообщение. Кнопка не должна «молча» падать.

## ExportDialog: параметризованный диалог

**Файл:** `widgets/export-ui/export-dialog/export-dialog.component.ts`

Параметризованный диалог для SCORM (placeholder с подтверждением) и импорта (preview + confirm).

### ExportDialogContext

```typescript
export type ExportAction =
  | { type: 'pdf'; withHints: boolean }
  | { type: 'json'; version: 'v1' | 'v2' }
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
      { type: 'json', version: 'v2' },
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

**Файл:** `widgets/export-ui/import-dialog/import-dialog.component.ts`

Диалог импорта JSON (CourseBundle):

1. Пользователь выбирает файл
2. Парсинг и валидация bundle
3. Preview: количество курсов, программ, уроков, сценариев, карточек
4. Проверка конфликтов с существующим overlay
5. Подтверждение → импорт в overlay

### ImportPreview

```typescript
export type ImportPreview = {
  courseTitle: string;
  programCount: number;
  lessonCount: number;
  scenarioCount: number;
  cardCount: number;
  fileSize?: number;
  conflicts?: ImportConflict[];
};
```

### ImportConflict

```typescript
export type ImportConflict = {
  entityKind: EntityKind;
  entityId: string;
  existingId: string;
  action: 'skip' | 'overwrite' | 'rename';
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

### JSON (CourseBundle v3 — node-scoped)

- **Версии:** v1 (legacy), v2 (legacy, поддерживается импортом/seed), v3 (текущая для кнопок Content Explorer).
- **Что экспортируется:** выбранный узел + все потомки + полная цепочка предков до `course` включительно; соседние поддеревья не попадают.
- **Структура v3:**

```json
{
  "formatVersion": 3,
  "exportedAt": "2026-11-20T12:00:00.000Z",
  "sourceAuthorId": "user-123",
  "scope": {
    "kind": "lesson",
    "id": "lesson-1",
    "title": "Урок 1",
    "path": [
      { "kind": "course", "id": "course-1", "title": "Курс" },
      { "kind": "program", "id": "program-1", "title": "Программа" },
      { "kind": "lesson", "id": "lesson-1", "title": "Урок 1" }
    ],
    "ancestors": [
      { "kind": "course", "id": "course-1", "title": "Курс" },
      { "kind": "program", "id": "program-1", "title": "Программа" }
    ]
  },
  "root": {
    "kind": "lesson",
    "id": "lesson-1",
    "title": "Урок 1",
    "courseId": "course-1",
    "programId": "program-1",
    "lessonId": "lesson-1"
  },
  "course": { "id": "course-1", "programIds": ["program-1"], "...": "..." },
  "programs": [
    {
      "program": { "id": "program-1", "lessonIds": ["lesson-1"], "...": "..." },
      "order": 0,
      "sourceOrder": 0,
      "lessons": [
        {
          "lesson": { "id": "lesson-1", "scenarioIds": ["scenario-1"], "...": "..." },
          "order": 0,
          "sourceOrder": 0,
          "scenarios": [
            {
              "scenario": {
                "id": "scenario-1",
                "cardSource": { "mode": "fixed", "cardIds": ["card-1"] },
                "...": "..."
              },
              "order": 0,
              "sourceOrder": 0,
              "cards": [
                {
                  "card": { "id": "card-1", "...": "..." },
                  "order": 0,
                  "sourceOrder": 0,
                  "meta": { "pinyin": null, "tones": null }
                }
              ]
            }
          ]
        }
      ]
    }
  ],
  "cardIndexMeta": {
    "card-1": { "pinyin": null, "tones": null }
  },
  "externalReferences": [],
  "stats": { "programs": 1, "lessons": 1, "scenarios": 1, "cards": 1 }
}
```

- **ID-массивы авторитетны:** `course.programIds`, `program.lessonIds`, `lesson.scenarioIds`, `scenario.cardSource.cardIds`; nesting — денормализованное представление того же набора. Трансформер пересобирает ID-массивы и не теряет загруженные сущности.
- **Предки:** полные сущности с отфильтрованными дочерними ID-массивами и `prerequisite*` (внешние ID → `externalReferences`).
- **`criteria`/`snapshot`:** `criteria` экспортирует определение без статических карточек; `snapshot` — `cardIds` + `criteria` + `frozenAt`; `fixed` — `cardIds`.
- **Метаданные:** `cards[].meta` — канонический источник; `pinyin`/`tones` всегда присутствуют (`null` при отсутствии); верхнеуровневый `cardIndexMeta` — производная проекция.
- **Имя файла:** `<kind>-<slug|id>-<YYYYMMDD>.json`, например `lesson-lesson-zh-greetings-20261120.json`.
- **Импорт:** v3 пока не реализован; будущий парсер переиспользует обход v2 + `detachedCards` + `cardIndexMeta`. v1/v2 остаются валидными.

## SCORM

**Статус:** placeholder (в разработке)

HTTP-обёртка `ScormExportService` (`entities/course/api/scorm-export.service.ts`) остаётся — отправляет запрос на бэкенд `/scorm/export/courses/:id`. Локальная генерация SCORM-пакета (enricher + serializer) отложена в `shared/export/scorm/` как future work.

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
// course-builder-dialog.component.ts
async onImportRequested(file: File): Promise<void> {
  const text = await file.text();
  const preview = await this.parseBundlePreview(text, file.size);
  if (!preview) return;

  const confirmed = await this.importDialog.open(preview);
  if (!confirmed) return;

  const success = await this.store.importCourseBundle(text);
  if (success) {
    this.snackBar.open('Курс успешно импортирован', 'Закрыть', { duration: 3000 });
    await this.store.loadList();
  }
}
```

### Экспорт/импорт в Content Explorer

**ExportImportPanel** — универсальная панель в detail-панели для всех типов узлов (`mode="inline"`, отдельный экземпляр на kind). Рендерится в `ExplorerDetailComponent`; обработчик — `ContentExplorerPageComponent.onExportImportAction()`.

| Экспорт               | Метод                                                                               | Результат                   |
| --------------------- | ----------------------------------------------------------------------------------- | --------------------------- |
| PDF без подсказок     | `exportService.export(kind, id, 'pdf', { includeHints: false, scope })`             | Скачивание PDF              |
| PDF с подсказками     | `exportService.export(kind, id, 'pdf', { includeHints: true, scope })`              | Скачивание PDF              |
| JSON v3 (node-scoped) | `exportService.exportEntityJson(kind, id, { scope })`                               | `<kind>-<slug>-<date>.json` |
| SCORM/xAPI            | Snackbar «в разработке»                                                             | —                           |
| Импорт JSON           | `importService.preview()` → `importDialog.open()` → `importService.confirmImport()` | Загрузка в overlay (v1/v2)  |

**Область JSON v3:** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его в `exportEntityJson()`. Файл содержит узел, всех потомков и полную цепочку предков:

| Корень     | Что попадает в JSON v3                                                            |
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
      if (event.file) await this.handleImport(event.file);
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

Аналогичные панели рендерятся для `course`, `program`, `lesson` и `card`. Полный контракт JSON v3 — в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#node-scoped-json-export-content-explorer).
