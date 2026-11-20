# EXPORT-IMPORT.md — GUI: экспорт, импорт, экспорт-закладки

> **Статус:** готово (Этап 6–7) · **Связанные документы:** [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md) · [TASKS.md#экспортимпорт](../../TASKS.md#экспортимпорт)

## Обзор

Подсистема экспорта/импорта предоставляет единый интерфейс для всех сущностей LinguaCode (Card, Scenario, Lesson, Program, Course) в форматах PDF и JSON (CourseBundle).

## Экспорт-закладки в builder-диалогах

Каждый builder-диалог получает **закладку «Экспорт»** в своём `mat-tab-group`. Закладка содержит кнопки экспорта/импорта, специфичные для типа сущности.

### Сводная таблица кнопок

| Контекст | entityKind | Кнопки |
|----------|------------|--------|
| Редактирование курса | `course` | `PDF без подсказок`, `PDF с ответами`, `JSON (CourseBundle v2)`, `JSON (CourseBundle v1)`, `SCORM / xAPI`, `Импорт JSON` |
| Редактирование программы | `program` | `PDF без подсказок`, `PDF с ответами`, `JSON (CourseBundle v2)`, `SCORM / xAPI`, `Импорт JSON` |
| Редактирование урока | `lesson` | `PDF без подсказок`, `PDF с ответами`, `JSON (CourseBundle)`, `Импорт JSON` |
| Редактирование сценария | `scenario` | `PDF без подсказок`, `PDF с ответами`, `JSON (CourseBundle)`, `Импорт JSON` |
| Редактирование карточки | `card` | `PDF без подсказок`, `PDF с ответами` |
| Content Explorer | зависит от узла | динамически на основе `node.kind` |

> **Примечание:** карточки не поддерживают экспорт в JSON (CourseBundle) — это формат для иерархических сущностей.

### 1. Course Builder Dialog (`course-builder-dialog`)

**Файл:** `features/course-builder/components/course-builder-dialog/course-builder-dialog.component.ts`

**Кнопки:**
- `PDF без подсказок` → `exportService.exportCoursePdf(courseId, false)`
- `PDF с ответами` → `exportService.exportCoursePdf(courseId, true)`
- `JSON (CourseBundle v2)` → `exportService.exportCourseJson(courseId, 'v2')`
- `JSON (CourseBundle v1)` → `exportService.exportCourseJson(courseId, 'v1')`
- `SCORM / xAPI` → placeholder: snackbar «в разработке»
- `Импорт JSON (CourseBundle)` → `importDialog.open(preview)`

**Интеграция:** кнопки вызывают `ExportService` напрямую через `onExportRequested(type)` метод. Данные читаются из `CourseBuilderStore.draft()` / `editingCourse()`.

### 2. Program Builder Dialog (`program-builder-dialog`)

**Файл:** `features/program-builder/components/program-builder-dialog/`

**Кнопки:** аналогично курсу, без `JSON v1`.

### 3. Lesson Builder Dialog (`lesson-builder-dialog`)

**Файл:** `features/lesson-builder/components/lesson-builder-dialog/`

**Кнопки:**
- `PDF без подсказок` → `exportService.exportEntityJson('lesson', lessonId, 'v2')`
- `PDF с ответами` → `exportService.exportEntityJson('lesson', lessonId, 'v2')`
- `JSON (CourseBundle)` → `exportService.exportEntityJson('lesson', lessonId, 'v2')`
- `Импорт JSON` → `importService.previewAndImport(file)`

### 4. Scenario Builder Dialog (`scenario-builder-dialog`)

**Файл:** `features/scenario-builder/components/scenario-builder-dialog/`

**Кнопки:** аналогично уроку.

### 5. Card Editor Dialog (`card-editor-dialog`)

**Файл:** `features/card-editor/components/card-editor-dialog/`

**Кнопки:**
- `PDF без подсказок` → `exportService.export('card', cardId, 'pdf', { includeHints: false })`
- `PDF с ответами` → `exportService.export('card', cardId, 'pdf', { includeHints: true })`

> JSON-экспорт не поддерживается для карточек.

## Content Explorer: `export-tab`

**Файл:** `shared/export/ui/export-tab/export-tab.component.ts`

Компонент `app-export-tab` встраивается в `ExplorerDetailComponent` как tab-панель «Экспорт»:

```html
<mat-tab label="Экспорт">
  <app-export-tab [node]="selectedNode()" />
</mat-tab>
```

**Динамическое определение кнопок:**

```typescript
readonly context = computed<ExportDialogContext>(() => {
  const node = this.store.selectedNode();
  if (!node) return null!;

  const kind = node.kind;
  const actions: ExportAction[] = [];
  
  if (kind === 'course' || kind === 'program') {
    actions.push({ type: 'pdf', withHints: false });
    actions.push({ type: 'pdf', withHints: true });
    actions.push({ type: 'json', version: 'v2' });
    actions.push({ type: 'scorm' });
  } else if (kind === 'lesson' || kind === 'scenario') {
    actions.push({ type: 'pdf', withHints: false });
    actions.push({ type: 'pdf', withHints: true });
    actions.push({ type: 'json', version: 'v2' });
  } else if (kind === 'card') {
    actions.push({ type: 'pdf', withHints: false });
    actions.push({ type: 'pdf', withHints: true });
  }

  return { entityKind: kind, exportActions: actions, importActions: false, data: {} };
});
```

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
  exportActions: ExportAction[];  // динамический набор кнопок
  importActions: boolean;         // показать кнопку импорта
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

- **Что экспортируется:** корневая сущность + вся иерархия (Course → Programs → Lessons → Scenarios → Cards)
- **Опции:** `includeHints: boolean` — включать подсказки/ответы
- **Структура:** title page (TOC из authoring.idea) → страницы с карточками → footer
- **Рендеринг:** 9 функций по одной на kind карточки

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

| Файл | Было | Стало |
|------|------|-------|
| `course-builder-dialog.component.ts` | `CoursePdfExportService` | `ExportService` |
| `course-builder.store.ts` | `pdfExport.export(course, hints)` | `exportService.exportCoursePdf(courseId, hints)` |
| `course-form.component.html` | Закладка «Экспорт» с кнопками | Кнопки вызывают `exportService` напрямую |
| `course-pdf-export.service.ts` | 1189 строк | **Удалён** |
| `course-bundle-import.utils.ts` | 130 строк | Перенесён в `shared/export/formats/json/` |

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

### Экспорт карточки через export-tab

```html
<!-- explorer-detail.component.html -->
<mat-tab label="Экспорт">
  <app-export-tab [node]="selectedNode()" />
</mat-tab>
```
