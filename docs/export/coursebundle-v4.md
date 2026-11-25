# CourseBundle v4: контракт экспорта и импорта

Документ фиксирует ID-less контракт JSON-экспорта `formatVersion: 4` и правила
обратного импорта. Относится к коду:

- [`coursebundle-v4.ts`](../../src/app/shared/export/formats/json/coursebundle-v4.ts) — сборка v4;
- [`course-bundle.types.ts`](../../src/app/entities/course/utils/course-bundle.types.ts) — типы v4;
- [`course-bundle.utils.ts`](../../src/app/entities/course/utils/course-bundle.utils.ts) — валидация;
- [`content-import-adapter.ts`](../../src/app/shared/export/formats/json/content-import-adapter.ts) — v4 → backend import DTO;
- [`course-bundle-v4-import.ts`](../../src/app/entities/course/utils/course-bundle-v4-import.ts) — v4 → доменные сущности (in-app/CLI);
- [`card-enums.ts`](../../src/app/entities/card/model/card-enums.ts) — канонизация `kind`/`difficulty`.

## 1. Инварианты

1. **ID-less.** В файле нет ID базы: `id`, `courseId`, `programId`, `lessonId`,
   `scenarioId`, `authorId`, `languagePairId`, `*Ids`. Проверка выполняется
   только на доменных уровнях (`course`, `program`, `lesson`, `scenario`, `card`,
   `scope`, `root`, `externalReferences`). Внутри JSONB (`practiceSettings`,
   `authoring`, `cardSource.criteria`), `meta` и kind-specific полей карточки
   пользовательские ключи вроде `defaultLessonId` или `activeCourseId`
   сохраняются.
2. **Иерархия структурой.** Дерево `course.programs[].lessons[].scenarios[].cards[]`
   задаёт вложенность. Массивы ID (`programIds`, `lessonIds`, `scenarioIds`,
   `cardIds`) в файл не пишутся.
3. **Связи — `ref`.** File-local `ref` вычисляется из позиции:
   `c0`, `p0`, `p0/l0`, `p0/l0/s0`, `p0/l0/s0/c0`; detached-карточка —
   `p0/l0/s0/d0`. `ref` уникален и не является ID базы.
4. **Один источник истины карточки.** `published`, `requiredTier`,
   `difficulty`, `tags` — top-level. `meta` — только каталожно-фонетические
   поля: `knownLanguage`, `learningLanguage`, `pinyin`, `tones`, `updatedAt`.
5. **Канонические enum.** `kind` — `CardKind` (`select`, `code-select`, …),
   `difficulty` — `CardDifficulty` (`beginner`, …). `SELECT`/`BEGINNER`
   в v4 не создаются, а валидатор их отклоняет.
6. **Сырые DTO не протекают.** `content`, `dataJson`, `card_order` удаляются
   при сборке карточки и защитно — при сборке import `dataJson`.

## 2. Backend → v4 → домен

| Поле / сущность                                             | Backend / домен                   | v4                                                  | Статус     | Примечание                                                                                                                       |
| ----------------------------------------------------------- | --------------------------------- | --------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Курс: `title`, `description`                                | строка                            | `course.title`, `course.description`                | сохранено  |                                                                                                                                  |
| Курс: `languagePair`                                        | коды или `languagePairId`         | `course.languagePair { known, learning }`           | выводится  | Числовой `languagePairId` в файл не пишется                                                                                      |
| Курс: `published`                                           | boolean                           | `course.published`                                  | сохранено  | Обязательное поле                                                                                                                |
| Курс: `requiredTier`, `visibility`, `order`                 | enum/число                        | top-level                                           | сохранено  |                                                                                                                                  |
| Курс: `createdAt`, `updatedAt`                              | ISO 8601                          | top-level                                           | сохранено  | Информационно                                                                                                                    |
| Курс: `author`                                              | `{ login }` или `authorId`        | `course.author.login`, `sourceAuthor.login`         | выводится  | `authorId` → `login` даёт warning `AUTHOR_LOGIN_FALLBACK`                                                                        |
| Курс: `authoring`                                           | JSONB                             | `course.authoring`                                  | сохранено  | JSONB не очищается от ID-подобных ключей                                                                                         |
| Курс: `authoringIdea`, `ideaUpdatedAt`                      | строка                            | top-level                                           | сохранено  | Fallback из `authoring.idea`                                                                                                     |
| Курс: `practiceSettings`                                    | JSONB                             | `course.practiceSettings`                           | сохранено  | Ключи `*Id` не вырезаются                                                                                                        |
| Программа / урок / сценарий: поля                           | домен                             | узлы дерева                                         | сохранено  | `title`, `description`, `slug`, `published`, `requiredTier`, `visibility`, `order`, timestamps, `authoringIdea`, `ideaUpdatedAt` |
| Программа / урок: `prerequisite*Ids`                        | массив ID                         | `prerequisiteRefs`                                  | структурно | Внешние узлы → `externalReferences`                                                                                              |
| Сценарий: `cardSource.mode=fixed`                           | `cardIds`                         | `{ mode: 'fixed' }` + `cards[]`                     | структурно | Список карточек выводится из вложенности                                                                                         |
| Сценарий: `cardSource.mode=snapshot`                        | `cardIds`, `criteria`, `frozenAt` | `{ mode: 'snapshot', frozenAt, criteria?, limit? }` | структурно | `criteria` санитизирован                                                                                                         |
| Сценарий: `cardSource.mode=criteria`                        | `criteria`                        | `{ mode: 'criteria', criteria, resolvable: false }` | структурно | Структурные фильтры вырезаются с warning                                                                                         |
| Карточка: `kind`                                            | `SELECT` / `select`               | `select`                                            | сохранено  | Нормализуется при экспорте и импорте                                                                                             |
| Карточка: `title`, `appearance`                             | домен                             | top-level                                           | сохранено  |                                                                                                                                  |
| Карточка: `published`, `requiredTier`, `difficulty`, `tags` | домен / `meta`                    | top-level                                           | сохранено  | Legacy `meta.*` читается как fallback                                                                                            |
| Карточка: `meta`                                            | каталог + фонетика                | `meta`                                              | сохранено  | Только `knownLanguage`, `learningLanguage`, `pinyin`, `tones`, `updatedAt`                                                       |
| Карточка: kind-specific поля                                | домен                             | top-level                                           | сохранено  | `promptKnown`, `optionsLearning`, `correctIndex`, …                                                                              |
| Карточка: `authorId`                                        | домен                             | —                                                   | потеряно   | Наследуется от курса (см. §4)                                                                                                    |
| Программа / урок / сценарий: `authorId`                     | домен                             | —                                                   | потеряно   | Наследуется от курса, warning `NODE_AUTHOR_INHERITED`                                                                            |
| `sourceAuthorId`                                            | ID экспортёра                     | `sourceAuthor.login`                                | выводится  |                                                                                                                                  |
| `stats`                                                     | —                                 | `stats`                                             | выводится  | Количество узлов                                                                                                                 |
| Ссылки вне файла                                            | ID                                | `externalReferences`                                | структурно | Без ID, по `slug`/`title`                                                                                                        |
| Detached-карточки criteria-сценария                         | домен                             | `detachedCards[]`                                   | сохранено  | Импорт backend пропускает (warning `DETACHED_ROOT`)                                                                              |

## 3. `criteria` / `snapshot` / `fixed`

- **fixed** — в `cardSource` остаётся только `{ mode: 'fixed' }`; карточки
  берутся из `cards[]`. Импорт строит `cardIds` из вложенности.
- **snapshot** — `frozenAt` обязателен. `criteria` (если был) санитизируется:
  остаются `query`, `knownLanguage`, `learningLanguage`, `difficulty`, `kinds`,
  `tags`, `published`. `limit` переносится.
- **criteria** — `resolvable` всегда `false`: результат зависит от целевой БД.
  Структурные фильтры `courseId`, `programId`, `lessonId`, `scenarioId`, `page`
  вырезаются и порождают warning `CRITERIA_STRUCTURAL_FILTERS_DROPPED`.
- При импорте criteria-сценария с вложенными карточками применяется
  `criteriaPolicy` (по умолчанию `fixed`), о чём сообщает
  `CRITERIA_POLICY_APPLIED`.

## 4. Авторство: наследование от курса

Принят вариант **B**: автор любого узла ниже курса равен автору курса.

- В v4 `authorId`/`author` узлов не пишутся.
- In-app импорт проставляет `authorId` программы, урока и сценария из
  `course.author.login` / `sourceAuthor.login` (fallback `local-user`).
- Backend import-DTO принимает только top-level `author`; авторство узлов
  определяется текущей сессией/курсом.
- Если при экспорте у узла был собственный автор, отличный от автора курса,
  экспорт сообщает `NODE_AUTHOR_INHERITED`.
- Расширение backend-контракта для авторства узлов — отдельная задача.

## 5. `languagePairId`

- В v4 пишутся только коды: `course.languagePair = { known, learning }`.
- Числовой `languagePairId` не переносится.
- При backend-импорте `ImportService` разрешает коды через справочник
  языковых пар. Если пара не найдена — warning `LANGUAGE_PAIR_UNRESOLVED`;
  backend может отклонить импорт.
- Пара курса обязательна: отсутствие/совпадение кодов — ошибка валидации
  `V4_LANGUAGE_PAIR_REQUIRED` / `V4_LANGUAGE_PAIR_INVALID`.

## 6. Warnings

| Код                                   | Когда                                                                        | Где видно               |
| ------------------------------------- | ---------------------------------------------------------------------------- | ----------------------- |
| `CRITERIA_STRUCTURAL_FILTERS_DROPPED` | Из `criteria` вырезаны `courseId`/`programId`/`lessonId`/`scenarioId`/`page` | Экспорт (snackbar)      |
| `AUTHOR_LOGIN_FALLBACK`               | `course.author.login` собран из числового `course.authorId`                  | Экспорт                 |
| `NODE_AUTHOR_INHERITED`               | Автор программы/урока/сценария/карточки заменён автором курса                | Экспорт                 |
| `PREREQUISITE_REFS_DROPPED`           | Backend-импорт не принимает `prerequisiteRefs`                               | Импорт (preview dialog) |
| `LANGUAGE_PAIR_UNRESOLVED`            | Пара не найдена в справочнике                                                | Импорт                  |
| `EXTERNAL_REFERENCES_IGNORED`         | В файле есть `externalReferences`                                            | Импорт                  |
| `DETACHED_ROOT`                       | Корень — detached-карточка                                                   | Импорт                  |
| `CRITERIA_POLICY_APPLIED`             | Criteria-сценарий содержит карточки                                          | Импорт                  |

Warnings экспорта попадают в `ExportResult.warnings` и объединяются с
backend-предупреждениями в `ExportService`; warnings импорта — в
`ImportPreview.warnings` и показываются в диалоге.

## 7. Чек-лист lossless-проверки нового поля

1. Поле есть в доменной модели и в backend DTO? Если нет — оно не может быть
   сохранено без warning.
2. Это ID/ссылка? Используйте `ref`/`slug`/`naturalKey`, не ID.
3. Это JSONB? Убедитесь, что `stripIdFields` и валидатор не рекурсируют в него.
4. Это каталоговое поле карточки? Оно должно быть top-level, а не в `meta`.
5. Это enum? Добавьте нормализацию в `card-enums.ts` и проверку в
   `validateCourseBundleV4`.
6. Обновите таблицу §2 и добавьте регрессионный тест в
   [`coursebundle-v4.spec.ts`](../../src/app/shared/export/formats/json/coursebundle-v4.spec.ts).
7. Проверьте round-trip: экспорт → parse → in-app import → повторный экспорт
   должен быть идемпотентен (без неожиданных diff).
