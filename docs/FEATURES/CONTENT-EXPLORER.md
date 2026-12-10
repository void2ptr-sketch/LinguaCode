# Проводник контента (Content Explorer)

> **Статус:** готово. Единая страница управления контентом (`/tools/content`), объединяющая всю иерархию `Course → Program → Lesson → Scenario → Card`.
> **Миграция:** заменил standalone-страницы `course-builder`, `scenario-builder`, `program-builder` — маршруты редиректят на `/tools/content`.

Связанные документы: [INDEX.md](../INDEX.md) · [ARCHITECTURE.md](../PRODUCT/ARCHITECTURE.md) · [DOMAIN.md](../PRODUCT/DOMAIN.md) · [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md) · [TASKS.md](../../TASKS.md).

## Контекст

До миграции каждый уровень иерархии имел собственную standalone-страницу:

- `/tools/courses` — конструктор курсов (сейчас редирект на `/tools/content`)
- `/tools/scenario-builder` — конструктор сценариев (редирект на `/tools/content`)
- `/tools/programs` — конструктор программ (удалён, отдельного маршрута нет)

**Проводник контента** объединяет все операции CRUD в одном UI: дерево слева, детали справа, диалоги билдеров открываются из detail-панели.

## Маршрут и доступ

| Маршрут          | Компонент                      | Роль                                         |
| ---------------- | ------------------------------ | -------------------------------------------- |
| `/tools/content` | `ContentExplorerPageComponent` | `authorGuard` (`ROLE_AUTHOR` / `ROLE_ADMIN`) |

Пункты меню: «Проводник контента» в `sidebar-nav-config.ts` и `menu-tools.component`.

## Архитектура страницы

```
ContentExplorerPageComponent
├── ExplorerTreeComponent (левая панель)
│   ├── Поиск по контенту (signal-based filter)
│   ├── Фильтр по языковым парам (чипы)
│   └── ExplorerTreeNodeComponent (рекурсивное дерево)
└── ExplorerDetailComponent (правая панель)
    ├── Breadcrumbs
    ├── Мета-информация
    ├── Actions (edit, add, export, delete)
    └── Card usages (где используется)
```

## Компоненты

### ExplorerTreeComponent

Левая панель: поиск, фильтр по языковым парам, список курсов-корней.

| Поле                | Тип                        | Назначение                            |
| ------------------- | -------------------------- | ------------------------------------- |
| `filterQuery`       | `signal<string>`           | Текстовый поиск по заголовкам узлов   |
| `selectedPairKeys`  | `signal<Set<string>>`      | Отфильтрованные языковые пары         |
| `availablePairKeys` | `computed<Set<string>>`    | Уникальные пары из загруженных курсов |
| `visibleRoots`      | `computed<ExplorerNode[]>` | Корни после применения фильтров       |

> **Источник пары для фильтра.** `ExplorerNode.data` у курса — это `CourseIndexEntry`, где нет `languagePair`, зато есть `knownLanguage`/`learningLanguage`. Хелпер `coursePairKey()` читает обе формы, иначе `availablePairKeys` всегда пуст и фильтр не показывается (`showLanguageFilter` требует > 2 пар). Курсы без пары фильтр не скрывает.

**Методы:**

- `setFilter(query: string)` — обновление поискового запроса
- `onRefresh()` — перезагрузка корней (`store.loadRoots()`)
- `togglePair(key: string)` — переключение чипа языковой пары
- `isPairSelected(key: string)` — проверка статуса чипа

### Поиск по контенту

Поиск идёт по всем уровням иерархии `Course → Program → Lesson → Scenario` и карточкам:

1. Совпадения по названиям **уже загруженных** курсов/треков/уроков/сценариев
   фильтруются локально (`collectTitleMatches`) — без дополнительных запросов.
2. Курсы, треки и сценарии дополнительно ищутся на бэкенде:
   - `/courses/search` (`CourseSearchService.search({ query, scope: 'all' })`) —
     курсы за пределами первой страницы корней добавляются в `roots`;
   - `/programs/search` (`ProgramsApiService.search({ query })`) — трек привязывается
     к курсу по `ProgramIndexEntry.courseId`;
   - `/scenarios/search` (`ScenarioSearchService.search({ query, scope: 'all' })`) —
     `ScenarioIndexEntry.courseId` даёт курс, урок находится по `lesson.scenarioIds`
     одним запросом `getByCourse`, полные данные сценария — `getByIdBatch`.
3. Карточки ищутся одним запросом `/cards/search`. Каждый результат карточки содержит
   `courseId` / `lessonId` / `scenarioId`; по этим ID догружаются только недостающие
   узлы-предки (курс → трек → урок → сценарий), без полной индексации каталога.
4. Результат — **интерактивное дерево**, а не плоский список:
   - совпадения (`searchMatchedKeys`) сохраняют кнопку разворота и при раскрытии
     показывают **всех** детей (ленивая загрузка как в обычном дереве);
   - предки совпадений (`searchAncestorKeys`) раскрываются автоматически и показывают
     только ветку до совпадения;
   - узлы без родителя попадают в виртуальные корни «Карточки вне сценариев» и
     «Сценарии вне уроков».

Состояние поиска: `searchVisibleKeys`, `searchMatchedKeys`, `searchAncestorKeys`,
`searchExtraChildren`, `searchResultRoots`; сброс — `clearSearch()`. Debounce 300 мс,
устаревшие ответы отбрасываются по монотонному `searchSequence`; таймер очищается
при уничтожении компонента.

### ExplorerTreeNodeComponent

Рекурсивный компонент узла дерева. Рендерит строку (иконка, заголовок, мета, бейджи) и дочерние узлы через саморекурсию.

| Input           | Тип            | Назначение                                       |
| --------------- | -------------- | ------------------------------------------------ |
| `node`          | `ExplorerNode` | Узел для рендера                                 |
| `depth`         | `number`       | Уровень вложенности (отступ)                     |
| `searchSubtree` | `boolean`      | Узел внутри раскрытого поддерева найденного узла |

**Поведение:**

- `hasChildren` — карточки и виртуальные узлы без детей — листья; в режиме поиска
  у найденного узла кнопка разворота остаётся
- `isSearchMatch` — узел совпал сам; при раскрытии показывает всех детей
- `filteredSearchMode` — поиск активен и узел является предком-контекстом (не
  совпадение и не внутри поддерева совпадения): ветка обрезается до пути совпадений,
  кнопка разворота скрыта, дети раскрыты автоматически
- Клик по строке → `store.selectNode(node)`
- Клик по expand/collapse → `store.toggleNode(node)` (lazy-loading детей)

### ExplorerDetailComponent

Правая панель: детали выбранного узла, breadcrumbs, кнопки действий. **Презентабельный компонент** — эмитит intent-события, оркестрация диалогов — в page-компоненте (FSD запрещает cross-feature импорты).

| Input               | Тип                            | Назначение                                 |
| ------------------- | ------------------------------ | ------------------------------------------ |
| `acting`            | `boolean`                      | Busy-состояние (диалог в процессе)         |
| `cardUsages`        | `ScenarioIndexEntry[] \| null` | «Где используется» для карточек            |
| `cardUsagesLoading` | `boolean`                      | Загрузка backlinks                         |
| `cardKind`          | `string`                       | Kind карточки для create-action            |
| `cardKinds`         | `ExplorerCardKindOption[]`     | Типы карточек для меню «Добавить карточку» |

| Output                    | Назначение                                                      |
| ------------------------- | --------------------------------------------------------------- |
| `editRequested`           | Редактировать узел                                              |
| `addProgramRequested`     | + Программа (контекст курса)                                    |
| `addLessonRequested`      | + Урок (контекст трека)                                         |
| `addScenarioRequested`    | + Сценарий (контекст урока)                                     |
| `showUsagesRequested`     | Где используется карточка                                       |
| `actionRequested`         | Экспорт/импорт (`ExportImportRequestedEvent`)                   |
| `deleteRequested`         | Удалить курс                                                    |
| `deleteScenarioRequested` | Удалить сценарий                                                |
| `deleteProgramRequested`  | Удалить программу                                               |
| `deleteLessonRequested`   | Удалить урок                                                    |
| `createCardRequested`     | Создать карточку (kind из меню у сценария / из данных карточки) |
| `deleteCardRequested`     | Удалить карточку                                                |

**Computed свойства:**

- `kindIcon` / `kindLabel` — иконка и метка типа узла
- `breadcrumbs` — путь от корня до узла
- `canEdit` — можно ли редактировать (не virtual, для scenario — только own)
- `canManageCourse` — можно ли управлять курсом (ownership)
- `canEditOwnScenario` — можно ли удалить сценарий (ownership)

## Store: ContentExplorerStore

`@Injectable({ providedIn: 'root' })` — единый store проводника.

### Состояние

| Сигнал         | Тип                       | Назначение            |
| -------------- | ------------------------- | --------------------- |
| `roots`        | `readonly ExplorerNode[]` | Корневые узлы (курсы) |
| `loading`      | `boolean`                 | Загрузка корней       |
| `error`        | `string \| null`          | Ошибка загрузки       |
| `selectedId`   | `string \| null`          | ID выбранного узла    |
| `selectedNode` | `ExplorerNode \| null`    | Выбранный узел        |

### ExplorerNode

Класс-обёртка над узлом дерева. Каждый узел — независимый signal-объект.

| Поле              | Тип                              | Назначение                                                                                 |
| ----------------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| `kind`            | `ExplorerNodeKind`               | `'course' \| 'program' \| 'lesson' \| 'scenario' \| 'card'`                                |
| `id`              | `string`                         | ID сущности                                                                                |
| `key`             | `string`                         | Уникальный ключ: `${kind}:${id}` (избегает коллизий ID)                                    |
| `parentId`        | `string \| null`                 | Ключ родителя                                                                              |
| `title`           | `signal<string>`                 | Заголовок                                                                                  |
| `meta`            | `signal<string>`                 | Вторичная строка (счётчики, пара, статус)                                                  |
| `children`        | `signal<ExplorerNode[] \| null>` | Дети: `null` = не загружены, `[]` = лист                                                   |
| `expanded`        | `signal<boolean>`                | Раскрыт ли узел                                                                            |
| `loadingChildren` | `signal<boolean>`                | Загрузка детей                                                                             |
| `childError`      | `signal<string \| null>`         | Ошибка загрузки детей                                                                      |
| `editable`        | `boolean`                        | Можно ли редактировать                                                                     |
| `shared`          | `boolean`                        | Карточка используется в нескольких сценариях                                               |
| `virtual`         | `boolean`                        | Виртуальный узел (не сущность)                                                             |
| `data`            | `unknown`                        | Сущность: `CourseIndexEntry`, `ProgramWithLessons`, `Lesson`, `Scenario`, `CardIndexEntry` |

### Методы Store

| Метод                           | Описание                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `loadRoots()`                   | Загрузка курса через `CourseSearchService.search({ scope: 'all' })`                        |
| `selectNode(node)`              | Выбор узла для detail-панели                                                               |
| `clearSelection()`              | Сброс выделения                                                                            |
| `toggleNode(node)`              | Раскрытие/сворачивание (lazy-loading)                                                      |
| `loadChildren(node)`            | Загрузка детей по kind: course→programs, program→lessons, lesson→scenarios, scenario→cards |
| `refreshNode(node)`             | Перезагрузка данных узла без смены родителя                                                |
| `relocateNode(node, placement)` | Перемещение узла в нового родителя по сохранённому `Размещению`                            |
| `reveal(target)`                | Deep-link: авто-раскрытие цепочки `courseId→programId→lessonId→scenarioId→cardId`          |
| `getByKey(key)`                 | Поиск узла по уникальному ключу                                                            |
| `pathOf(node)`                  | Путь от корня до узла (breadcrumbs)                                                        |
| `parentCourseOf(node)`          | Ближайший родитель-курс                                                                    |

### Lazy-loading детей

| Родитель | Источник детей                               | Метод                    |
| -------- | -------------------------------------------- | ------------------------ |
| course   | `CourseSearchService.getById()` → `programs` | `loadProgramChildren()`  |
| program  | `ProgramsApiService.getByCourse()` (batch)   | `loadLessonChildren()`   |
| lesson   | `ScenarioSearchService.getByIdBatch()`       | `loadScenarioChildren()` |
| scenario | Card index + fallback lookups                | `loadCardChildren()`     |

**Оптимизации:**

- `attachLessons()` — батч-запрос `getByCourse()` вместо N запросов `GET /programs/:id`
- Card index кэшируется через `CardSearchService.ensureIndexLoaded()`
- Fallback: `MAX_CARD_FALLBACK_LOOKUPS = 20` per-card lookups при miss индекса

## Оркестрация (ContentExplorerPageComponent)

Page-компонент — orchestrator: открывает диалоги билдеров, обновляет дерево после изменений.

### CRUD-операции

| Действие          | Узел     | Сервис                                                                     | Обновление                                                         |
| ----------------- | -------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Редактировать     | course   | `CourseBuilderDialogService.openEdit()`                                    | `store.refreshNode()`                                              |
| Редактировать     | program  | `ProgramBuilderDialogService.openEdit()`                                   | `store.relocateNode()` по `courseId` или `refreshNode()`           |
| Редактировать     | lesson   | `LessonBuilderDialogService.openEdit()`                                    | `store.relocateNode()` по `programId` или `refreshNode()`          |
| Редактировать     | scenario | `ScenarioBuilderDialogService.openEdit()`                                  | `store.relocateNode()` по `lessonId` или `refreshNode()`           |
| Редактировать     | card     | `CardEditorDialogService.openEdit()`                                       | `store.relocateNode()` по `scenarioId` или `refreshNode()`         |
| Создать           | program  | `ProgramBuilderDialogService.openCreate(courseId)`                         | `store.refreshNode(courseNode)`                                    |
| Создать           | lesson   | `LessonBuilderDialogService.openCreate(programId)`                         | `store.refreshNode(programNode)`                                   |
| Создать           | scenario | `ScenarioBuilderDialogService.openCreate()` + `bindScenarioToLesson()`     | `store.refreshNode(lessonNode)` + select                           |
| Создать           | card     | `CardEditorDialogService.openCreate(kind, context)`                        | `refreshScenarioNode(context.scenarioId)`                          |
| Добавить карточку | scenario | `CardEditorDialogService.openCreate(kind, context)` (kind — из меню типов) | `scenarioNode.expanded = true` + `refreshScenarioNode(scenarioId)` |

### Перемещение узлов через «Размещение»

После сохранения диалога страница получает из результата целевое размещение
(`courseId` / `programId` / `lessonId` / `scenarioId`) и вызывает
`store.relocateNode(node, placement)`. Метод:

1. Определяет целевого родителя по типу узла: `program → course`,
   `lesson → program`, `scenario → lesson`, `card → scenario`.
2. Ищет родителя в уже загруженном дереве, при промахе лениво догружает
   цепочку `course → program → lesson → scenario`.
3. Удаляет узел из `children` старого родителя и добавляет в `children` нового
   с сортировкой `compareExplorerOrder`.
4. Обновляет снимки родителей: `lesson.scenarioIds`, `program.lessons/lessonIds`,
   `course.programs/programIds`, `scenario.cardSource.cardIds`.
5. Перезагружает данные узла, раскрывает целевую цепочку и выбирает узел.

Если целевой родитель не найден или карточка должна попасть в `criteria`-сценарий,
узел остаётся на старом месте, а страница показывает предупреждение. Активный
поиск перед перемещением сбрасывается (`clearSearch()`), иначе дерево рендерится
из поискового overlay.

Перенос программы между курсами выполняется через
`PATCH /programs/{programId}/move` (`ProgramMoveRequest { courseId }`).
Бэкенд сохраняет ID программы, уроки, сценарии, карточки и результаты
обучения, а `languagePairId` выводит из целевого курса. Перенос в курс другой
языковой пары возвращает `409 Conflict`. Контракт описан в
[API-CONTRACT.md](../API/API-CONTRACT.md) и
[BACKEND-TICKETS.program-move.md](../API/BACKEND-TICKETS.program-move.md).

Перенос урока между треками выполняется через
`PATCH /lessons/{lessonId}/move` (`LessonMoveRequest { programId }`).
Бэкенд сохраняет ID урока, сценарии и пререквизиты, а `courseId` /
`languagePairId` выводит из целевого трека. Контракт описан в
[API-CONTRACT.md](../API/API-CONTRACT.md) и
[BACKEND-TICKETS.lesson-move.md](../API/BACKEND-TICKETS.lesson-move.md).

### Карточки в сценарии

Создание и редактирование карточки учитывает контекст сценария:

- `cardCreateContextForNode(node)` собирает `CardEditorCreateContext`
  (`scenarioId`, `courseId`, `programId`, `lessonId`, `languagePairId`) из выбранного узла
  и его предков.
- **«Добавить карточку» у сценария** открывает меню типов карточек
  (`EXPLORER_CARD_KIND_OPTIONS`, labels по `docs/COMMON/CARD-FIELD-GUIDE.md`) и эмитит
  `createCardRequested` с выбранным `kind`. Кнопка больше не открывает конструктор
  сценариев — она создаёт карточку сразу в выбранном сценарии (контекст берётся из
  самого узла сценария). Меню можно переопределить input'ом `cardKinds` (например,
  лейблами из `CatalogService.cardKinds()`).
- `CardEditorDialogService.openCreate(kind, context)` открывает диалог в режиме создания;
  `openEdit(cardId)` — в режиме редактирования. `CardKind` обязателен: селектора типа
  внутри диалога нет.
- Результат диалога: `{ saved, cardId, courseId, programId, lessonId, scenarioId }`.
  После сохранения страница вызывает `relocateNode()` и переносит карточку в новый
  сценарий без полной перезагрузки дерева; при `criteria`-сценарии показывает
  предупреждение, потому что явный список карточек там не поддерживается.
- Привязка карточки к сценарию выполняется атомарными endpoint'ами
  `POST/DELETE/PATCH /scenarios/:id/cards` (см. [API-CONTRACT.md](../API/API-CONTRACT.md)).
- Метаданные карточки (`requiredTier`, `published`, `slug`, `languagePairId`, иерархия)
  редактируются в диалоге и передаются в `CardCreateRequest` / `CardUpdateRequest`.

### Привязка сценария к уроку

```typescript
// bindScenarioToLesson() — точечный PUT курса
const course = await courseSearchService.getById(courseNodeId);
const payload = appendScenarioToLessonPayload(
  courseWithProgramsToWritePayload(course),
  lessonNodeId,
  scenarioId,
);
await courseSearchService.update(courseNodeId, payload);
```

### Удаление

Каждое удаление с подтверждением через `MatDialog` confirm-dialog:

| Узел     | Confirm Dialog                | API                                                                    | Каскад                                   |
| -------- | ----------------------------- | ---------------------------------------------------------------------- | ---------------------------------------- |
| course   | `CourseDeleteConfirmDialog`   | `courseBuilderStore.deleteCourse()`                                    | Перезагрузка корней                      |
| program  | `ProgramDeleteConfirmDialog`  | `ProgramsApiService.delete()`                                          | `store.refreshNode(parentCourse)`        |
| lesson   | `LessonDeleteConfirmDialog`   | `LessonsApiService.delete()`                                           | `store.refreshNode(programNode)`         |
| scenario | `ScenarioDeleteConfirmDialog` | `scenarioBuilderStore.deleteScenario()` + `unbindScenarioFromLesson()` | Каскад: удаление из `lesson.scenarioIds` |
| card     | `CardDeleteConfirmDialog`     | `cardEditorStore.deleteCard()`                                         | `store.refreshNode(parentScenario)`      |

### Экспорт/импорт

**ExportImportPanel** — универсальная панель в detail-панели для всех типов узлов (`mode="inline"`, отдельный экземпляр на kind). Каждая панель рендерит `file_download` для JSON, PDF-кнопки и импорт. Кнопка SCORM (`cloud_download`) рендерится только для `course`.

| Экспорт               | Метод                                                                                    | Результат                     |
| --------------------- | ---------------------------------------------------------------------------------------- | ----------------------------- |
| PDF без подсказок     | `exportService.export(kind, id, 'pdf', { includeHints: false, scope })`                  | Скачивание PDF                |
| PDF с подсказками     | `exportService.export(kind, id, 'pdf', { includeHints: true, scope })`                   | Скачивание PDF                |
| JSON v4 (node-scoped) | `exportService.exportEntityJson(kind, id, { scope })` — v4 по умолчанию                  | `<kind>-<slug>-<date>.json`   |
| SCORM/xAPI (ZIP)      | `exportService.exportScorm(kind, id, { scope })` — только `course`, backend `format=zip` | `<title>-scorm.zip`           |
| Импорт JSON           | `importService.preview()` → `importDialog.open()` → `importService.confirmImport()`      | Загрузка в overlay (v4/v1–v3) |

**Область PDF-экспорта (`ExportScope`):** страница строит `scope` из выбранного узла и `store.pathOf(node)` и передаёт его в `export()`. PDF содержит узел и его потомков: `course` → всё дерево курса; `program` → программа + уроки + сценарии + карточки; `lesson` → урок + сценарии + карточки; `scenario` → сценарий + карточки; `card` → одна карточка.

**Область JSON v4 (`ExportScope` + предки):** тот же `scope` передаётся в `exportEntityJson()`. JSON v4 дополнительно встраивает полную цепочку предков и явные `scope`/`root` без ID, поэтому файл самодостаточен и пригоден как seed/import:

| Корень     | Что попадает в JSON v4                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| `course`   | всё дерево курса; `scope.ancestors = []`                                          |
| `program`  | course-предок + программа + её уроки, сценарии и карточки                         |
| `lesson`   | course + program-предки + урок + его сценарии и карточки                          |
| `scenario` | course + program + lesson-предки + сценарий + его карточки                        |
| `card`     | course + program + lesson + scenario-предки + одна карточка (или `detachedCards`) |

Обработчик `onExportImportAction()` оборачивает JSON-ветку в `try/catch`: при `ExportAncestorMissingError` или сетевой ошибке `ExportService.error()` содержит сообщение, а сервис показывает toast.

**Языковая пара в JSON v4.** `CoursesApiService.getBundle()` нормализует курсы бандла (`courseDescription → description`, `practiceSettings`, `authoring`, `languagePair`), поэтому course-root экспорт сохраняет реальную пару (`ru→cpp`, `ru→perl`, `ru→zh`), а не дефолт `ru/en`. Если пара не задана, `transformToV4` прерывает экспорт с ошибкой; предупреждения бэкенда (`COURSE_LANGUAGE_PAIR_MISSING`) приходят в `bundle.warnings`. Детали — в [LANGUAGE-PAIR.md](LANGUAGE-PAIR.md#языковая-пара-в-экспорте-курса-coursebundle-v4).

Поддерживаемые `entityKind`: `course`, `program`, `lesson`, `scenario`, `card`. Контракт `ExportScope` и node-scoped JSON v4 — в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#coursebundle-v4-id-less) и [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md), формат PDF — в [PDF-FORMAT.md](../FORMATS/PDF-FORMAT.md).

### Каталог сценариев

Inline-панель в header-зоне страницы:

- **Scope-тумблер**: «Мои / Опубликованные / Все» (`mine` / `published` / `all`)
- **Пагинация**: `UiPaginationComponent`
- **Создать**: `scenarioBuilderDialog.openCreate()` (без привязки к уроку)
- **Редактировать**: `scenarioBuilderDialog.openEdit(scenarioId)`
- Список перезагружается при открытии панели

### Deep links

```text
/tools/content?courseId=…&programId=…&lessonId=…&scenarioId=…&cardId=…
```

Парсы `queryParamMap` → `store.reveal({ courseId, programId, lessonId, scenarioId, cardId })` — авто-раскрытие цепочки и выбор узла.

## Зависимости

| Слой              | Зависимости                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| entities/course   | `CourseSearchService`, `CourseWritePayload` utils, `CourseBuilderStore`, `ScormExportService`         |
| entities/program  | `ProgramsApiService`, `ProgramWithLessons`                                                            |
| entities/lesson   | `LessonsApiService`, `Lesson`                                                                         |
| entities/scenario | `ScenarioSearchService`, `ScenarioBuilderStore`, `ScenarioBuilderDialogService`, `ScenarioIndexEntry` |
| entities/card     | `CardSearchService`, `CardEditorStore`, `CardEditorDialogService`                                     |
| entities/auth     | `AuthStore` (ownership check)                                                                         |
| entities/user     | `isEditableContentAuthor`                                                                             |
| shared/logger     | `AppLoggerService`                                                                                    |
| shared/utils      | `UiPaginationComponent`                                                                               |

## Связанные пути в коде

```
src/app/features/content-explorer/
├── components/
│   ├── explorer-tree/              # Левая панель: поиск + дерево
│   │   ├── explorer-tree.component.ts
│   │   └── explorer-tree.component.html
│   ├── explorer-tree-node/         # Рекурсивный узел дерева
│   │   └── explorer-tree-node.component.ts
│   └── explorer-detail/            # Правая панель: детали + действия
│       └── explorer-detail.component.ts
├── services/
│   └── content-explorer.store.ts   # Store + ExplorerNode
├── types/
│   └── content-explorer.types.ts   # ExplorerNodeKind, ExplorerRevealTarget
└── index.ts

src/app/pages/content-explorer/content-explorer-page/
├── content-explorer-page.component.ts      # Orchestrator
├── content-explorer-page.component.html
├── course-delete-confirm-dialog.component.ts
├── scenario-delete-confirm-dialog.component.ts
├── program-delete-confirm-dialog.component.ts
├── lesson-delete-confirm-dialog.component.ts
└── card-delete-confirm-dialog.component.ts
```
