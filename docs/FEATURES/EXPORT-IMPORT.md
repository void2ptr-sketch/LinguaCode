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

| Entity kind | PDF | JSON | Импорт |
| ----------- | --- | ---- | ------ |
| `course`    | ✅  | ✅   | ✅     |
| `program`   | ✅  | ✅   | ✅     |
| `lesson`    | ✅  | ✅   | ✅     |
| `scenario`  | ✅  | ✅   | ✅     |
| `card`      | ✅  | ✅   | ✅     |

**Область PDF-экспорта (`ExportScope`):** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его в `ExportService.export()`. Содержимое PDF ограничено узлом и его потомками:

| Корень     | Что попадает в PDF                                              |
| ---------- | --------------------------------------------------------------- |
| `course`   | всё дерево курса (Course → Programs → Lessons → Scenarios → Cards) |
| `program`  | программа + её уроки, сценарии и карточки                       |
| `lesson`   | урок + его сценарии и карточки                                  |
| `scenario` | сценарий + его карточки                                         |
| `card`     | ровно одна карточка                                             |

JSON-экспорт не использует `ExportScope` и остаётся без изменений. Контракт `ExportScope` описан в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#exportservice).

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
    case 'json':
      await this.exportService.exportEntityJson(node.kind, node.id);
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

`buildExportScope(node)` собирает `{ kind, id, title }` из выбранного узла и добавляет `ancestors` (`course`/`program`/`lesson`/`scenario`) из `store.pathOf(node)`; виртуальные узлы и сам корень в `ancestors` не попадают.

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

### JSON (CourseBundle)

- **Версии:** v1 (legacy), v2 (текущая)
- **Что экспортируется:** корневая сущность + вся иерархия
- **Структура:** `{ formatVersion: 2, exportedAt, course, programs[], lessons[], scenarios[], cards[], cardIndexMeta }`
- **Импорт:** парсер + валидация + merge в overlay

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

Аналогичные панели рендерятся для `course`, `program`, `lesson` и `card`.
