# Import Scripts

Скрипты для импорта данных в PostgreSQL (schema `app_data`).

Актуальный формат JSON — **CourseBundle v4 (ID-less)**. Полный контракт: [`docs/FORMATS/COURSE-BUNDLE-V4.md`](../../docs/FORMATS/COURSE-BUNDLE-V4.md). v1/v2/v3 остаются читаемыми как legacy.

## Быстрый старт

### 1. CourseBundle v4 → seed-файлы

```bash
node scripts/import/import-course-bundle.mjs \
  --bundle ./path/to/course.v4.json \
  --slug my-course \
  [--replace]
```

- `--bundle` — путь к CourseBundle JSON (обязательно).
- `--slug` — базовый ключ для имён seed-файлов и seed-ID (обязательно).
- `--replace` — перезаписать существующие seed-файлы при коллизии ID.

### 2. Seed / bundle → SQL

```bash
# Python (основной)
python3 scripts/import/generate-import-sql.py 2>/dev/null > /tmp/import-data.sql

# Node.js (альтернатива)
node scripts/import/json-to-sql.mjs
```

Оба скрипта принимают:

- CourseBundle v4 (`formatVersion: 4`, ID-less nested tree);
- nested seed (`{ id, programs: [{ lessons: [{ scenarios: [{ cards }] }] }] }`);
- flat seed (`{ courses, lessons }` + отдельные `scenarios`/`cards`).

### 3. SQL → PostgreSQL

```bash
podman cp /tmp/import-data.sql linguacode-postgres:/tmp/import-data.sql
podman exec -i linguacode-postgres psql -U postgres -d linguacode -f /tmp/import-data.sql

podman exec linguacode-postgres psql -U postgres -d linguacode -c \
  "SELECT count(*) FROM app_data.cards; SELECT count(*) FROM app_data.scenarios;"
```

## Скрипты

| Скрипт | Вход | Назначение |
| ------ | ---- | ---------- |
| [`import-course-bundle.mjs`](./import-course-bundle.mjs:319) | CourseBundle v4 / v2 | Валидация и нормализация bundle → seed-файлы `public/data/**` |
| [`json-to-sql.mjs`](./json-to-sql.mjs:189) | v4 / nested seed / flat seed | Генерация SQL INSERT (Node.js) |
| [`generate-import-sql.py`](./generate-import-sql.py:184) | v4 / nested seed / flat seed | Генерация SQL INSERT (Python, основной) |
| [`load-seed-to-db.mjs`](./load-seed-to-db.mjs) | seed через API | Загрузка через API (не поддерживает nested v4 seed) |
| [`seed-admin-user.sh`](./seed-admin-user.sh) | — | Создание системного пользователя |
| [`import-perl-interview-idea.mjs`](./import-perl-interview-idea.mjs) | Markdown | Импорт Perl-interview idea |

## CourseBundle v4: импорт

### Bundle → seed

[`import-course-bundle.mjs`](./import-course-bundle.mjs:319) выполняет:

1. [`validateV4Bundle`](./import-course-bundle.mjs:319) — проверяет ID-less контракт: `V4_ID_FIELD`, `V4_DUPLICATE_REF`, `V4_INVALID_REF`, `V4_DANGLING_REF`, `V4_INVALID_CRITERIA`, `V4_INVALID_SNAPSHOT`.
2. [`normalizeForSeed`](./import-course-bundle.mjs:606) — разворачивает дерево в seed-формат.
3. Пишет `courses/<slug>.json`, сценарии и карточки в `public/data/**` и обновляет `content-manifest.json`.

ID из файла не используются: v4 их не содержит. Seed-ID генерируются детерминированно.

### Seed / bundle → SQL

- [`json-to-sql.mjs`](./json-to-sql.mjs:189) — `flattenV4Bundle`.
- [`generate-import-sql.py`](./generate-import-sql.py:184) — `flatten_v4_bundle`.

Оба скрипта:

- строят seed-ID из `slug`/`naturalKey` + `ref`;
- не используют ID из файла как PK;
- генерируют новые последовательные BIGINT (`stringToId()` / `s2id()`);
- строят FK (`course_id`/`program_id`/`lesson_id`/`scenario_id`) по этому маппингу.

Целевой алгоритм импорта в БД — два прохода: parent-first `INSERT ... RETURNING id`, карта `ref → dbId`, затем второй проход для prerequisites; ID генерирует БД. Текущие SQL-скрипты (`json-to-sql.mjs`, `generate-import-sql.py`) разворачивают v4 в seed и применяют детерминированные seed-ID, а ID из файла не используют.

## Детерминированные seed-ID

База: `course.slug` → `course.naturalKey` → `--slug` → хэш `exportedAt`.

| Узел | Seed-ID |
| ---- | ------- |
| Course | `<base>` |
| Program | `<base>-<ref>` |
| Lesson | `<base>-<ref>` |
| Scenario | `<base>-<ref>` |
| Card | `<base>-<ref>` |

`ref` — file-local (`p0`, `p0/l2`, `p0/l2/s1`, `p0/l2/s1/c0`); в seed-ID `/` заменяется на `-`. Например, `my-course-p0-l2-s1-c0`.

> `ref` зависит от позиции в массиве и не является ID базы. Для сравнения экспортов используйте `slug`/`naturalKey`, а не `ref`.

## Ограничения

| Ограничение | Детали |
| ----------- | ------ |
| `load-seed-to-db.mjs` | Не расширен под nested v4 seed. Поддерживаемые пути для v4 — [`json-to-sql.mjs`](./json-to-sql.mjs:189) и [`generate-import-sql.py`](./generate-import-sql.py:184) |
| `naturalKey` | Колонки/индексы `natural_key` в БД не добавлены; идемпотентный `ON CONFLICT` пока недоступен |
| `criteria` | Не материализуется: `resolvable: false`; импорт восстанавливает определение, но не гарантирует тот же набор карточек |
| Общие карточки | Текущая схема 1:N (`card.scenarioId`); карточка дублируется в каждом сценарии |
| `language_pair_id` | Используются существующие ID из БД (39–76); хардкод `LANGUAGE_PAIR_IDS` / `LP_IDS` |
| Коды языков | Нормализация `cpp` → `cplus` (`CODE_MAP`) |

## Особенности генерации

- **Schema**: `app_data` (backend Liquibase).
- **Предварительный скан**: все scenario/lesson IDs назначаются ДО обработки карточек.
- **lesson_order**: минимум 1 (check constraint `> 0`).
- **FK validation**: cards с несуществующими `lesson_id` → `NULL`.
- **Транзакция**: один bundle — одна транзакция; ошибка любого шага → `ROLLBACK`.
