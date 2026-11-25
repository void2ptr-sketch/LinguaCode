# План: точность контракта CourseBundle v4 (export ↔ import)

## 1. Цель

Устранить скрытые потери данных при экспорте в JSON v4 и сделать поведение
round-trip предсказуемым и задокументированным:

- `stripIdFields` не должен удалять пользовательские ключи внутри JSONB;
- `kind`/`difficulty` карточки должны быть каноническими уже в v4;
- у карточки должен быть один источник истины для каталоговых метаданных;
- потеря авторства ниже уровня курса и санитизация `criteria` должны быть
  либо устранены, либо явно видны в `warnings`;
- контракт v4 фиксируется документом и регрессионными тестами.

## 2. Границы

### В scope

- [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts)
- [`content-import-adapter.ts`](../src/app/shared/export/formats/json/content-import-adapter.ts)
- [`course-bundle-v4-import.ts`](../src/app/entities/course/utils/course-bundle-v4-import.ts)
- [`course-bundle.types.ts`](../src/app/entities/course/utils/course-bundle.types.ts)
- [`course-bundle.utils.ts`](../src/app/entities/course/utils/course-bundle.utils.ts) (валидация)
- [`export.service.ts`](../src/app/shared/export/services/export.service.ts) (warnings)
- [`export.types.ts`](../src/app/shared/export/types/export.types.ts) (коды warnings)
- спеки: [`coursebundle-v4.spec.ts`](../src/app/shared/export/formats/json/coursebundle-v4.spec.ts),
  [`content-import-adapter.spec.ts`](../src/app/shared/export/formats/json/content-import-adapter.spec.ts)
- новый документ `docs/export/coursebundle-v4.md`

### Out of scope

- изменение backend-контракта `POST /api/v1/content/import`;
- добавление `authorId`/`author` в сгенерированные import-DTO;
- миграция legacy v1/v2/v3;
- изменение SCORM-экспорта.

## 3. Требуемое решение перед реализацией

**Авторство узлов ниже курса.** Два варианта:

| Вариант                               | Суть                                                                    | Плюсы                                   | Минусы                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| A. `author: { login }` на каждом узле | Добавить в `ProgramNodeV4`/`LessonNodeV4`/`ScenarioNodeV4`/`CardNodeV4` | Сохраняет атрибуцию, ID-less-совместимо | Backend import-DTO не принимает автора узла; in-app и backend импорт разойдутся |
| B. Наследование от курса + warning    | Явно задокументировать, что автор узла = автор курса                    | Не меняет контракт, минимум кода        | Атрибуция теряется                                                              |

**Рекомендация:** вариант B на этом этапе; вариант A — отдельная задача после
расширения backend import-контракта. Пункт 7 плана выполняется по варианту B.

## 4. Шаги

### Шаг 1. Зафиксировать текущее поведение тестами (baseline)

Файлы:

- `src/app/shared/export/formats/json/coursebundle-v4.spec.ts`
- `src/app/shared/export/formats/json/content-import-adapter.spec.ts`

Кейсы:

1. `authoringStatus: 'materialized'` → `course.authoring.status === 'materialized'`.
2. `authoringStatus: 'draft'` без идеи → `course.authoring` отсутствует.
3. `Scenario.authorId` и `Lesson.authorId` не попадают в JSON; на импорте
   сценарий получает автора курса.
4. `criteria`-сценарий: `courseId`/`programId`/`lessonId`/`scenarioId` и `page`
   вырезаются, `resolvable === false`.
5. `practiceSettings: { defaultLessonId: 'l1' }` — сейчас теряется (тест
   фиксирует баг, помечается `it.fails`/`todo`, если принят такой стиль).
6. Карточка с сырым `content`/`dataJson` не должна давать вложенный
   `dataJson.content`.

Критерий: тесты воспроизводят текущее поведение и падают после фиксов только
там, где поведение осознанно меняется.

### Шаг 2. Сузить `stripIdFields`

Файл: `src/app/shared/export/formats/json/coursebundle-v4.ts`

- Ввести контекст обхода: удалять ID-ключи только на доменных уровнях
  (`course`, `program`, `lesson`, `scenario`, `card`, `externalReferences`,
  `scope`, `root`).
- Не рекурсировать в `practiceSettings`, `authoring`, `cardSource.criteria`
  (они уже санитизированы отдельно) и в kind-specific поля карточки.
- Сохранить финальную страховку для доменных полей: явный список
  (`id`, `courseId`, `programId`, `lessonId`, `scenarioId`, `authorId`,
  `languagePairId`, `*Ids`), а не регулярка по всему дереву.
- Обновить `validateCourseBundleV4`, если он опирается на рекурсивную проверку
  ID-ключей: оставить строгую проверку доменных полей, но не JSONB.

Критерий: `practiceSettings.defaultLessonId` и `activeCourseId` переживают
экспорт; ни один доменный ID-ключ не появляется в v4.

### Шаг 3. Канонизировать `kind` и `difficulty` в v4

Файл: `src/app/shared/export/formats/json/coursebundle-v4.ts`

- Вынести/переиспользовать маппинг `SELECT → select`,
  `BEGINNER → beginner` (сейчас в
  [`card-backend-adapter.ts`](../src/app/entities/card/model/card-backend-adapter.ts:40)).
  Предпочтительно — общий util в `src/app/entities/card/model/`, чтобы не
  тянуть адаптер в экспорт.
- В `buildCardNode` нормализовать `kind` и `difficulty`, а не копировать как есть.
- В `validateCourseBundleV4` добавить проверку: `kind` входит в `CardKind`,
  `difficulty` — в `CardDifficulty` (или пусто).

Критерий: v4 с `kind: "SELECT"` больше не создаётся; валидатор его отклоняет.

### Шаг 4. Один источник истины для метаданных карточки

Файлы:

- `src/app/shared/export/formats/json/coursebundle-v4.ts`
- `src/app/shared/export/formats/json/content-import-adapter.ts`

- Определить канонический набор: `published`, `requiredTier`, `difficulty`,
  `tags` — top-level; `meta` — только каталожные поля
  (`knownLanguage`, `learningLanguage`, `pinyin`, `tones`, `updatedAt`).
- Убрать дублирование при сборке `meta` и при `buildCardDataJson`.
- Обновить типы `CardIndexMetaV4`, если поля становятся взаимоисключающими.

Критерий: в JSON нет одновременного `difficulty` и `meta.difficulty`;
`dataJson` не содержит служебных top-level полей.

### Шаг 5. Защита от сырых DTO в карточке

Файл: `src/app/shared/export/formats/json/coursebundle-v4.ts`

- В `buildCardNode` явно удалять `content`, `dataJson` (и `card_order`) перед
  spread, чтобы сырой DTO не протекал в v4.
- В `buildCardDataJson` добавить защитную очистку `content`/`dataJson`.

Критерий: тест из шага 1.6 проходит; вложенного `dataJson.dataJson` нет.

### Шаг 6. Warnings вместо молчаливых потерь

Файлы:

- `src/app/shared/export/types/export.types.ts`
- `src/app/shared/export/services/export.service.ts`
- `src/app/shared/export/formats/json/content-import-adapter.ts`
- `src/app/shared/export/formats/json/coursebundle-v4.ts` (возврат диагностики
  либо отдельный `collectV4Warnings`)

Новые коды:

- `CRITERIA_STRUCTURAL_FILTERS_DROPPED` — вырезаны `courseId`/`programId`/
  `lessonId`/`scenarioId`/`page`.
- `AUTHOR_LOGIN_FALLBACK` — `author.login` собран из числового `authorId`.
- `NODE_AUTHOR_INHERITED` — автор программы/урока/сценария заменён автором курса.
- `PREREQUISITE_REFS_DROPPED` — при импорте неизвестные `prerequisiteRefs`
  отброшены.

Критерий: каждое из перечисленных событий видно в UI экспорта/импорта; ни одно
не логируется только в консоль.

### Шаг 7. Задокументировать контракт v4

Новый файл: `docs/export/coursebundle-v4.md`

Разделы:

1. Инварианты (ID-less, `ref`, вложенность).
2. Таблица «Backend → v4 → домен» с явными статусами
   (сохранено / структурно / выводится / потеряно).
3. Правила `criteria`/`snapshot`/`fixed`.
4. Авторство: наследование от курса (вариант B) и ограничение backend-импорта.
5. `languagePairId`: только коды, восстановление через справочник.
6. Список warnings и их кодов.
7. Чек-лист lossless-проверки для новых полей.

Критерий: документ покрывает все поля из таблиц анализа и ссылается на код.

### Шаг 8. Проверка

- `npm test -- --include='**/coursebundle-v4.spec.ts'` (или принятая в проекте
  команда запуска).
- `npm test -- --include='**/content-import-adapter.spec.ts'`.
- `npm run lint`.
- Ручной round-trip: экспорт `export/course-demo-card-kinds.linguacode-course.json`
  → импорт в overlay → повторный экспорт → diff без неожиданных изменений.
- Проверить, что `export/*.json` и `public/data/export/**` не изменились
  семантически (кроме ожидаемых нормализаций).

Критерий: зелёные тесты и lint; повторный экспорт стабилен (idempotent).

## 5. Порядок и зависимости

```mermaid
flowchart TD
    S1["1. Baseline тесты"] --> S2["2. Сузить stripIdFields"]
    S1 --> S3["3. Нормализация kind/difficulty"]
    S2 --> S5["5. Защита от сырых DTO"]
    S3 --> S4["4. Единый источник метаданных"]
    S2 --> S6["6. Warnings"]
    S4 --> S6
    S5 --> S6
    S6 --> S7["7. Документ контракта"]
    S7 --> S8["8. Проверка"]
```

Шаги 2 и 3 независимы; шаг 4 зависит от 3; шаги 5–6 — от 2–4.

## 6. Риски и откат

| Риск                                             | Митигация                                                                                    |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Ослабление `stripIdFields` пропустит доменный ID | Явный список доменных ключей + тест «ни одного `^id$                                         | Id$` на доменных уровнях» |
| Изменение `meta` сломает импорт старых файлов    | Импорт читает `difficulty` как `node.difficulty ?? node.meta.difficulty`; сохранить fallback |
| Новые warnings изменят snapshot-тесты UI         | Обновить ожидания в спеках экспорта                                                          |
| Backend отклонит `kind` в другом регистре        | Нормализация до отправки + валидатор                                                         |

Откат: изменения локальны в v4-пайплайне; при проблемах достаточно вернуть
предыдущую реализацию `stripIdFields`/`buildCardNode` без миграций данных.

## 7. Критерии готовности

- [x] `practiceSettings` с ключами `*Id` сохраняется без потерь.
- [x] В v4 нет `SELECT`/`BEGINNER`; валидатор это контролирует.
- [x] У карточки один источник истины для `published`/`requiredTier`/
      `difficulty`/`tags`.
- [x] Сырой `content`/`dataJson` не попадает в v4.
- [x] Потери авторства и `criteria` видны в `warnings`.
- [x] `docs/export/coursebundle-v4.md` описывает контракт и статусы полей.
- [x] Round-trip на существующих фикстурах идемпотентен.
