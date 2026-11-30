# CourseBundle — перенос пользовательского курса в общий каталог

> **Актуально:** JSON-экспорт из приложения по умолчанию — **CourseBundle v4 (ID-less)**.
> Полный контракт — [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md).
> Seed-контент приложения собирается в v4 скриптом `npm run export:content-seed`
> (источники — `scripts/fixtures/v2/`, результат — `public/data/export/v4/`).
> Разделы про v1/v2 ниже сохранены как legacy-справка; CLI-скрипт
> `npm run export:course-bundle` по-прежнему формирует v2 для папки `export/`.

## Для автора (создателя курса)

1. Создайте курс в **Проводнике контента** (`/tools/content`, диалог «Конструктор курсов»).
2. Убедитесь, что все сценарии используют режим **fixed** или **snapshot** (не criteria).
3. Нажмите кнопку **Экспорт файла** (иконка `file_download`) рядом с курсом в списке.
4. Сохраните `.linguacode-course.json` на диск.
5. Передайте файл maintainer'у проекта (через email, PR или issue).

### Требования к id

При создании курса, уроков, сценариев и карточек используйте уникальные префиксы,
чтобы избежать коллизий при импорте в seed:

- Курс: `course-my-topic`
- Урок: `lesson-my-topic-1`
- Сценарий: `scenario-my-topic-1`
- Карточка: `card-my-topic-1`

## Для maintainer'а

### Экспорт seed → v2

```bash
npm run export:course-bundle -- --slug <slug> [--output <path>]
```

Опции:

| Опция      | Описание                                                                        |
| ---------- | ------------------------------------------------------------------------------- |
| `--slug`   | Уникальный идентификатор курса для экспорта (обязательно)                       |
| `--output` | Путь к выходному файлу (по умолчанию: `./export/<slug>.linguacode-course.json`) |

**Что делает скрипт:**

1. Находит курс по slug в `content-manifest.json`.
2. Загружает seed-файл (nested format: `programs → lessons → scenarios → cards`).
3. Трансформирует в v2 структуру с обёртками (`program`, `lesson`, `scenario`, `card`).
4. Собирает `cardSource.cardIds` из inline `cards[]` или `_cardIds`.
5. Проверяет замыкание зависимостей (все ID связаны).
6. Записывает JSON-файл в формате v2.

**Пример:**

```bash
# Экспорт в стандартную папку export/
npm run export:course-bundle -- --slug course-zh-radicals-214

# Экспорт в произвольный файл
npm run export:course-bundle -- --slug course-demo-card-kinds --output ./my-course.json
```

### Импорт курса в seed

```bash
npm run import:course-bundle -- --bundle ./path/to/course.linguacode-course.json --slug my-course
```

Опции:

| Опция       | Описание                                               |
| ----------- | ------------------------------------------------------ |
| `--bundle`  | Путь к CourseBundle JSON (обязательно)                 |
| `--slug`    | Уникальный идентификатор для имен файлов (обязательно) |
| `--replace` | Перезаписать существующие файлы seed при коллизиях id  |

### Что делает скрипт

1. Валидирует формат пакета (formatVersion, замкнутость графа).
2. Проверяет коллизии id с существующим seed.
3. Нормализует данные для seed:
   - `authorId` → `'system'`
   - `published` → `true`
   - `updatedAt` → текущая дата
4. Для v2/v4 записывает nested-файл `public/data/courses/{slug}.json`; для legacy v1 — `courses/{slug}-course.json`, `scenarios/{slug}-scenarios.json`, `{slug}-cards.json`.
5. Обновляет `public/data/content-manifest.json` (добавляет путь к новому файлу).

> Для системных курсов используйте `npm run export:content-seed`: он собирает v4 из `scripts/fixtures/v2/` в `public/data/export/v4/` и сам обновляет манифест.

### Проверка после импорта

```bash
# Собрать проект
npm run build:prod

# Запустить тесты
npm run test:ci
```

Убедитесь, что курс появился в `/courses` в приложении.

### Commit checklist

- [ ] `public/data/courses/{slug}.json` (v2/v4) или набор legacy-файлов (v1)
- [ ] `public/data/content-manifest.json` (изменения)
- [ ] при изменении системного seed — `public/data/export/v4/*.json` и `version` в манифесте

## Формат CourseBundle

> **Статус:** JSON-экспорт из UI и seed-пайплайн (`npm run export:content-seed`)
> используют v4 (см. [COURSE-BUNDLE-V4.md](../FORMATS/COURSE-BUNDLE-V4.md)).
> CLI-скрипт `npm run export:course-bundle` продолжает генерировать v2 для `export/`.
> Формат v1 поддерживается только для импорта (обратная совместимость).

### Формат v2 (основной) — вложенная древовидная структура

```typescript
type CourseBundle = {
  formatVersion: 2;
  exportedAt: string; // ISO
  sourceAuthorId?: string; // local-user из overlay
  course: Course; // единственный курс
  programs: ProgramBundle[]; // программы с порядком
};

type ProgramBundle = {
  program: Program;
  order: number;
  lessons: LessonBundle[];
};

type LessonBundle = {
  lesson: Lesson;
  order: number;
  scenarios: ScenarioBundle[];
};

type ScenarioBundle = {
  scenario: Scenario;
  order: number;
  cards: CardBundle[];
};

type CardBundle = {
  card: Card;
  order: number;
  meta: CardIndexMetaOverride; // объединённые метаданные
};
```

**Ключевые изменения v2:**

- Вложенная структура вместо плоских массивов
- Каждый уровень сохраняет ВСЕ поля родительского типа
- Поле `order` для явного порядка на каждом уровне
- `meta` объединён с `card.meta` в `CardBundle[].meta` (без отдельного `cardIndexMeta`)
- Поле `authoring.idea` сохраняется в `course.authoring.idea`

### Формат v1 (устаревший, только импорт)

```typescript
type CourseBundleV1 = {
  formatVersion: 1;
  exportedAt: string; // ISO
  sourceAuthorId?: string; // local-user из overlay
  course: {
    courses: Course[]; // ровно 1 курс
    programs: Program[];
    lessons: Lesson[];
  };
  scenarios: Scenario[];
  cards: Card[];
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
};
```

> **Формат v1 устарел.** Поддерживается только для импорта старых пакетов.
> Seed-экспорт (`export:course-bundle`) генерирует v2; JSON-экспорт из UI — v4.
> При работе с новыми курсами используйте v4.

### Правила замыкания зависимостей

**v2:**

- `course.programIds` → все `programs`
- `program.lessonIds` → все `lessons`
- `lesson.scenarioIds` → все `scenarios`
- `scenario.cardSource.cardIds` → все `cards`
- Для каждой карточки — запись в `CardBundle[].meta`

**v1:**

- Из `course.lessonIds` → все `lessons`
- Из `lesson.scenarioIds` → все `scenarios`
- Из `scenario.cardSource` → все `cardIds` (только `fixed` и `snapshot`)
- Для каждой карточки — запись в `cardIndexMeta`

## Импорт через GUI

### Для автора (загрузка в приложение)

1. Откройте курс в **Проводнике контента** (`/tools/content`) и нажмите «Редактировать».
2. Нажмите "Редактировать" на нужном курсе.
3. Перейдите на вкладку **Экспорт**.
4. Нажмите **"Импорт JSON (CourseBundle)"** и выберите `.json` файл.
5. В диалоге подтверждения проверьте данные и нажмите "Импортировать".
6. Курс появится в списке и в локальном каталоге.

### Что импортируется

- Курс + программа(ы) + урок(и) + сценарии + карточки + meta
- Данные записываются в overlay (`lingua-code.user-content.v1`)
- Существующие сущности с совпадающими ID будут обновлены
- Сценарии в `criteria` режиме не импортируются (как и при экспорте)

### Ограничения

- Размер файла ограничен ~5 МБ (лимит localStorage)
- При большом количестве карточек пакет может превысить лимит — появится предупреждение
- Импорт поддерживает форматы v1–v4; seed-экспорт генерирует v2, JSON-экспорт из UI — v4

## Ограничения MVP

| Тема                  | MVP-поведение                               |
| --------------------- | ------------------------------------------- |
| Сценарии criteria     | Экспорт запрещён; нужен fixed/snapshot      |
| Прогресс обучения     | Не входит в пакет                           |
| Обновление курса      | Новый bundle → повторный import (--replace) |
| Права автора          | Attribution в sourceAuthorId                |
| In-app import         | Не в MVP — только seed через репозиторий    |
| Backend / URL publish | Не в MVP — следующий этап                   |

## Troubleshooting

### Коллизии id

```
Найдены коллизии id с существующим seed.
```

Используйте `--replace` для перезаписи, либо измените id в CourseBundle.

### Criteria-сценарии

```
Сценарий «...» использует criteria-режим.
```

Переведите сценарий в режим `fixed` или `snapshot` в конструкторе сценариев перед экспортом.

### export:content-seed затирает imported-курсы

Начиная с G15, `export-content-seed.mjs` сохраняет imported-записи в manifest.
Если вы вручную правили manifest, убедитесь, что ваши изменения не потерялись.

## Миграция с v1 на v2

### Что изменилось

| Аспект              | v1 (устаревший)                                                          | v2 (основной)                                                                  |
| ------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Структура           | Плоские массивы (`courses`, `programs`, `lessons`, `scenarios`, `cards`) | Вложенная иерархия (`course` → `programs` → `lessons` → `scenarios` → `cards`) |
| Порядок             | Нет явного порядка                                                       | `order: number` на каждом уровне                                               |
| Метаданные карточек | Отдельный `cardIndexMeta` на верхнем уровне                              | `meta` в каждом `CardBundle`                                                   |
| Идея курса          | Поле `authoring.idea` терялось                                           | Сохраняется в `course.authoring.idea`                                          |

### Как мигрировать

1. **Новые курсы** — JSON-экспорт из UI генерирует v4; seed-экспорт генерирует v2. Никаких действий не требуется.
2. **Старые пакеты v1** — импорт поддерживает обратную совместимость. Скрипт `import:course-bundle` автоматически конвертирует v1 во внутреннее представление v2.
3. **Seed-файлы** — при импорте в seed данные нормализуются независимо от формата пакета. Seed-формат не меняется.

### Что делать, если encountered v1 пакет

Если вы получили пакет v1 от автора:

- Импортируйте его через `npm run import:course-bundle` — скрипт обработает v1 автоматически.
- Попросите автора экспортировать курс заново — JSON-экспорт из UI генерирует v4.

### Формат seed-файлов карточек

| Формат | Структура                                 | Статус     |
| ------ | ----------------------------------------- | ---------- |
| v1     | `{ "cards": [...] }`                      | устаревший |
| v2     | `{ "scenarioId": "...", "cards": [...] }` | основной   |

- Файл карточек содержит карты одного сценария (1:1).
- `scenarioId` на верхнем уровне — идентификатор сценария, которому принадлежат все карты в файле.
- Каждая карта также содержит `scenarioId` внутри себя (дублирование для совместимости).
- Тип `CardsSeedFixture` определяет `scenarioId` как опциональное поле — загрузка работает как с ним, так и без.
- Все seed-файлы в `public/data/` приведены к v2-формату.
