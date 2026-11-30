# Архитектура: курсы (`course-builder`, `course-catalog`, `program-builder`)

Курсы (`Course`), программы (`Program`) и уроки (`Lesson`). Каталог — `/courses`; CRUD курсов и программ — в Проводнике контента `/tools/content` (legacy-маршрут `/tools/courses` редиректит туда).

## Назначение

- **course-builder** — CRUD курсов для авторов: создание, редактирование, просмотр, экспорт.
- **program-builder** — CRUD программ (учебных треков) внутри курса: создание, редактирование, удаление.
- **course-catalog** — каталог опубликованных курсов для выбора в практике.

## Структура

```text
features/course-builder/     # dialog-редактор курса (открывается из Проводника контента)
├── components/
│   ├── course-builder-dialog/    # dialog создания/редактирования курса
│   ├── course-form/              # форма курса
│   └── reset-overlay-dialog/     # диалог сброса оверлея
├── services/
├── types/
├── utils/
├── models/
└── index.ts

features/program-builder/    # dialog-редактор программ (открывается из Проводника контента)
├── components/
│   ├── program-form/               # форма программы (title, requiredTier, description, published)
│   └── program-builder-dialog/     # dialog CRUD программ
├── services/
│   └── program-builder.store.ts
├── types/
├── utils/
└── index.ts

features/course-catalog/     # /courses (published)
├── components/
│   ├── course-list/            # список курсов (вкладка «Курсы»)
│   ├── course-settings/        # настройки каталога
│   └── program-list/           # список программ (вкладка «Программы»)
├── services/
├── utils/
├── models/
└── index.ts

pages/course-catalog/course-catalog-page/   # точка входа маршрута /courses
entities/course/search/          # поиск по курсам
entities/course/model/           # типы Course и Lesson (course.types.ts, lesson.types.ts)
entities/program/                # сущность Program (модели, API, репозиторий, поиск)
entities/lesson/                 # Lesson: prerequisites, picker, API-адаптер
```

> **Примечание:** standalone-страница `pages/course-builder/` удалена. `course-builder-dialog` и `program-builder-dialog` открываются из detail-панели Проводника контента (`/tools/content`); страница `pages/course-catalog/course-catalog-page/` остаётся точкой входа `/courses`.

## Иерархия

```mermaid
classDiagram
  class Course {
    +id: string
    +title: string
    +languagePair: LanguagePair
    +published: boolean
    +programIds: string[]
  }
  class Program {
    +id: string
    +courseId: string
    +lessonIds?: string[]
    +requiredTier: PaymentTier
    +published: boolean
  }
  class Lesson {
    +id: string
    +programId: string
    +scenarioIds: string[]
    +prerequisiteLessonIds: string[]
    +order: number
  }
  class Scenario {
    +id: string
    +cardSource: ScenarioCardSource
  }
  Course "1" --> "*" Program : contains
  Program "1" --> "*" Lesson : contains
  Lesson "1" --> "*" Scenario : references
```

## Форма курса (`CourseFormComponent`)

Диалог «Редактирование курса» использует `mat-tab-group` с **6 вкладками**:

| Вкладка           | Содержание                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Основное**      | Название каталога, описание, статус авторства, published                                                          |
| **Практика**      | Режим навигации, requireLessonForScenarios, enforceLessonPrerequisites, allowDifficultyFilter                     |
| **Идея каталога** | Markdown-поле для описания идеи (authoring.idea)                                                                  |
| **Размещение**    | Селектор иерархии контента (`languagePair`)                                                                       |
| **Публикация**    | Published-флаг, `requiredTier`                                                                                    |
| **Экспорт**       | `<app-export-import-panel mode="tab">`: PDF (без подсказок / с ответами), JSON (CourseBundle), SCORM/xAPI, импорт |

Экспорт вынесен на отдельную вкладку — это операции, а не редактирование данных, поэтому они не влияют на dirty-state формы.

Кнопки экспорта используют горизонтальное расположение: иконка слева, текст справа (`flex-direction: row`).

## Форма программы (`ProgramFormComponent`)

Диалог «Редактирование программы» содержит **4 поля**:

| Поле           | UI-контроль    | Описание                                                |
| -------------- | -------------- | ------------------------------------------------------- |
| `title`        | `mat-input`    | Название (1–200 символов)                               |
| `requiredTier` | `mat-select`   | Уровень доступа: `FREE`, `STARTER`, `GROWTH`, `PREMIUM` |
| `description`  | `mat-textarea` | Описание для каталога                                   |
| `published`    | `mat-checkbox` | Опубликовать (только edit mode)                         |

- `requiredTier` — обязательное поле, дефолт `FREE`.
- `languagePairId` — не отображается в форме, извлекается из `Course` при создании.
- `lessonIds` — не редактируется в диалоге (управляется через lesson-builder).
- Dirty-state отслеживается через сравнение draft с initial программой.

## Прогресс

- `LearningResult.courseId`, `lessonId` — агрегация в `LearningResultsStore`.
- Prerequisites уроков — `lesson-prerequisites.utils`.

## Связанные документы

- [DOMAIN.md](../PRODUCT/DOMAIN.md#иерархия-контента) · [ARCHITECTURE.home.md](./ARCHITECTURE.home.md)
