# CourseBundle v4 (ID-less)

> **Статус:** контракт зафиксирован и реализован; v4 — формат JSON-экспорта по умолчанию.
> **Связанные документы:** [EXPORT-IMPORT.md](../FEATURES/EXPORT-IMPORT.md) · [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md) · [FILE-FORMATS.md](../DATA/FILE-FORMATS.md)
>
> **Область действия:** только JSON-формат CourseBundle. PDF/SCORM не затрагиваются.

## Сводка зафиксированных решений

| №   | Решение                                                                                        | Где зафиксировано                                                             |
| --- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | В v4 нет ID базы: запрещены `id`-подобные поля на всех уровнях                                 | [3.1](#31-инварианты), [3.7](#37-валидация-контракта)                         |
| 2   | Иерархия — вложенностью `course.programs[].lessons[].scenarios[].cards[]`                      | [3.2](#32-typescript-типы)                                                    |
| 3   | Порядок — позиция в массиве; `order` только информационный                                     | [3.1](#31-инварианты)                                                         |
| 4   | Карточки вложены в сценарий; `cardIds`/`cardRefs` не нужны; `criteria` — с `resolvable: false` | [3.4](#34-cardsource-в-v4)                                                    |
| 5   | Некорневые связи — `prerequisiteRefs` с файловыми `ref`                                        | [3.3](#33-схема-ref), [3.5](#35-внешние-ссылки-и-политика-externalreferences) |
| 6   | Внешние справочники — кодами: `languagePair { known, learning }`, `sourceAuthor { login }`     | [3.2](#32-typescript-типы)                                                    |
| 7   | Node-scoped экспорт: `scope`/`root` через `ref`/`title`, `externalReferences` без ID           | [3.6](#36-node-scoped-экспорт)                                                |
| 8   | Идемпотентность — опциональные `slug`/`naturalKey`; без них импорт = snapshot                  | [5.4](#54-идемпотентность-и-on-conflict)                                      |
| 9   | Импорт в БД — два прохода, одна транзакция, ID генерирует БД                                   | [5](#5-алгоритм-импорта-в-бд)                                                 |
| 10  | v1/v2/v3 остаются читаемыми; v4 — новый экспорт по умолчанию                                   | [6](#6-план-миграции-по-файлам)                                               |
| 11  | Валидация запрещает ID-поля; round-trip тест с игнорированием timestamp-ов                     | [3.7](#37-валидация-контракта), [8](#8-план-тестов)                           |

---

## 1. Цели и non-goals

### 1.1 Цели

1. **Файл переживает пересоздание БД.** Сейчас в CourseBundle v2/v3 попадают значения `BIGSERIAL`/sequence (`course.id`, `programId`, `lessonId`, `scenarioId`, `cardIds`, `languagePairId`, `authorId`). После `TRUNCATE ... RESTART IDENTITY` они меняются, а импортёры (`stringToId` в [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:34), `s2id` в [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:25)) всё равно переназначают ID «по своим правилам». v4 убирает двойную семантику: **в файле нет ID базы вообще**.
2. **Сохранить все внутренние связи.** Иерархия и порядок выражаются структурой файла, а prerequisites — файловыми `ref`, которые резолвятся в ID только на импорте.
3. **Сделать импорт детерминированным.** Один и тот же файл можно импортировать в чистую БД и получить эквивалентное дерево; ID генерирует БД.
4. **Оставить читаемыми v1/v2/v3.** Уже существующие файлы (`export/*.linguacode-course.json`, `public/data/**`) не ломаются.
5. **Дать валидируемый контракт.** ID-подобные поля должны отклоняться валидатором до записи в БД, а не «молча игнорироваться».

### 1.2 Non-goals

- Не меняется формат PDF/SCORM.
- Не выполняется миграция существующих v2/v3-файлов на v4 в рамках этой задачи.
- Не добавляются DB-колонки и Liquibase-миграции в рамках этой задачи (план — в [разделе 6](#6-план-миграции-по-файлам)).
- Не поддерживается инкрементальный diff/patch между двумя экспортами: v4 — это snapshot-дерево.
- Не переносятся бинарные ассеты (аудио, изображения, `public/assets/hanzi/*.json`): сохраняются только URL/ссылки.
- Не решается many-to-many «общая карточка в нескольких сценариях» (см. [7.3](#73-общие-карточки-many-to-many-vs-текущая-1n-схема)).

---

## 2. Терминология

| Термин                                 | Что это                                                                      | Где живёт                         | Уникальность            | Кто доверяет                     |
| -------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------- | ----------------------- | -------------------------------- |
| **DB ID**                              | Значение `BIGSERIAL`/`IDENTITY` (`app_data.courses.id` и т.п.)               | Только БД                         | Глобально в таблице     | Только БД                        |
| **Natural key** (`slug`, `naturalKey`) | Стабильный человекочитаемый ключ сущности, не связанный с sequence           | Файл и (опционально) БД-колонка   | В рамках родителя/курса | Импортёр для `ON CONFLICT`       |
| **File-local `ref`**                   | Ссылка на узел внутри конкретного файла                                      | Только файл                       | В пределах одного файла | Импортёр для резолва связей      |
| **Ref path**                           | `ref`, вычисленный из позиции узла: `p0`, `p0/l2`, `p0/l2/s1`, `p0/l2/s1/c0` | Только файл                       | В пределах файла        | Валидатор + импортёр             |
| **Placeholder**                        | Заглушка узла для внешней связи при политике `placeholder`                   | Файл (узел с `placeholder: true`) | По `ref`                | Импортёр создаёт черновую строку |
| **External reference**                 | Описание связи с сущностью вне файла                                         | Файл (`externalReferences[]`)     | Не требуется            | Импортёр по политике             |

Ключевое различие:

- `ref` **не является** ID базы и никогда не записывается в `id`. Он живёт только на время импорта: `Map<ref, dbId>`.
- `slug`/`naturalKey` **не являются** ID базы, но могут стать ключом идемпотентности в БД (`ON CONFLICT`).
- `ref` зависит от позиции в массиве. Перестановка элементов меняет `ref`, поэтому сравнивать два файла между собой нужно по `slug`/`naturalKey`, а не по `ref`.

---

## 3. Полный контракт v4

### 3.1 Инварианты

1. `formatVersion === 4` (число, как в v1/v2/v3).
2. **Запрещены ID-подобные ключи на любой глубине.** Валидатор рекурсивно проверяет каждое имя ключа регуляркой `^id$|Id$` и падает с `V4_ID_FIELD`. Это автоматически покрывает:
   - `id`, `courseId`, `programId`, `lessonId`, `scenarioId`;
   - `programIds`, `lessonIds`, `scenarioIds`, `cardIds`;
   - `languagePairId`, `authorId`, `sourceAuthorId`;
   - `scope.id`, `path[].id`, `root.courseId`, `root.programId`, `root.lessonId`, `root.scenarioId`;
   - `externalReferences[].id`, `externalReferences[].fromId`;
   - `meta.languagePairId`, `criteria.courseId`, `criteria.programId`, `criteria.lessonId`, `criteria.scenarioId`, `criteria.languagePairId`.
     Явный список дублируется в JSON Schema/Zod для читаемых сообщений об ошибке (путь до поля).
3. **Иерархия — только вложенность.** `course.programs[].lessons[].scenarios[].cards[]`. Обёрток `{ program, order, lessons }`, `{ lesson, order, scenarios }`, `{ scenario, order, cards }`, `{ card, order, meta }` из v2/v3 больше нет.
4. **Порядок — позиция в массиве.** `order` разрешён как информационное поле, но импортёр обязан использовать индекс массива. Если `order !== index`, валидатор выдаёт предупреждение `V4_ORDER_IGNORED`; при `strictOrder: true` — ошибку.
5. **`ref` уникален в пределах файла.** Если `ref` не задан, он вычисляется из позиции ([3.3](#33-схема-ref)). Дубликат — `V4_DUPLICATE_REF`.
6. **Все связи резолвятся внутри файла.** `prerequisiteRefs[]` обязан указывать на существующий `ref`; иначе — `V4_DANGLING_REF`, кроме случая, когда связь вынесена в `externalReferences`.
7. **`fixed`/`snapshot` не содержат списка карточек.** Источник истины — вложенный `cards[]`. `cardIds`/`cardRefs` запрещены.
8. **`criteria` не переносим без состояния БД.** В v4 обязателен `resolvable: false` (см. [3.4](#34-cardsource-в-v4)).
9. **Внешние справочники — кодами.** `languagePair: { known, learning }` (`ContentLanguage`), `sourceAuthor: { login }`. Числовых FK нет.
10. **`scope`/`root` присутствуют всегда.** Для course-root это `{ kind: 'course', ref: 'c0', ... }`, `ancestors: []`. Единая форма упрощает парсер.
11. **`updatedAt`/`createdAt` — информационные.** Импорт по умолчанию ставит `NOW()`; `preserveTimestamps: true` — только для round-trip тестов.
12. **Пара курса обязательна и без дефолта.** `course.languagePair` берётся из `GET /courses/{id}/bundle` → `courses[].languagePair` (бэкенд разрешает `language_pair_id` через `language_pairs`). Если пара не задана, неполная или `known === learning`, экспорт завершается ошибкой (`V4_LANGUAGE_PAIR_REQUIRED` / `V4_LANGUAGE_PAIR_INVALID`), подстановка `ru/en` запрещена. Предупреждение бэкенда `COURSE_LANGUAGE_PAIR_MISSING` доходит до UI.

### 3.2 TypeScript-типы

Типы опираются на существующие доменные модели: [`Course`](../../src/app/entities/course/model/course.types.ts:17), [`Program`](../../src/app/entities/program/model/program.types.ts:18), [`Lesson`](../../src/app/entities/course/model/lesson.types.ts:8), [`Scenario`](../../src/app/entities/scenario/model/scenario.types.ts:10), [`CardBase`](../../src/app/entities/card/model/card.types.ts:61), [`CardIndexMetaOverride`](../../src/app/entities/card/model/card-index.types.ts:108), [`ScenarioCardSource`](../../src/app/entities/scenario/model/scenario-card-source.types.ts:17), [`LanguagePair`](../../src/app/entities/language-pair/model/language-pair.types.ts:9).

```ts
// Иллюстративные импорты из доменных моделей (точные пути — по месту реализации).
import type {
  CardAppearance,
  CardDifficulty,
  CardKind,
  CardPaymentTier,
  ContentLanguage,
  CourseAuthoring,
  CoursePracticeSettings,
  ProgramRequiredTier,
  ScenarioCardSort,
  ToneMark,
} from '../../entities';

/** Kind сущности в node-scoped CourseBundle (переиспользуется из v3). */
export type CourseBundleEntityKind = 'course' | 'program' | 'lesson' | 'scenario' | 'card';

/** Автор экспорта: логин, а не DB ID. */
export type SourceAuthorV4 = {
  /** Opaque login: `sourceAuthorId` из localStorage либо `course.authorId`. */
  login: string;
};

/** Языковая пара кодами ContentLanguage. */
export type LanguagePairV4 = {
  known: ContentLanguage;
  learning: ContentLanguage;
};

/** Метаданные карточки без ID-полей. */
export type CardIndexMetaV4 = {
  knownLanguage?: ContentLanguage;
  learningLanguage?: ContentLanguage;
  difficulty?: CardDifficulty;
  tags?: readonly string[];
  published?: boolean;
  requiredTier?: CardPaymentTier;
  /** ISO 8601; информационное. */
  updatedAt?: string;
  /** Для zh обязателен ключ; значение может быть `null`. */
  pinyin?: string | null;
  /** Для zh обязателен ключ; значение может быть `null`. */
  tones?: readonly ToneMark[] | null;
};

/** Санитизированный дескриптор критериев: без структурных ID-фильтров. */
export type CardCriteriaV4 = {
  query?: string;
  knownLanguage?: ContentLanguage;
  learningLanguage?: ContentLanguage;
  difficulty?: CardDifficulty;
  kinds?: readonly CardKind[];
  tags?: readonly string[];
  published?: boolean;
};

/** Источник карточек: список выводится из вложенного `cards[]`. */
export type ScenarioCardSourceV4 =
  | { mode: 'fixed' }
  | {
      mode: 'snapshot';
      /** Момент заморозки; обязателен для snapshot. */
      frozenAt: string;
      /** Провенанс: по каким критериям был собран snapshot. */
      criteria?: CardCriteriaV4;
      limit?: number;
    }
  | {
      mode: 'criteria';
      criteria: CardCriteriaV4;
      limit?: number;
      sort?: ScenarioCardSort;
      seed?: string;
      /** В v4 всегда `false`: результат зависит от состояния целевой БД. */
      resolvable: false;
    };

export type CardNodeV4 = {
  /** Явный file-local ref; если нет — вычисляется из пути. */
  ref?: string;
  /** Natural key для идемпотентного импорта. */
  slug?: string;
  /** Альтернатива slug для сущностей без slug в доменной модели. */
  naturalKey?: string;
  kind: CardKind;
  title: string;
  appearance: CardAppearance;
  /** Канонический источник каталоговых метаданных (card.meta + wrapper meta). */
  meta?: CardIndexMetaV4;
  requiredTier?: CardPaymentTier;
  published?: boolean;
  difficulty?: CardDifficulty;
  tags?: readonly string[];
  createdAt?: string;
  updatedAt?: string;
  /** Авторская идея карточки (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  /** Информационный; импорт использует позицию в `cards[]`. */
  order?: number;
  /** Заглушка внешней карточки (политика `placeholder`). */
  placeholder?: true;
  /** Kind-specific поля карточки: promptKnown, optionsLearning, correctIndex и т.п. */
  [kindField: string]: unknown;
};

export type ScenarioNodeV4 = {
  ref?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published: boolean;
  requiredTier?: ProgramRequiredTier;
  cardSource: ScenarioCardSourceV4;
  updatedAt?: string;
  /** Авторская идея сценария (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  order?: number;
  cards: CardNodeV4[];
};

export type LessonNodeV4 = {
  ref?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published?: boolean;
  requiredTier?: ProgramRequiredTier;
  /** Ссылки на уроки-пререквизиты внутри файла. */
  prerequisiteRefs?: string[];
  updatedAt?: string;
  /** Авторская идея урока (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  order?: number;
  /** Заглушка внешнего урока (политика `placeholder`). */
  placeholder?: true;
  scenarios: ScenarioNodeV4[];
};

export type ProgramNodeV4 = {
  ref?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published?: boolean;
  requiredTier?: ProgramRequiredTier;
  /** Ссылки на программы-пререквизиты внутри файла. */
  prerequisiteRefs?: string[];
  authoringIdea?: string;
  ideaUpdatedAt?: string;
  updatedAt?: string;
  order?: number;
  /** Заглушка внешней программы (политика `placeholder`). */
  placeholder?: true;
  lessons: LessonNodeV4[];
};

export type CourseNodeV4 = {
  ref?: string;
  slug?: string;
  naturalKey?: string;
  title: string;
  description: string;
  languagePair: LanguagePairV4;
  published: boolean;
  /** Позиция курса в корневом каталоге; информационная. */
  order?: number;
  updatedAt?: string;
  authoring?: CourseAuthoring;
  practiceSettings?: CoursePracticeSettings;
  programs: ProgramNodeV4[];
};

export type CourseBundleScopePathEntryV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
};

export type CourseBundleScopeV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
  /** course → ... → root (включительно). */
  path: CourseBundleScopePathEntryV4[];
  /** course → ... → parent (без root). */
  ancestors: CourseBundleScopePathEntryV4[];
  /** Только для card-root. */
  cardAttachment?: 'cardSource' | 'detached';
};

export type CourseBundleRootV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
  /** true, если card-root экспортирован отдельно от criteria-сценария. */
  detached?: boolean;
};

export type ExternalReferenceV4 = {
  kind: 'program' | 'lesson' | 'card';
  /** Natural key внешней сущности, если известен. */
  slug?: string;
  /** Человекочитаемое название для диагностики и placeholder. */
  title: string;
  relation: 'prerequisiteProgram' | 'prerequisiteLesson' | 'cardUsedByScenario';
  /** ref сущности из файла, которая ссылается на внешнюю. */
  fromRef: string;
};

export type CourseBundleStatsV4 = {
  programs: number;
  lessons: number;
  scenarios: number;
  /** Вложенные карточки, включая `detachedCards[]`. */
  cards: number;
};

export type CourseBundleV4 = {
  formatVersion: 4;
  exportedAt: string;
  sourceAuthor?: SourceAuthorV4;
  scope: CourseBundleScopeV4;
  root: CourseBundleRootV4;
  course: CourseNodeV4;
  /** Связи за пределы файла; пустой массив опускается. */
  externalReferences?: ExternalReferenceV4[];
  /** Только для card-root под criteria-сценарием. */
  detachedCards?: CardNodeV4[];
  stats?: CourseBundleStatsV4;
};
```

`CourseBundleTyped` расширяется:

```ts
export type CourseBundleTyped = CourseBundleV1 | CourseBundle | CourseBundleV3 | CourseBundleV4;
```

> Примечание: существующий [`CourseBundle`](../../src/app/entities/course/utils/course-bundle.types.ts:72) — это v2. Переименование в `CourseBundleV2` — отдельный рефакторинг; на первом этапе достаточно добавить алиас `export type CourseBundleV2 = CourseBundle`.

### 3.3 Схема `ref`

**Вычисляемые ref (по умолчанию):**

| Узел          | Формула                                            | Пример        |
| ------------- | -------------------------------------------------- | ------------- |
| course        | `course.ref ?? 'c0'`                               | `c0`          |
| program       | `program.ref ?? 'p' + programIndex`                | `p0`, `p1`    |
| lesson        | `lesson.ref ?? programRef + '/l' + lessonIndex`    | `p0/l2`       |
| scenario      | `scenario.ref ?? lessonRef + '/s' + scenarioIndex` | `p0/l2/s1`    |
| card          | `card.ref ?? scenarioRef + '/c' + cardIndex`       | `p0/l2/s1/c0` |
| detached card | `card.ref ?? scenarioRef + '/d' + detachedIndex`   | `p0/l2/s1/d0` |

**Правила:**

1. Явный `ref` на узле имеет приоритет. Дети вычисляются от **фактического** ref родителя: если у программы `ref: "perl-basics"`, её уроки — `perl-basics/l0`, `perl-basics/l1`.
2. Ref — file-local. В node-scoped файле позиции отражают **усечённое** дерево: урок, который в полном курсе был `p0/l7`, в файле с root=lesson станет `p0/l0`. Это ожидаемо и не является ошибкой, потому что `ref` не сравнивается между файлами.
3. Грамматика: `^[A-Za-z0-9][A-Za-z0-9._~-]*(/[A-Za-z0-9][A-Za-z0-9._~-]*)*$`, максимум 256 символов, без ведущего/завершающего `/`.
4. `ref` обязан быть уникален в файле. Проверяются и вычисленные, и явные ref.
5. `ref` не пишется в `id`. Импортёр строит `Map<ref, dbId>` и после импорта карта отбрасывается.
6. `ref` не используется как ключ для diff между экспортами. Для diff — `slug`/`naturalKey`.

### 3.4 `cardSource` в v4

| Режим      | Что в файле                                                                           | Откуда берётся список карточек | Переносимость                 |
| ---------- | ------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------- |
| `fixed`    | `{ "mode": "fixed" }`                                                                 | Вложенный `scenario.cards[]`   | Полная                        |
| `snapshot` | `{ "mode": "snapshot", "frozenAt", "criteria?", "limit?" }`                           | Вложенный `scenario.cards[]`   | Полная: список материализован |
| `criteria` | `{ "mode": "criteria", "criteria", "limit?", "sort?", "seed?", "resolvable": false }` | Нет карточек (`cards: []`)     | Частичная: только определение |

**Почему `cardIds`/`cardRefs` удалены.** В v2/v3 `cardSource.cardIds` дублировал вложенный `cards[]` и мог рассинхронизироваться (например, [`coursebundle-v3.ts`](../../src/app/shared/export/formats/json/coursebundle-v3.ts:296) пересобирает `cardIds` из `cards[]`). В v4 один источник истины — массив.

**Санитизация `criteria`.** Доменный `CardSearchCriteria` содержит структурные ID-фильтры (`courseId`, `programId`, `lessonId`, `scenarioId`, `languagePairId`) и `scope` (`mine`/`all`/`published`). В v4 они запрещены. При экспорте:

- `courseId`/`programId`/`lessonId`/`scenarioId` **удаляются**: позиция сценария уже задана вложенностью;
- `languagePairId` **удаляется**: языковая пара берётся из `course.languagePair`;
- `scope` **удаляется**: это authoring-скоуп пользователя, а не свойство контента;
- `page` **удаляется** (в `ScenarioCardSource` его и так нет);
- сохраняются только переносимые фильтры: `query`, `knownLanguage`, `learningLanguage`, `difficulty`, `kinds`, `tags`, `published`.

**Политика `resolvable`.** В v4 `criteria` всегда `resolvable: false`, потому что результат запроса зависит от содержимого целевой БД. Два допустимых поведения:

1. **По умолчанию (рекомендуется):** экспортировать `criteria` как есть, с `resolvable: false`; импорт восстанавливает определение с контекстными ID, но не гарантирует тот же набор карточек.
2. **Материализация (future option `materializeCriteria`):** если пайплайн уже загрузил карточки по критериям, экспортировать `snapshot` с `frozenAt` и вложенными `cards[]`. Тогда файл переносим, но перестаёт быть «живым» критерием.

В v4 запрещено `resolvable: true` (валидатор: `V4_INVALID_CRITERIA`). Это защищает от ложного обещания переносимости.

### 3.5 Внешние ссылки и политика `externalReferences`

Форма записи — ровно `{ kind, slug?, title, relation, fromRef }`, без `id`/`fromId`.

```ts
export type ExternalReferenceV4 = {
  kind: 'program' | 'lesson' | 'card';
  slug?: string;
  title: string;
  relation: 'prerequisiteProgram' | 'prerequisiteLesson' | 'cardUsedByScenario';
  fromRef: string;
};
```

Политика задаётся опцией экспорта `externalReferencePolicy`:

| Политика              | Поведение экспорта                                                                                                                   | Поведение импорта                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `skip` (по умолчанию) | Связь не попадает в `prerequisiteRefs`, но фиксируется в `externalReferences`                                                        | Связь пропускается с предупреждением; строка-источник создаётся          |
| `fail`                | Экспорт падает с ошибкой, перечисляющей все внешние ссылки                                                                           | —                                                                        |
| `placeholder`         | В родительский массив добавляется узел-заглушка (`placeholder: true`, `ref`, `title`, без детей) **и** запись в `externalReferences` | Создаётся черновая строка (`published: false`), связь резолвится в её ID |

Ограничение `placeholder` для карточек: если `kind` внешней карточки неизвестен, экспорт откатывается к `skip` и пишет предупреждение `V4_PLACEHOLDER_KIND_UNKNOWN` — иначе невозможно создать валидную `CardNodeV4` (поле `kind` обязательно). Узлы-placeholder учитываются в `stats` и в подсчёте вложенных карточек.

`externalReferences[].slug` заполняется, только если natural key известен из загруженного каталога. Это **не** DB ID, а тот же `slug`, что и у сущности в её собственном файле.

### 3.6 Node-scoped экспорт

Node-scoped экспорт (Content Explorer) сохраняет форму v3, но без ID:

- `scope.kind` — kind корня, `scope.ref` — ref корня, `scope.title` — заголовок;
- `scope.path` — `course → ... → root`, каждый элемент `{ kind, ref, title }`;
- `scope.ancestors` — `path` без последнего элемента;
- `root` — `{ kind, ref, title, detached? }`;
- `course.programs[]` содержит только путь к корню и поддерево корня; узлы-предки усечены до одного ребёнка на каждом уровне;
- `externalReferences[]` — всё, что за пределами поддерева;
- для card-root под `criteria`-сценарием карточка лежит в `detachedCards[]`, `root.detached = true`, `scope.cardAttachment = 'detached'`, а `scenario.cardSource` остаётся `criteria`.

Для course-root: `scope.path = [{ kind: 'course', ref: 'c0', title }]`, `scope.ancestors = []`.

### 3.7 Валидация контракта

Валидатор (Zod/JSON Schema + рекурсивный обход) обязан проверить:

| Код                           | Условие                                                                                             | Сообщение                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `V4_UNSUPPORTED_VERSION`      | `formatVersion !== 4`                                                                               | Ожидается 4                           |
| `V4_ID_FIELD`                 | ключ матчит `^id$\|Id$`                                                                             | Путь до поля: `course.programs[0].id` |
| `V4_DUPLICATE_REF`            | два узла с одинаковым `ref`                                                                         | Оба пути                              |
| `V4_INVALID_REF`              | ref не соответствует грамматике                                                                     | Путь и значение                       |
| `V4_DANGLING_REF`             | `prerequisiteRefs[]` не резолвится                                                                  | ref и путь источника                  |
| `V4_INVALID_CRITERIA`         | `criteria.resolvable !== false`                                                                     | Путь сценария                         |
| `V4_INVALID_SNAPSHOT`         | `snapshot` без `frozenAt`                                                                           | Путь сценария                         |
| `V4_ORDER_IGNORED`            | `order !== index` (warning)                                                                         | Путь узла                             |
| `V4_SCOPE_MISMATCH`           | `scope.kind/ref !== root.kind/ref`, `path` не заканчивается root, `ancestors !== path.slice(0, -1)` | Путь                                  |
| `V4_META_REQUIRED`            | не-placeholder карточка без `meta` или без ключей `pinyin`/`tones`                                  | Путь карточки                         |
| `V4_PLACEHOLDER_KIND_UNKNOWN` | placeholder-карточка без `kind`                                                                     | Путь                                  |

Дополнительно: `stats`, если присутствует, обязан совпадать с фактическим количеством узлов (иначе warning `V4_STATS_MISMATCH`).

---

### 3.8 Пример: course-root

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "sourceAuthor": { "login": "user-123" },
  "scope": {
    "kind": "course",
    "ref": "c0",
    "title": "Собеседование на языке Perl",
    "path": [{ "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" }],
    "ancestors": []
  },
  "root": { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Собеседование на языке Perl",
    "description": "Подготовка к техническому собеседованию по Perl.",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "order": 0,
    "practiceSettings": {
      "mode": "open",
      "requireLessonForScenarios": false,
      "enforceLessonPrerequisites": false,
      "allowDifficultyFilter": true
    },
    "authoring": {
      "idea": "# Идея программы: Собеседование на языке Perl",
      "status": "planned",
      "ideaUpdatedAt": "2026-06-14T18:00:00.000Z",
      "lastError": null
    },
    "programs": [
      {
        "ref": "p0",
        "naturalKey": "perl-interview",
        "title": "Собеседование на языке Perl",
        "description": "Программа собеседования.",
        "published": true,
        "lessons": [
          {
            "ref": "p0/l0",
            "naturalKey": "contexts-and-sigils",
            "title": "Контексты и sigils",
            "description": "Темы этапа «Контексты и sigils».",
            "published": true,
            "prerequisiteRefs": [],
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "naturalKey": "scalar-vs-list-context",
                "title": "Что такое scalar context и list context?",
                "description": "Тема собеседования Perl.",
                "published": true,
                "cardSource": { "mode": "fixed" },
                "cards": [
                  {
                    "ref": "p0/l0/s0/c0",
                    "slug": "scalar-context-definition",
                    "kind": "select",
                    "title": "Что такое scalar context и list context? (1/2)",
                    "appearance": { "theme": "azure-blue", "fontSize": "md" },
                    "meta": {
                      "knownLanguage": "ru",
                      "learningLanguage": "perl",
                      "difficulty": "beginner",
                      "tags": ["beginner", "basics", "scalar-context"],
                      "pinyin": null,
                      "tones": null
                    },
                    "direction": "known-to-learning",
                    "promptKnown": "Что такое scalar context и list context?",
                    "optionsLearning": [
                      "Контекст определяет, сколько значений ожидает оператор: одно или список",
                      "Это два разных типа переменных в Perl",
                      "Scalar context всегда означает число, list — строку",
                      "Контекст задаётся только директивой use strict"
                    ],
                    "optionsKnown": [
                      "Ожидание одного значения vs списка значений",
                      "Два типа переменных",
                      "Число vs строка",
                      "Только через strict"
                    ],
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

### 3.9 Пример: program-root

`scope.path` — `course → program`; `course.programs[]` содержит только выбранную программу, её уроки — полностью.

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "sourceAuthor": { "login": "user-123" },
  "scope": {
    "kind": "program",
    "ref": "p0",
    "title": "Собеседование на языке Perl",
    "path": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" }
    ],
    "ancestors": [{ "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" }]
  },
  "root": { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Собеседование на языке Perl",
    "description": "Подготовка к техническому собеседованию по Perl.",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "naturalKey": "perl-interview",
        "title": "Собеседование на языке Perl",
        "description": "Программа собеседования.",
        "prerequisiteRefs": [],
        "lessons": [
          {
            "ref": "p0/l0",
            "naturalKey": "contexts-and-sigils",
            "title": "Контексты и sigils",
            "description": "Темы этапа «Контексты и sigils».",
            "scenarios": []
          }
        ]
      }
    ]
  },
  "externalReferences": [],
  "stats": { "programs": 1, "lessons": 1, "scenarios": 0, "cards": 0 }
}
```

### 3.10 Пример: lesson-root

Урок — root; программа-предок усечена до одного урока. Пререквизит урока находится вне файла — он вынесен в `externalReferences`.

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "sourceAuthor": { "login": "user-123" },
  "scope": {
    "kind": "lesson",
    "ref": "p0/l0",
    "title": "Контексты и sigils",
    "path": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" }
    ],
    "ancestors": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" }
    ]
  },
  "root": { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Собеседование на языке Perl",
    "description": "Подготовка к техническому собеседованию по Perl.",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "naturalKey": "perl-interview",
        "title": "Собеседование на языке Perl",
        "description": "Программа собеседования.",
        "prerequisiteRefs": [],
        "lessons": [
          {
            "ref": "p0/l0",
            "naturalKey": "contexts-and-sigils",
            "title": "Контексты и sigils",
            "description": "Темы этапа «Контексты и sigils».",
            "prerequisiteRefs": [],
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "naturalKey": "scalar-vs-list-context",
                "title": "Что такое scalar context и list context?",
                "description": "Тема собеседования Perl.",
                "published": true,
                "cardSource": { "mode": "fixed" },
                "cards": []
              }
            ]
          }
        ]
      }
    ]
  },
  "externalReferences": [
    {
      "kind": "lesson",
      "slug": "strict-and-warnings",
      "title": "Строгость и объявления",
      "relation": "prerequisiteLesson",
      "fromRef": "p0/l0"
    }
  ],
  "stats": { "programs": 1, "lessons": 1, "scenarios": 1, "cards": 0 }
}
```

### 3.11 Пример: scenario-root

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "scope": {
    "kind": "scenario",
    "ref": "p0/l0/s0",
    "title": "Что такое scalar context и list context?",
    "path": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" },
      { "kind": "scenario", "ref": "p0/l0/s0", "title": "Что такое scalar context и list context?" }
    ],
    "ancestors": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" }
    ]
  },
  "root": {
    "kind": "scenario",
    "ref": "p0/l0/s0",
    "title": "Что такое scalar context и list context?"
  },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Собеседование на языке Perl",
    "description": "Подготовка к техническому собеседованию по Perl.",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "title": "Собеседование на языке Perl",
        "description": "Программа собеседования.",
        "lessons": [
          {
            "ref": "p0/l0",
            "title": "Контексты и sigils",
            "description": "Темы этапа «Контексты и sigils».",
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "naturalKey": "scalar-vs-list-context",
                "title": "Что такое scalar context и list context?",
                "description": "Тема собеседования Perl.",
                "published": true,
                "cardSource": { "mode": "fixed" },
                "cards": [
                  {
                    "ref": "p0/l0/s0/c0",
                    "slug": "scalar-context-definition",
                    "kind": "select",
                    "title": "Что такое scalar context и list context? (1/2)",
                    "appearance": { "theme": "azure-blue", "fontSize": "md" },
                    "meta": {
                      "knownLanguage": "ru",
                      "learningLanguage": "perl",
                      "difficulty": "beginner",
                      "tags": ["basics"],
                      "pinyin": null,
                      "tones": null
                    },
                    "promptKnown": "Что такое scalar context и list context?",
                    "optionsLearning": ["Одно значение или список", "Два типа переменных"],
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

### 3.12 Пример: card-root под `criteria`-сценарием

`cards[]` пуст (criteria), карточка лежит в `detachedCards[]`, `root.detached = true`.

```json
{
  "formatVersion": 4,
  "exportedAt": "2026-11-21T00:00:00.000Z",
  "scope": {
    "kind": "card",
    "ref": "p0/l0/s0/d0",
    "title": "Что такое scalar context? (1/2)",
    "path": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" },
      { "kind": "scenario", "ref": "p0/l0/s0", "title": "Динамическая подборка" },
      { "kind": "card", "ref": "p0/l0/s0/d0", "title": "Что такое scalar context? (1/2)" }
    ],
    "ancestors": [
      { "kind": "course", "ref": "c0", "title": "Собеседование на языке Perl" },
      { "kind": "program", "ref": "p0", "title": "Собеседование на языке Perl" },
      { "kind": "lesson", "ref": "p0/l0", "title": "Контексты и sigils" },
      { "kind": "scenario", "ref": "p0/l0/s0", "title": "Динамическая подборка" }
    ],
    "cardAttachment": "detached"
  },
  "root": {
    "kind": "card",
    "ref": "p0/l0/s0/d0",
    "title": "Что такое scalar context? (1/2)",
    "detached": true
  },
  "course": {
    "ref": "c0",
    "slug": "course-ru-perl-interview",
    "title": "Собеседование на языке Perl",
    "description": "Подготовка к техническому собеседованию по Perl.",
    "languagePair": { "known": "ru", "learning": "perl" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "title": "Собеседование на языке Perl",
        "description": "Программа собеседования.",
        "lessons": [
          {
            "ref": "p0/l0",
            "title": "Контексты и sigils",
            "description": "Темы этапа «Контексты и sigils».",
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "title": "Динамическая подборка",
                "description": "Сценарий по критериям.",
                "published": true,
                "cardSource": {
                  "mode": "criteria",
                  "criteria": {
                    "knownLanguage": "ru",
                    "learningLanguage": "perl",
                    "difficulty": "beginner",
                    "kinds": ["select"],
                    "tags": ["basics"]
                  },
                  "limit": 20,
                  "sort": "updatedAt",
                  "resolvable": false
                },
                "cards": []
              }
            ]
          }
        ]
      }
    ]
  },
  "detachedCards": [
    {
      "ref": "p0/l0/s0/d0",
      "slug": "scalar-context-definition",
      "kind": "select",
      "title": "Что такое scalar context? (1/2)",
      "appearance": { "theme": "azure-blue", "fontSize": "md" },
      "meta": {
        "knownLanguage": "ru",
        "learningLanguage": "perl",
        "difficulty": "beginner",
        "tags": ["basics"],
        "pinyin": null,
        "tones": null
      },
      "promptKnown": "Что такое scalar context?",
      "optionsLearning": ["Одно значение", "Список значений"],
      "correctIndex": 0
    }
  ],
  "externalReferences": [],
  "stats": { "programs": 1, "lessons": 1, "scenarios": 1, "cards": 1 }
}
```

---

## 4. Маппинг v2/v3 → v4

### 4.1 Bundle-level

| v1/v2/v3                      | v4                             | Правило и причина                                                                                                                                              |
| ----------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatVersion: 1\|2\|3`      | `formatVersion: 4`             | Новая ветка парсера; старые версии читаются как раньше                                                                                                         |
| `exportedAt`                  | `exportedAt`                   | Без изменений; игнорируется в round-trip                                                                                                                       |
| `sourceAuthorId`              | `sourceAuthor.login`           | Логин вместо DB ID ([`coursebundle-v3.ts`](../../src/app/shared/export/formats/json/coursebundle-v3.ts:473) берёт `options.sourceAuthorId ?? course.authorId`) |
| `scope` (v3)                  | `scope`                        | `id` → `ref`, `path[].id` → `path[].ref`, `ancestors` пересобирается из `path`                                                                                 |
| `root` (v3)                   | `root`                         | `id` → `ref`; `courseId`/`programId`/`lessonId`/`scenarioId` удаляются; `detached` сохраняется                                                                 |
| `cardIndexMeta` (v3)          | —                              | Удаляется: это `Record<dbId, meta>`; метаданные переезжают в `card.meta`                                                                                       |
| `externalReferences[].id`     | —                              | Удаляется; остаются `slug?` и `title`                                                                                                                          |
| `externalReferences[].fromId` | `externalReferences[].fromRef` | Ссылка на узел файла, а не на DB ID                                                                                                                            |
| `stats`                       | `stats`                        | Без изменений (количество узлов)                                                                                                                               |
| `detachedCards` (v3)          | `detachedCards`                | Карточки получают ref `.../d{i}`                                                                                                                               |
| `course` (v3)                 | `course`                       | `id`/`programIds`/`authorId`/`languagePairId` удаляются                                                                                                        |

### 4.2 Course

| v2/v3                          | v4                                 | Правило и причина                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `course.id`                    | `course.ref` (`c0`)                | ID базы запрещён; ref вычисляется                                                                                                                                                                                                                                                                                                                                        |
| `course.slug?`                 | `course.slug?`                     | Natural key сохраняется                                                                                                                                                                                                                                                                                                                                                  |
| `course.title` / `description` | без изменений                      | —                                                                                                                                                                                                                                                                                                                                                                        |
| `course.authorId`              | —                                  | Удаляется; автор — на уровне bundle (`sourceAuthor.login`)                                                                                                                                                                                                                                                                                                               |
| `course.languagePairId?`       | —                                  | Удаляется; числовой FK не переносим                                                                                                                                                                                                                                                                                                                                      |
| `course.languagePair`          | `languagePair { known, learning }` | В v2-файлах встречается legacy-форма `{ source, target }` (см. [`course-ru-perl-interview...json`](../../export/course-ru-perl-interview.linguacode-course.json:9)); v4 всегда пишет `known`/`learning`, а импорт v2 продолжает маппить `source→known`, `target→learning` ([`course-catalog-state.ts`](../../src/app/entities/course/utils/course-catalog-state.ts:479)) |
| `course.programIds[]`          | —                                  | Удаляется; порядок задаёт `course.programs[]`                                                                                                                                                                                                                                                                                                                            |
| `course.order?`                | `course.order?`                    | Информационный порядок в каталоге                                                                                                                                                                                                                                                                                                                                        |
| `course.published`             | `course.published`                 | —                                                                                                                                                                                                                                                                                                                                                                        |
| `course.updatedAt`             | `course.updatedAt?`                | Информационный; импорт ставит `NOW()`                                                                                                                                                                                                                                                                                                                                    |
| `course.authoring?`            | `course.authoring?`                | Без изменений                                                                                                                                                                                                                                                                                                                                                            |
| `course.practiceSettings?`     | `course.practiceSettings?`         | Без изменений                                                                                                                                                                                                                                                                                                                                                            |

### 4.3 Program

| v2/v3                                                          | v4                           | Правило и причина                                |
| -------------------------------------------------------------- | ---------------------------- | ------------------------------------------------ |
| `programs[].program` (обёртка)                                 | `course.programs[]`          | Обёртка удалена                                  |
| `program.id`                                                   | `program.ref` (`p{i}`)       | ID базы запрещён                                 |
| `program.courseId`                                             | —                            | Выводится из вложенности                         |
| `program.lessonIds?`                                           | —                            | Выводится из `program.lessons[]`                 |
| `program.prerequisiteProgramIds?`                              | `prerequisiteRefs[]`         | Файловые ref вместо DB ID                        |
| `program.authorId?`                                            | —                            | Автор только на bundle-level                     |
| `program.languagePairId?`                                      | —                            | Наследуется из курса                             |
| `program.title` / `description` / `published` / `requiredTier` | без изменений                | —                                                |
| `program.authoringIdea?` / `ideaUpdatedAt?`                    | без изменений                | —                                                |
| `program.updatedAt`                                            | `program.updatedAt?`         | Информационный                                   |
| `programs[].order`                                             | `program.order?` или позиция | Импорт доверяет массиву                          |
| `programs[].sourceOrder?`                                      | —                            | Больше не нужен: позиция и ref — источник истины |

### 4.4 Lesson

| v2/v3                                                         | v4                         | Правило и причина                   |
| ------------------------------------------------------------- | -------------------------- | ----------------------------------- |
| `lessons[].lesson` (обёртка)                                  | `program.lessons[]`        | Обёртка удалена                     |
| `lesson.id`                                                   | `lesson.ref` (`p{i}/l{j}`) | ID базы запрещён                    |
| `lesson.programId` / `courseId?`                              | —                          | Выводится из вложенности            |
| `lesson.scenarioIds[]`                                        | —                          | Выводится из `lesson.scenarios[]`   |
| `lesson.prerequisiteLessonIds[]`                              | `prerequisiteRefs[]`       | Файловые ref вместо DB ID           |
| `lesson.languagePairId?` / `authorId?`                        | —                          | Наследуется / автор на bundle-level |
| `lesson.title` / `description` / `published` / `requiredTier` | без изменений              | —                                   |
| `lesson.authoringIdea?` / `ideaUpdatedAt?`                    | без изменений              | `ideaUpdatedAt` — серверное время   |
| `lesson.updatedAt`                                            | `lesson.updatedAt?`        | Информационный                      |
| `lessons[].order` / `sourceOrder?`                            | `lesson.order?` / позиция  | Импорт доверяет массиву             |

### 4.5 Scenario

| v2/v3                                                           | v4                                | Правило и причина                                                                                     |
| --------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `scenarios[].scenario` (обёртка)                                | `lesson.scenarios[]`              | Обёртка удалена                                                                                       |
| `scenario.id`                                                   | `scenario.ref` (`p{i}/l{j}/s{k}`) | ID базы запрещён                                                                                      |
| `scenario.lessonId` / `courseId?` / `programId?`                | —                                 | Выводится из вложенности                                                                              |
| `scenario.cardSource.cardIds[]`                                 | —                                 | Источник истины — `scenario.cards[]`                                                                  |
| `scenario.cardSource.criteria`                                  | `cardSource.criteria`             | Санитизация: удаляются `courseId`/`programId`/`lessonId`/`scenarioId`/`languagePairId`/`scope`/`page` |
| `scenario.cardSource.limit` / `sort` / `seed`                   | без изменений                     | —                                                                                                     |
| `scenario.cardSource.frozenAt`                                  | `cardSource.frozenAt`             | Обязателен для `snapshot`                                                                             |
| `scenario.cardSource.mode`                                      | без изменений                     | `fixed`/`snapshot`/`criteria`                                                                         |
| `scenario.cardCount?`                                           | —                                 | Производное от `cards.length`                                                                         |
| `scenario.languagePairId?` / `authorId`                         | —                                 | Наследуется / автор на bundle-level                                                                   |
| `scenario.title` / `description` / `published` / `requiredTier` | без изменений                     | —                                                                                                     |
| `scenario.authoringIdea?` / `ideaUpdatedAt?`                    | без изменений                     | `ideaUpdatedAt` — серверное время                                                                     |
| `scenario.updatedAt`                                            | `scenario.updatedAt?`             | Информационный                                                                                        |
| `scenarios[].order` / `sourceOrder?`                            | `scenario.order?` / позиция       | Импорт доверяет массиву                                                                               |

### 4.6 Card

| v2/v3                                                                                                               | v4                           | Правило и причина                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `cards[].card` (обёртка)                                                                                            | `scenario.cards[]`           | Обёртка удалена                                                                                                                         |
| `card.id`                                                                                                           | `card.ref` (`.../c{m}`)      | ID базы запрещён                                                                                                                        |
| `card.courseId?` / `programId?` / `lessonId?` / `scenarioId?`                                                       | —                            | Выводится из вложенности                                                                                                                |
| `card.meta` + `cards[].meta` (v2-обёртка)                                                                           | `card.meta`                  | Слияние: `cards[].meta` перекрывает `card.meta` (как в [`import-course-bundle.mjs`](../../scripts/import/import-course-bundle.mjs:382)) |
| `card.meta.languagePairId?`                                                                                         | —                            | Числовой FK запрещён                                                                                                                    |
| `card.meta.slug?` / `card.slug?`                                                                                    | `card.slug?`                 | Slug живёт на карточке, не в meta                                                                                                       |
| `card.meta.pinyin` / `tones`                                                                                        | `card.meta.pinyin` / `tones` | Ключи обязательны (значение `null` допустимо)                                                                                           |
| `card.meta.knownLanguage` / `learningLanguage` / `difficulty` / `tags` / `published` / `requiredTier` / `updatedAt` | `card.meta.*`                | Без изменений                                                                                                                           |
| `card.languagePairId?`                                                                                              | —                            | Наследуется из курса                                                                                                                    |
| `card.authorId?`                                                                                                    | —                            | Автор только на bundle-level                                                                                                            |
| `card.kind` / `title` / `appearance` / kind-specific поля                                                           | без изменений                | —                                                                                                                                       |
| `card.authoringIdea?` / `ideaUpdatedAt?`                                                                            | без изменений                | `ideaUpdatedAt` — серверное время                                                                                                       |
| `cards[].order` / `sourceOrder?`                                                                                    | `card.order?` / позиция      | Импорт доверяет массиву                                                                                                                 |

> Если `difficulty`/`tags` присутствуют и на карточке, и в `meta`, каноническим считается `meta` (как в v3); импортёр мержит `meta` поверх card-level значений.

### 4.7 Node-scoped v3

| v3                                                        | v4                             | Правило                               |
| --------------------------------------------------------- | ------------------------------ | ------------------------------------- |
| `scope.id`                                                | `scope.ref`                    | file-local ref                        |
| `scope.path[].id`                                         | `scope.path[].ref`             | file-local ref                        |
| `scope.ancestors[].id`                                    | `scope.ancestors[].ref`        | Пересобирается из `path.slice(0, -1)` |
| `root.id`                                                 | `root.ref`                     | —                                     |
| `root.courseId` / `programId` / `lessonId` / `scenarioId` | —                              | Удаляются                             |
| `root.detached`                                           | `root.detached`                | Сохраняется                           |
| `detachedCards[]`                                         | `detachedCards[]`              | ref `.../d{i}`                        |
| `externalReferences[].id`                                 | —                              | Удаляется                             |
| `externalReferences[].fromId`                             | `externalReferences[].fromRef` | —                                     |
| `cardIndexMeta`                                           | —                              | Удаляется; meta внутри карточек       |

---

## 5. Алгоритм импорта в БД

### 5.1 Предусловия схемы

- `id` во всех таблицах — `GENERATED BY DEFAULT AS IDENTITY` (если сейчас `BIGSERIAL`, поведение при пропуске `id` эквивалентно; переход на `IDENTITY` — отдельная Liquibase-задача).
- Для идемпотентности (опционально):
  - `courses.slug` — уникальный индекс (или `(author_id, slug)`);
  - `programs.natural_key`, `lessons.natural_key`, `scenarios.natural_key` — nullable-колонки + partial unique index `(course_id, natural_key) WHERE natural_key IS NOT NULL`;
  - `cards.slug` — уникальный индекс в рамках курса `(course_id, slug) WHERE slug IS NOT NULL`.
- `language_pairs` резолвится по кодам `(known, learning)`. Хардкод `LANGUAGE_PAIR_IDS` из [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:18) и `LP_IDS` из [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:11) заменяется `SELECT id FROM app_data.language_pairs WHERE ...`.
- Нормализация кодов: `cpp → cplus` (см. `CODE_MAP` в [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:39)). В v4 экспортёр обязан писать канонический код, а импортёр — дополнительно применять `CODE_MAP`.

### 5.2 Два прохода

```ts
type RefToId = Map<string, number>;

async function importCourseBundleV4(bundle: CourseBundleV4, db: Db, options: ImportOptions) {
  // 0. Валидация: ID-поля, дубликаты ref, dangling refs, criteria.resolvable
  validateCourseBundleV4(bundle);

  const refIndex = buildRefIndex(bundle); // Map<ref, node>
  const authorId = await resolveAuthor(db, bundle.sourceAuthor?.login, options);
  const languagePairId = await resolveLanguagePair(db, bundle.course.languagePair);

  const refToId: RefToId = new Map();

  await db.transaction(async (tx) => {
    // ── Проход 1: parent-first insert, ID генерирует БД ──────────────────
    const courseId = await insertCourse(tx, bundle.course, {
      authorId,
      languagePairId,
      preserveTimestamps: options.preserveTimestamps,
    });
    refToId.set(courseRef(bundle.course), courseId);

    for (const [pi, program] of bundle.course.programs.entries()) {
      const programId = await upsertProgram(tx, program, {
        courseId,
        authorId,
        order: pi,
        languagePairId,
        preserveTimestamps: options.preserveTimestamps,
      });
      refToId.set(refOf(program, `p${pi}`), programId);

      for (const [li, lesson] of program.lessons.entries()) {
        const lessonId = await upsertLesson(tx, lesson, {
          programId,
          courseId,
          order: li,
          languagePairId,
          preserveTimestamps: options.preserveTimestamps,
        });
        refToId.set(refOf(lesson, `${refOf(program, `p${pi}`)}/l${li}`), lessonId);

        for (const [si, scenario] of lesson.scenarios.entries()) {
          const scenarioId = await upsertScenario(tx, scenario, {
            lessonId,
            programId,
            courseId,
            order: si,
            authorId,
            languagePairId,
            preserveTimestamps: options.preserveTimestamps,
          });
          const scenarioRef = refOf(
            scenario,
            `${refOf(lesson, `${refOf(program, `p${pi}`)}/l${li}`)}/s${si}`,
          );
          refToId.set(scenarioRef, scenarioId);

          for (const [ci, card] of scenario.cards.entries()) {
            const cardId = await upsertCard(tx, card, {
              scenarioId,
              lessonId,
              programId,
              courseId,
              order: ci,
              languagePairId,
              preserveTimestamps: options.preserveTimestamps,
            });
            refToId.set(refOf(card, `${scenarioRef}/c${ci}`), cardId);
          }

          // cardSource пишется после вложенных карточек: нужны их dbId
          await updateScenarioCardSource(
            tx,
            scenarioId,
            buildCardSourceV4(scenario, refToId, {
              courseId,
              programId,
              lessonId,
              scenarioId,
              languagePairId,
            }),
          );
        }
      }
    }

    // card-root под criteria: предки берутся из scope.path, а не из root.ref
    const [courseEntry, programEntry, lessonEntry, scenarioEntry] = bundle.scope.path;
    const scenarioRef = scenarioEntry.ref;
    for (const [di, card] of (bundle.detachedCards ?? []).entries()) {
      const cardId = await upsertCard(tx, card, {
        scenarioId: refToId.get(scenarioRef)!,
        lessonId: refToId.get(lessonEntry.ref)!,
        programId: refToId.get(programEntry.ref)!,
        courseId: refToId.get(courseEntry.ref)!,
        order: di,
        languagePairId,
        preserveTimestamps: options.preserveTimestamps,
      });
      refToId.set(refOf(card, `${scenarioRef}/d${di}`), cardId);
    }

    // ── Проход 2: некорневые связи ───────────────────────────────────────
    for (const [pi, program] of bundle.course.programs.entries()) {
      const programRef = refOf(program, `p${pi}`);
      const programId = refToId.get(programRef)!;
      await updateProgramPrerequisites(
        tx,
        programId,
        resolveRefs(program.prerequisiteRefs, refToId),
      );

      for (const [li, lesson] of program.lessons.entries()) {
        const lessonRef = refOf(lesson, `${programRef}/l${li}`);
        const lessonId = refToId.get(lessonRef)!;
        await updateLessonPrerequisites(
          tx,
          lessonId,
          resolveRefs(lesson.prerequisiteRefs, refToId),
        );
      }
    }

    await applyExternalReferences(tx, bundle.externalReferences ?? [], refToId, options);
  });
}
```

> Псевдокод намеренно не фиксирует точные имена колонок для `Program.prerequisiteProgramIds`: в текущих SQL-скриптах ([`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:225), [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:167)) программы вставляются без пререквизитов. Перед реализацией нужно сверить схему `app_data.programs` и добавить колонку/связь, если её нет.

### 5.3 SQL-заметки

**ID генерирует БД.** Ни один `INSERT` не передаёт `id`:

```sql
INSERT INTO app_data.courses
  (title, course_description, author_id, language_pair_id, published, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, now(), now())
RETURNING id;
```

**Порядок — из массива, не из `order`:**

```sql
INSERT INTO app_data.lessons
  (program_id, course_id, title, lesson_description, lesson_order, language_pair_id, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, now(), now())
RETURNING id;
```

где `$5 = lessonIndex` (а не `lesson.order`).

**Карточки:** kind-specific поля складываются в существующий `data_json`, каталоговые — в `tags`/`difficulty`, как это уже делает [`transformCard`](../../scripts/import/json-to-sql.mjs:93). ID-поля из `data_json` исключаются.

**Транзакция.** Один `BEGIN … COMMIT` на весь bundle. Ошибка любого шага → `ROLLBACK`; частично импортированный курс не остаётся. Это важно, потому что проход 2 обновляет уже вставленные строки.

**FK.** Parent-first insert удовлетворяет FK на `course_id`/`program_id`/`lesson_id`/`scenario_id`. Пререквизиты в текущей схеме — `jsonb`-массивы (`prerequisite_lesson_ids`), поэтому обновляются на проходе 2 без FK-ограничений. Если для программ появится join-таблица, она заполняется на проходе 2.

**Snapshot-режим.** Без `slug`/`naturalKey` каждый импорт создаёт новые строки. `TRUNCATE ... RESTART IDENTITY CASCADE` из [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:200) и [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:131) для v4 **не используется**: это ломает сценарий «импорт рядом с существующими данными». Замена — явная опция `mode: 'replace'` (удаление по `slug` перед вставкой), не включённая по умолчанию.

### 5.4 Идемпотентность и `ON CONFLICT`

| Сущность | Ключ                             | SQL                                                                                                      |
| -------- | -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Course   | `slug` (или `(author_id, slug)`) | `INSERT ... ON CONFLICT (<unique index columns>) DO UPDATE SET title = EXCLUDED.title, ... RETURNING id` |
| Program  | `(course_id, natural_key)`       | `ON CONFLICT (course_id, natural_key) WHERE natural_key IS NOT NULL DO UPDATE ...`                       |
| Lesson   | `(course_id, natural_key)`       | то же                                                                                                    |
| Scenario | `(course_id, natural_key)`       | то же                                                                                                    |
| Card     | `(course_id, slug)`              | `ON CONFLICT (course_id, slug) WHERE slug IS NOT NULL DO UPDATE ...`                                     |

Правила:

1. Если natural key есть — `upsert`; повторный импорт не создаёт дубликатов и обновляет payload.
2. Если natural key нет — `snapshot`: обычный `INSERT`, всегда новые строки.
3. Смешанный случай (часть узлов с ключами, часть без) допустим: каждая строка обрабатывается по своему правилу. Валидатор пишет warning `V4_PARTIAL_NATURAL_KEYS`.
4. `naturalKey` обязан быть стабильным между экспортами. Если он генерируется случайно, идемпотентность превращается в snapshot — это ответственность экспортёра.
5. Для course и card ключом является `slug`. Если задан только `naturalKey`, импортёр нормализует его в `slug` (при отсутствии `slug`), чтобы не плодить два разных ключа идемпотентности.

### 5.5 Восстановление `cardSource`

| Режим в файле | Что пишется в `card_source`                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fixed`       | `{ "mode": "fixed", "cardIds": [dbId вложенных карточек в порядке массива] }`                                                                                                                    |
| `snapshot`    | `{ "mode": "snapshot", "cardIds": [...], "criteria": {...}, "limit": ..., "frozenAt": ... }`                                                                                                     |
| `criteria`    | `{ "mode": "criteria", "criteria": { ...санитизированные фильтры, courseId, programId, lessonId, scenarioId, languagePairId из вставленных строк... }, "limit": ..., "sort": ..., "seed": ... }` |

Для `criteria` импортёр **восстанавливает** структурные ID-фильтры из контекста вложенности и курса. Это не нарушает ID-less контракт: ID появляются только в БД после вставки. Если `resolvable: false`, сценарий помечается как «определение сохранено, результат не гарантирован» (в лог/warning, без изменения схемы).

### 5.6 In-app импорт (backend)

In-app импорт из Проводника контента пишет в БД через `POST /api/v1/content/import`. Backend выполняет двухпроходную логику в одной транзакции: parent-first создание узлов, карта `key → dbId`, затем восстановление связей и `content_hierarchy`. ID генерирует БД.

**Точные пути (проверено по коду):**

| Что                              | Где                                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `ImportService`                  | [`src/app/shared/export/services/import.service.ts`](../../src/app/shared/export/services/import.service.ts:63)                          |
| `ImportService.preview`          | [`import.service.ts`](../../src/app/shared/export/services/import.service.ts:87)                                                         |
| `ImportService.confirmImport`    | [`import.service.ts`](../../src/app/shared/export/services/import.service.ts:184)                                                        |
| `ImportService.canImport`        | [`import.service.ts`](../../src/app/shared/export/services/import.service.ts:258)                                                        |
| `parseCourseBundleFile`          | [`json-serializers.ts`](../../src/app/shared/export/formats/json/json-serializers.ts:162)                                                |
| `buildContentImportRequest`      | [`content-import-adapter.ts`](../../src/app/shared/export/formats/json/content-import-adapter.ts:103)                                    |
| `ContentImportApiService.import` | [`content-import-api.service.ts`](../../src/app/shared/export/services/content-import-api.service.ts:26)                                 |
| `ContentImportRequest`           | [`contentImportRequest.ts`](../../src/app/shared/api/generated/models/contentImportRequest.ts:20)                                        |
| `ImportPreview` (сервисный тип)  | [`src/app/shared/export/types/import.types.ts`](../../src/app/shared/export/types/import.types.ts:97)                                    |
| `ImportPreview` (UI-диалог)      | [`src/app/shared/export/ui/export-dialog/export-dialog.types.ts`](../../src/app/shared/export/ui/export-dialog/export-dialog.types.ts:6) |

Порядок:

1. [`parseCourseBundleFile`](../../src/app/shared/export/formats/json/json-serializers.ts:162) → `CourseBundleV4`; принимается только `formatVersion === 4`.
2. [`validateCourseBundle`](../../src/app/entities/course/utils/course-bundle.utils.ts:319) — ID-less контракт (`V4_*`).
3. `ImportService.preview(file, target)`:
   - проверяет `root.kind === target.kind` (кроме course-root);
   - разрешает `languagePair {known, learning}` → `languagePairId`;
   - вызывает [`buildContentImportRequest`](../../src/app/shared/export/formats/json/content-import-adapter.ts:103) с `dryRun: true`;
   - backend валидирует план и возвращает `stats`/`warnings` без записи.
4. Подтверждение → `confirmImport(preview)` с `dryRun=false`.
5. Backend: транзакция, parent-first `INSERT`, карта `key → id`, второй проход для `programIds`/`lessonIds`/`scenarioIds`/`cardSource` и `content_hierarchy`.

Особенности:

- **Target:** `course` — создание нового курса (target не отправляется); `program` → `COURSE`, `lesson` → `PROGRAM`, `scenario` → `LESSON`, `card` → `SCENARIO`. `CARD` как target запрещён.
- **Предки:** не импортируются; поддерево `root` вырезается адаптером, привязка — к `target`.
- **criteria:** `criteriaPolicy: 'fixed'` (`DEFAULT_CRITERIA_POLICY`) — если criteria-сценарий содержит карточки; backend может отклонить политику (`422`).
- **detached card-root:** `root.detached = true` → импорт пропускается (`200`, пустой результат).
- **Ошибки backend:** `400` невалидный bundle, `403` нет `CREATE_CHILD`, `404` target не найден, `413` payload слишком большой, `422` criteria policy.

Overlay-движок [`importCourseBundleV4`](../../src/app/entities/course/utils/course-bundle-v4-import.ts:131) + [`CourseBuilderStore.importCourseBundle`](../../src/app/features/course-builder/services/course-builder.store.ts:516) остаётся для конструктора курсов, mock и тестов: `ref → overlayId`. По умолчанию локальные ID генерируются случайно (`crypto.randomUUID()`), но для seed-контента используется детерминированная фабрика (см. 5.8).

### 5.7 Коды ошибок импорта

| Код                           | Когда                                                |
| ----------------------------- | ---------------------------------------------------- |
| `V4_ID_FIELD`                 | Найдено ID-подобное поле                             |
| `V4_DUPLICATE_REF`            | Дубликат `ref`                                       |
| `V4_DANGLING_REF`             | `prerequisiteRefs` не резолвится                     |
| `V4_INVALID_CRITERIA`         | `criteria.resolvable !== false`                      |
| `V4_INVALID_SNAPSHOT`         | `snapshot` без `frozenAt`                            |
| `V4_AUTHOR_UNRESOLVED`        | Логин не найден и `strictAuthor: true`               |
| `V4_PARTIAL_NATURAL_KEYS`     | Часть узлов с natural key, часть без (warning)       |
| `V4_LANGUAGE_PAIR_UNRESOLVED` | Пара `known/learning` отсутствует в `language_pairs` |
| `V4_PLACEHOLDER_KIND_UNKNOWN` | Placeholder-карточка без `kind`                      |
| `V4_STATS_MISMATCH`           | `stats` не совпадает с деревом (warning)             |

Политика автора по умолчанию: неизвестный `sourceAuthor.login` → системный пользователь (`SYSTEM_USER_ID = 1` в [`json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:41)) + warning. `strictAuthor: true` превращает warning в ошибку.

### 5.8 Seed-ID и миграция overlay/прогресса

Seed-контент в `public/data/export/v4/` импортируется в приложение через [`normalizeExportCourseCatalog`](../../src/app/entities/course/utils/course-catalog-state.ts:484). Случайные ID здесь недопустимы: они ломают `getByIdOrNull`, константы вроде `PERL_INTERVIEW_COURSE_ID`, прогресс и overlay. Поэтому v4-ветка передаёт `generateId: createDeterministicV4IdFactory(bundle)`.

Схема (совпадает с CLI-импортом [`import-course-bundle.mjs`](../../scripts/import/import-course-bundle.mjs:48)):

| Узел              | ID                                                  |
| ----------------- | --------------------------------------------------- |
| `course`          | `course.slug` (fallback: `naturalKey`, затем хэш)   |
| `program`         | `<base>-<ref>`                                      |
| `lesson`          | `<base>-<ref>`                                      |
| `scenario`        | `<base>-<ref>`                                      |
| `card` / detached | `<base>-<ref>`; legacy-ID сохраняется в `card.slug` |

`base = resolveCourseBundleV4Base(bundle)`, а `/` в `ref` заменяется на `-`: `p0/l2/s1` → `course-demo-card-kinds-p0-l2-s1`.

При переходе со старого seed (v2) выполняется одноразовая миграция [`legacy-seed-id-migration.ts`](../../src/app/entities/content-seed/legacy-seed-id-migration.ts:60):

1. `buildLegacySeedIdMap()` объединяет статическую [`LEGACY_SEED_ID_MAP`](../../src/app/entities/content-seed/legacy-seed-id-map.ts:10) (курсы/программы/уроки/сценарии) с парами `card.slug → card.id` из seed-кэша.
2. `learning-results` — мигрируются `cardId`, `scenarioId`, `lessonId`, `courseId`.
3. Overlay — переименовываются ключи и `id` сущностей, `cardIndexMeta`, `deletedSystemIds`.
4. `lingua-code.user` — мигрируются `activeCourseId`, `activeProgramId`, `lastLessonId`, `lastScenarioId`.
5. Флаг `lingua-code.legacy-seed-id-migration = v4-1` предотвращает повторный запуск.

Миграция вызывается в [`app.config.ts`](../../src/app/app/app.config.ts:45) после `preload()` и консолидации legacy-ключей overlay. Карту можно перегенерировать скриптом `node scripts/generate-legacy-seed-id-map.mjs` (источники — `scripts/fixtures/v2/`, v4-файлы — `public/data/export/v4/`).

---

## 6. План миграции по файлам

Порядок выбран так, чтобы каждый шаг компилировался и не ломал предыдущие форматы.

| Шаг | Файл                                                                                                                                                                                                    | Что сделать                                                                                                                                                    | Почему здесь                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 1   | [`course-bundle.types.ts`](../../src/app/entities/course/utils/course-bundle.types.ts:72)                                                                                                               | Добавить `CourseBundleV4` и node-типы; расширить `CourseBundleTyped`                                                                                           | Типы — фундамент для всех остальных изменений |
| 2   | [`export.types.ts`](../../src/app/shared/export/types/export.types.ts:49)                                                                                                                               | `ExportBundleVersion = 'v1' \| 'v2' \| 'v3' \| 'v4'`                                                                                                           | Без этого нельзя выбрать v4 в опциях          |
| 3   | Новый `src/app/shared/export/formats/json/coursebundle-v4.ts`                                                                                                                                           | `transformToV4(entities, ancestors, scope, entityKind, entityId, options)`; переиспользовать обход v3, но без ID и обёрток                                     | Трансформер изолирован и тестируется отдельно |
| 4   | [`json-adapter.ts`](../../src/app/shared/export/formats/json/json-adapter.ts:64)                                                                                                                        | Default `bundleVersion ?? 'v4'`; ветка `v4`; `pickV4RootEntity`; имя файла через `getScopedJsonFileName(scope, rootEntity)`                                    | Точка выбора версии                           |
| 5   | [`json-serializers.ts`](../../src/app/shared/export/formats/json/json-serializers.ts:114)                                                                                                               | `parseCourseBundleRaw`: ветка `formatVersion === 4`; расширить union в `serializeCourseBundle`; `getExportFileName` и `ScopedFileNameScope` — поддержать `ref` | Парсинг/сериализация                          |
| 6   | [`export-pipeline.ts`](../../src/app/shared/export/core/export-pipeline.ts:79)                                                                                                                          | Собирать `ancestors` для `v3` **и** `v4`                                                                                                                       | v4 node-scoped тоже требует предков           |
| 7   | [`export.service.ts`](../../src/app/shared/export/services/export.service.ts:196)                                                                                                                       | Default `v4`; `exportCourseJson(version = 'v4')`                                                                                                               | Публичный API экспорта                        |
| 8   | [`course-bundle.utils.ts`](../../src/app/entities/course/utils/course-bundle.utils.ts:314)                                                                                                              | `validateCourseBundleV4`: рекурсивный запрет `^id$\|Id$`, ref-проверки, criteria/snapshot                                                                      | Валидация до записи                           |
| 9   | [`json-parsers.ts`](../../src/app/shared/export/formats/json/json-parsers.ts:134)                                                                                                                       | `isV4`, `extractFromV4`; устранить дубль `parseCourseBundleFile`                                                                                               | In-app импорт                                 |
| 10  | [`import.service.ts`](../../src/app/shared/export/services/import.service.ts:58)                                                                                                                        | Preview для v4; проброс ошибок валидации                                                                                                                       | UI-превью                                     |
| 11  | [`course-builder.store.ts`](../../src/app/features/course-builder/services/course-builder.store.ts:516)                                                                                                 | Двухпроходный импорт в overlay; `ref → overlayId`                                                                                                              | Основной in-app импорт                        |
| 12  | [`course-catalog-state.ts`](../../src/app/entities/course/utils/course-catalog-state.ts:446)                                                                                                            | `isExportFormat` принимает 4; `normalizeExportCourseCatalog` — v4-ветка (без `source/target`, без wrapper-ов)                                                  | Каталог/seed-нормализация                     |
| 13  | [`scripts/import/import-course-bundle.mjs`](../../scripts/import/import-course-bundle.mjs:48)                                                                                                           | `validateBundle` принимает 4; `normalizeForSeed` — v4-ветка; seed-ID детерминированно из `<courseSlug>-<ref с '/' → '-'>`                                      | Seed-файлы требуют ID, но не DB ID            |
| 14  | [`scripts/import/json-to-sql.mjs`](../../scripts/import/json-to-sql.mjs:34) / [`generate-import-sql.py`](../../scripts/import/generate-import-sql.py:25)                                                | Для v4 — двухпроходный runtime-импорт (`pg`, `RETURNING id`) или SQL с `\gset`; `stringToId`/`s2id` остаются только для v1/v2                                  | Статические SQL-скрипты не умеют `RETURNING`  |
| 15  | Новый `scripts/import/import-course-bundle-db.mjs`                                                                                                                                                      | Единая точка импорта v4 в БД: транзакция, `ref → id`, `ON CONFLICT`, `mode: snapshot\|upsert\|replace`                                                         | Убирает расхождение между `.mjs` и `.py`      |
| 16  | Новый `coursebundle-v4.spec.ts` (рядом с [`coursebundle-v3.spec.ts`](../../src/app/shared/export/formats/json/coursebundle-v3.spec.ts:1))                                                               | Unit-тесты трансформера                                                                                                                                        | —                                             |
| 17  | [`json-adapter.spec.ts`](../../src/app/shared/export/formats/json/json-adapter.spec.ts:1) (обновить)                                                                                                    | v4 в выборе версии и имени файла                                                                                                                               | —                                             |
| 18  | [`course-bundle.utils.spec.ts`](../../src/app/entities/course/utils/course-bundle.utils.spec.ts:287) (обновить)                                                                                         | Негативные кейсы v4                                                                                                                                            | —                                             |
| 19  | [`import-course-bundle.test.mjs`](../../scripts/import-course-bundle.test.mjs) / [`export-course-bundle.test.mjs`](../../scripts/export-course-bundle.test.mjs:54) (обновить)                           | v4 round-trip на файлах из `export/`                                                                                                                           | —                                             |
| 20  | [`ARCHITECTURE.export.md`](../ARCHITECTURE/ARCHITECTURE.export.md:255), [`EXPORT-IMPORT.md`](../FEATURES/EXPORT-IMPORT.md:104), [`FILE-FORMATS.md`](../DATA/FILE-FORMATS.md), [`INDEX.md`](../INDEX.md) | Обновить описание версий и ссылку на этот документ                                                                                                             | Документация — после стабилизации контракта   |

> **Отдельная задача:** переименовать `CourseBundle` → `CourseBundleV2` и вынести общие node-типы в `course-bundle.v4.types.ts`, если файл [`course-bundle.types.ts`](../../src/app/entities/course/utils/course-bundle.types.ts:1) станет слишком большим.

---

## 7. Ограничения и краевые случаи

### 7.1 `criteria`-сценарии

- В v4 `criteria` — это **определение**, а не список карточек. `cards: []`.
- `resolvable: false` обязателен. Это честно отражает зависимость от содержимого целевой БД.
- `limit`, `sort`, `seed` сохраняются: они влияют на результат и являются частью определения.
- `criteria`-фильтры, ссылающиеся на ID (`courseId`, `programId`, `lessonId`, `scenarioId`, `languagePairId`), удаляются при экспорте и восстанавливаются из контекста при импорте.
- Материализация в `snapshot` — опция `materializeCriteria` (future). Она требует, чтобы пайплайн уже загрузил карточки по критериям; текущий v3-экспорт для `criteria` отдаёт `cards: []` (ветка `else if (!isCriteria)` в [`coursebundle-v3.ts`](../../src/app/shared/export/formats/json/coursebundle-v3.ts:265)), поэтому материализация — отдельная доработка `ExportService.fetchAllEntities`.

### 7.2 Внешние ссылки

- `externalReferences` не содержат ID, только `kind`/`slug?`/`title`/`relation`/`fromRef`.
- Импорт не может гарантировать, что внешняя сущность существует. Политика по умолчанию — `skip` с warning.
- `placeholder` создаёт черновую строку, но не восстанавливает содержимое. Это лучше, чем «висячая» ссылка, но требует ручной доработки.
- Для `cardUsedByScenario` placeholder возможен только при известном `kind`; иначе — `skip`.

### 7.3 Общие карточки (many-to-many vs текущая 1:N схема)

Текущая модель: у карточки один `scenarioId` ([`card.types.ts`](../../src/app/entities/card/model/card.types.ts:88)). v2/v3 обходили это, встраивая карточку один раз и перечисляя её ID в `cardSource.cardIds` других сценариев ([`ARCHITECTURE.export.md`](../ARCHITECTURE/ARCHITECTURE.export.md:390)). v4 — чистое дерево, поэтому:

- **По умолчанию:** карточка дублируется в каждом сценарии, где она используется. Импорт создаёт отдельные строки. Это соответствует текущей 1:N схеме, но теряет идентичность «одна и та же карточка».
- **Если идентичность важна:** использовать `card.slug` + `ON CONFLICT (course_id, slug)` — тогда повторная вложенная карточка обновит ту же строку. Но `scenarioId` у строки будет один (последний/первый), что не выражает many-to-many.
- **Полное решение** (join-таблица `scenario_cards`) — вне v4; кандидат на v5. В v4 это документированное ограничение.

### 7.4 Авторы

- `sourceAuthor.login` — единственное место, где упоминается автор.
- `authorId` у course/program/lesson/scenario/card удаляется. Это осознанно: автор — свойство bundle, а не каждого узла.
- Импорт: `login → users.id`; неизвестный логин → системный пользователь + warning (или ошибка при `strictAuthor: true`).
- `login` может быть `local-user`/`user-123` из localStorage — это не гарантированно существующий пользователь БД.

### 7.5 `updatedAt` / `createdAt`

- Информационные. Импорт по умолчанию ставит `NOW()`.
- `preserveTimestamps: true` — только для round-trip тестов и точного восстановления.
- В round-trip сравнении `exportedAt`, `updatedAt`, `createdAt`, `meta.updatedAt` игнорируются.

### 7.6 Позиционные ref

- `ref` зависит от порядка массивов. Перестановка элементов меняет ref, но не ломает файл: все внутренние ссылки вычисляются в том же файле.
- Нельзя сравнивать `ref` между двумя экспортами. Для diff — `slug`/`naturalKey`.
- Явный `ref` фиксирует идентичность внутри файла, но не между файлами.

### 7.7 Node-scoped предки

- Узлы-предки усечены до одного ребёнка. Их `ref` отражает позицию в усечённом файле, а не в полном курсе.
- `stats` считает только узлы файла, включая предков.
- `course.programs[]` может содержать программу-предка с одним уроком-предком и одним сценарием-предком.

### 7.8 Ассеты и внешние данные

- `audioUrl`, изображения, `public/assets/hanzi/*.json` не встраиваются. Сохраняются только строковые ссылки.
- Импорт не проверяет доступность ассетов.

### 7.9 Пустые массивы и отсутствующие поля

- `cards: []` валиден для `criteria` и для пустого `fixed`/`snapshot`.
- `externalReferences: []` можно опускать; парсер нормализует отсутствие к пустому массиву.
- `stats` опционален; при наличии проверяется на консистентность.
- `meta.pinyin`/`meta.tones` обязаны присутствовать у не-placeholder карточек (значение `null` допустимо) — это правило унаследовано от v3.

---

## 8. План тестов

### 8.1 Unit

| Тест                                    | Что проверяет                                                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `coursebundle-v4.spec.ts`               | Для каждого root kind: вложенность без обёрток, вычисление ref, отсутствие ID-полей, слияние `card.meta`, `detachedCards`               |
| `coursebundle-v4.criteria.spec.ts`      | Санитизация `criteria`: удалены `courseId`/`programId`/`lessonId`/`scenarioId`/`languagePairId`/`scope`/`page`; `resolvable: false`     |
| `coursebundle-v4.refs.spec.ts`          | Явный ref, дети от явного ref, грамматика, уникальность, позиционные ref в node-scoped                                                  |
| `coursebundle-v4.prerequisites.spec.ts` | `prerequisiteLessonIds` → `prerequisiteRefs`; внешние → `externalReferences`; политики `skip`/`fail`/`placeholder`                      |
| `coursebundle-v4.validation.spec.ts`    | `V4_ID_FIELD` на всех уровнях, `V4_DUPLICATE_REF`, `V4_DANGLING_REF`, `V4_INVALID_CRITERIA`, `V4_INVALID_SNAPSHOT`, `V4_SCOPE_MISMATCH` |
| `json-adapter.v4.spec.ts`               | Default `v4`, выбор ветки, `pickV4RootEntity`, имя файла                                                                                |
| `json-serializers.v4.spec.ts`           | `parseCourseBundleRaw` для 4; v1/v2/v3 продолжают парситься                                                                             |
| `export-pipeline.v4.spec.ts`            | `ancestors` собираются для v4                                                                                                           |
| `import-v4.mapper.spec.ts`              | `ref → overlayId`, два прохода, восстановление `cardSource`, placeholder                                                                |

### 8.2 Round-trip

`coursebundle-v4.roundtrip.spec.ts`:

1. Взять v4-фикстуру (конвертированную из [`course-ru-perl-interview.linguacode-course.json`](../../export/course-ru-perl-interview.linguacode-course.json:1), [`course-zh-a1`](../../export/course-zh-a1.linguacode-course.json:1) и файла с `criteria`-сценарием).
2. `export v4 → parse → import (fake DB/in-memory) → export v4`.
3. Сравнить deep-equal после нормализации:
   - удалить `exportedAt`, `updatedAt`, `createdAt`, `meta.updatedAt`;
   - `undefined` и отсутствующий ключ считать эквивалентными;
   - `pinyin`/`tones`: `undefined → null`;
   - `externalReferences: []` и отсутствие — эквивалентны;
   - `stats` пересчитать или игнорировать;
   - порядок ключей объектов не важен, порядок массивов — важен.
4. Отдельный кейс: `criteria`-сценарий сохраняет `criteria`, `limit`, `sort`, `seed`, `resolvable: false`.

### 8.3 Импорт в БД

| Тест                                                | Что проверяет                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `import-v4-db.test.mjs` (pg-mem или testcontainers) | Parent-first insert, `RETURNING id`, `ref → id`, FK-целостность                                           |
| `import-v4-prerequisites.test.mjs`                  | Проход 2 заполняет `prerequisite_lesson_ids` и (при наличии) `prerequisite_program_ids` корректными DB ID |
| `import-v4-cardsource.test.mjs`                     | `fixed`/`snapshot` → `cardIds` из вложенных карточек; `criteria` → восстановленные ID-фильтры             |
| `import-v4-idempotency.test.mjs`                    | Повторный импорт с `slug`/`naturalKey` не создаёт дубликатов; без ключей — создаёт (snapshot)             |
| `import-v4-transaction.test.mjs`                    | Ошибка на проходе 2 → полный `ROLLBACK`, ни одной строки                                                  |
| `import-v4-external.test.mjs`                       | `skip`/`placeholder`/`fail` на импорте                                                                    |

### 8.4 Негативные кейсы

| Кейс                                            | Ожидание                             |
| ----------------------------------------------- | ------------------------------------ |
| `course.id` в v4                                | `V4_ID_FIELD` с путём `course.id`    |
| `course.programIds`                             | `V4_ID_FIELD`                        |
| `program.courseId`                              | `V4_ID_FIELD`                        |
| `lesson.scenarioIds`                            | `V4_ID_FIELD`                        |
| `scenario.cardSource.cardIds`                   | `V4_ID_FIELD`                        |
| `card.meta.languagePairId`                      | `V4_ID_FIELD`                        |
| `scope.id`, `scope.path[0].id`, `root.courseId` | `V4_ID_FIELD`                        |
| `externalReferences[0].id`, `fromId`            | `V4_ID_FIELD`                        |
| `criteria.courseId`                             | `V4_ID_FIELD`                        |
| `criteria.resolvable: true`                     | `V4_INVALID_CRITERIA`                |
| `snapshot` без `frozenAt`                       | `V4_INVALID_SNAPSHOT`                |
| Дубликат `ref`                                  | `V4_DUPLICATE_REF`                   |
| `prerequisiteRefs: ["p0/l99"]`                  | `V4_DANGLING_REF`                    |
| v1/v2/v3 файлы                                  | Импортируются без ошибок (регрессия) |

---

## 9. Открытые вопросы

| №   | Вопрос                                                     | Решение по умолчанию                                                                   | Почему                                                                                                                             |
| --- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Где хранить `naturalKey` для program/lesson/scenario?      | Новая nullable-колонка `natural_key` + partial unique index `(course_id, natural_key)` | Доменная модель не содержит `slug` у этих сущностей; хранить ключ в JSON-поле нельзя — `ON CONFLICT` требует индексируемую колонку |
| 2   | Материализовать ли `criteria` в `snapshot` при экспорте?   | Нет; `resolvable: false`                                                               | Текущий пайплайн не загружает карточки по критериям; материализация — отдельная доработка                                          |
| 3   | Что делать с общими карточками?                            | Дублировать payload в каждом сценарии; `slug` + `ON CONFLICT` для дедупликации строки  | Текущая схема 1:N (`card.scenarioId`); join-таблица — кандидат на v5                                                               |
| 4   | Политика внешних ссылок по умолчанию?                      | `skip` при экспорте; placeholder-узлы принимаются при импорте                          | Не ломает экспорт и не создаёт «мусорные» строки без явного запроса                                                                |
| 5   | Писать ли `order` в v4?                                    | Нет для program/lesson/scenario/card; `course.order` — да                              | Позиция массива — единственный авторитетный порядок; `course.order` — порядок каталога, не позиция                                 |
| 6   | `formatVersion` — число или строка?                        | Число `4`                                                                              | Совместимо с v1/v2/v3 и текущим [`parseCourseBundleRaw`](../../src/app/shared/export/formats/json/json-serializers.ts:129)         |
| 7   | Всегда ли присутствуют `scope`/`root`?                     | Да, включая course-root                                                                | Единая форма парсера и валидатора                                                                                                  |
| 8   | Как резолвить `sourceAuthor.login`?                        | `users.login/email`; неизвестный → системный пользователь + warning                    | `local-user` из localStorage не гарантирует строку в БД; жёсткая ошибка сломала бы офлайн-экспорт                                  |
| 9   | Нужен ли `mode: 'replace'` при импорте?                    | Нет по умолчанию; явная опция                                                          | Snapshot-импорт не должен удалять существующие данные                                                                              |
| 10  | Переименовывать ли `CourseBundle` (v2) в `CourseBundleV2`? | Отдельная задача, не блокирует v4                                                      | Массовый рефакторинг импортов; можно сделать алиас                                                                                 |

---

## Приложение A. Чек-лист готовности контракта

- [ ] `CourseBundleV4` и node-типы добавлены, `CourseBundleTyped` расширен.
- [ ] `ExportBundleVersion` включает `v4`; экспорт по умолчанию — `v4`.
- [ ] `transformToV4` не эмитит ни одного ключа, матчащего `^id$|Id$`.
- [ ] `parseCourseBundleRaw` различает `formatVersion === 4`.
- [ ] `validateCourseBundleV4` возвращает путь до первого ID-поля.
- [ ] Импорт в БД — одна транзакция, два прохода, `RETURNING id`.
- [ ] `cardSource` восстанавливается из вложенных `cards[]`.
- [ ] `criteria` санитизирован и имеет `resolvable: false`.
- [ ] Round-trip `export v4 → import → export v4` проходит с игнорированием timestamp-ов.
- [ ] v1/v2/v3 регрессионные тесты зелёные.
