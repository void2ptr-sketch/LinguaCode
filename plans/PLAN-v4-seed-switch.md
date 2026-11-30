# План: перевод seed-контента на CourseBundle v4

> Статус: черновик на согласование. Реализация не начата.
>
> Область: `public/data/content-manifest.json`, `public/data/export/**`, загрузка seed в
> [`ContentSeedRepository`](../src/app/entities/content-seed/content-seed.repository.ts:87),
> импорт v4 в [`importCourseBundleV4()`](../src/app/entities/course/utils/course-bundle-v4-import.ts:65),
> mock-каталог курсов, overlay и прогресс обучения.

## 1. Проверка замечаний

### 1.1. Манифест всё ещё указывает на v2

**Подтверждено.**

- [`content-manifest.json`](../public/data/content-manifest.json:2): `version: 40`.
- Там же, строки 4–9: шесть путей `/export/*.linguacode-course.json` (v2).
- v4-файлы уже лежат в `public/data/export/v4/` — 4 файла:
  `course-course.cpp-complete.json`, `course-course.demo-card-kinds.json`,
  `course-course.ru-perl-interview.json`, `course-course.zh-radicals-214.json`.
- Загрузчик уже умеет v4: [`isExportFormat()`](../src/app/entities/course/utils/course-catalog-state.ts:448)
  распознаёт `formatVersion === 4`, а
  [`normalizeExportCourseCatalog()`](../src/app/entities/course/utils/course-catalog-state.ts:481)
  делегирует в [`importCourseBundleV4()`](../src/app/entities/course/utils/course-bundle-v4-import.ts:65).
- Проверка актуальности снапшота идёт по версии:
  [`content-seed.repository.ts:207`](../src/app/entities/content-seed/content-seed.repository.ts:207).
  Без bump версии старый v2-снапшот в IndexedDB останется валидным.
- [`ngsw-config.json:29`](../ngsw-config.json:29) префетчит `/data/**/*.json`, поэтому
  старые v2-файлы нужно удалить, иначе они продолжат попадать в service worker.

### 1.2. В v4 потерян `course.authoring`

**Подтверждено.**

- Поиск `"authoring"` по всем 4 файлам `public/data/export/v4/*.json` даёт 0 совпадений.
- В v2 авторская идея есть, например
  [`course-ru-perl-interview.linguacode-course.json:21`](../public/data/export/course-ru-perl-interview.linguacode-course.json:21).
- Формат и импорт authoring поддерживают:
  [`CourseBundleV4ImportResult`](../src/app/entities/course/utils/course-bundle-v4-import.ts:100),
  экспортёр пишет `course.authoring` в
  [`coursebundle-v4.ts:427`](../src/app/shared/export/formats/json/coursebundle-v4.ts:427).
- Значит, потеря произошла не в контракте, а в источнике/пайплайне генерации v4.
  Это блокер для «Идеи программы» и ремонта Perl-overlay.

### 1.3. Случайные UUID при импорте v4

**Подтверждено, главный блокер.**

- По умолчанию генератор ID — `crypto.randomUUID()`:
  [`course-bundle-v4-import.ts:69`](../src/app/entities/course/utils/course-bundle-v4-import.ts:69).
- Seed-путь вызывает импорт без опций:
  [`course-catalog-state.ts:486`](../src/app/entities/course/utils/course-catalog-state.ts:486).
- `getById()` в mock-каталоге ищет только по `id` или `title`, но не по `slug`:
  [`courses-catalog.mock.handler.ts:113-119`](../src/app/entities/course/api/mock/courses-catalog.mock.handler.ts:113).
- `resolveCourseId()` в mock-режиме пропускает строковый ID как есть:
  [`course-search.service.ts:181-184`](../src/app/entities/course/search/course-search.service.ts:181).
  Поэтому `getByIdOrNull('course-cpp-complete')` дойдёт до хендлера и получит 404.
- На старых ID завязаны:
  [`CPP_COMPLETE_COURSE_ID`](../src/app/entities/course/model/course-ids.ts:7),
  [`RADICALS_COURSE_ID`](../src/app/entities/chinese/lib/tones/radicals-course.defaults.ts:1),
  [`PERL_INTERVIEW_COURSE_ID`](../src/app/entities/user/overlay/user-content-overlay.repair.ts:14),
  fallback главной в
  [`learning-dashboard.service.ts:170`](../src/app/entities/learning/services/learning-dashboard.service.ts:170),
  `deletedSystemIds`, `activeCourseId`, прогресс по `scenarioId`/`cardId` в
  [`learning-results.persistence.ts:42-49`](../src/app/entities/learning/model/learning-results.persistence.ts:42).
- Дубли системных курсов: overlay-курс с прежним ID не совпадает с seed-курсом с UUID,
  поэтому добавляется вторым:
  [`user-content-overlay.resolver.ts:119-127`](../src/app/entities/user/overlay/user-content-overlay.resolver.ts:119).
- `REMOVED_SEED_CARD_IDS` и `isObsoleteRadicalsCatalogItem()` сравнивают ID:
  [`user-content-overlay.resolver.ts:70`](../src/app/entities/user/overlay/user-content-overlay.resolver.ts:70),
  [`radicals-course.defaults.ts:16`](../src/app/entities/chinese/lib/tones/radicals-course.defaults.ts:16).
- **Важно:** детерминированная схема ID уже реализована в CLI-импорте:
  [`import-course-bundle.mjs:85-98`](../scripts/import/import-course-bundle.mjs:85),
  [`json-to-sql.mjs:112-122`](../scripts/import/json-to-sql.mjs:112).
  Формула: `base = course.slug`, ID узла = `<base>-<ref с / → ->`.
  Тест фиксирует это:
  [`import-course-bundle.test.mjs:411-423`](../scripts/import/import-course-bundle.test.mjs:411).
  In-app импорт должен использовать ту же схему.
- Дополнительно: текущая опция `generateId?: () => string` не получает контекст узла,
  поэтому по ней нельзя вычислить `<slug>-<ref>`. Сигнатуру нужно расширить.

### 1.4. `externalReferences` — «грязные» ссылки

**Подтверждено.**

- Во всех 4 файлах есть `externalReferences`; в C++-курсе их особенно много
  (карточки курса — 5299, и почти каждая продублирована ссылкой).
- Основная причина ложных card-ссылок: `scenario.cardSource.cardIds` в источнике
  содержит слаги, а карта экспортёра ключуется ID. Поэтому любая вложенная карточка
  попадает в `externalReferences`:
  [`coursebundle-v4.ts:242-252`](../src/app/shared/export/formats/json/coursebundle-v4.ts:242).
- Реальные «висячие» prerequisites тоже есть:
  - zh: `lesson-zh-quick-start`, `lesson-zh-greetings`, `lesson-zh-phonetics`;
  - perl: `lesson-perl-interview-01…07`;
  - cpp: `lesson-cpp-advanced-advanced` и др.
- Для seed это не смертельно: in-app импорт игнорирует `externalReferences`, а
  `cardSource` пересобирается из вложенных карточек
  ([`buildCardSource()`](../src/app/entities/course/utils/course-bundle-v4-import.ts:298)).
  Но backend-импорт выдаёт предупреждение
  [`EXTERNAL_REFERENCES_IGNORED`](../src/app/shared/export/formats/json/content-import-adapter.ts:113),
  а prerequisites при импорте теряются:
  [`resolveRefs()`](../src/app/entities/course/utils/course-bundle-v4-import.ts:335).

### 1.5. Содержательные несоответствия v4

**Подтверждено.**

- Опечатка в названии: `Демострационные курсы` —
  [`course-course.demo-card-kinds.json:7`](../public/data/export/v4/course-course.demo-card-kinds.json:7)
  (и в `scope`, `root`, `course`).
- У объединённого zh-курса описание только про радикалы, хотя внутри 3 программы:
  [`course-course.zh-radicals-214.json:25`](../public/data/export/v4/course-course.zh-radicals-214.json:25).
- Программа demo помечена `published: false` при опубликованном курсе и сценариях:
  [`course-course.demo-card-kinds.json:613`](../public/data/export/v4/course-course.demo-card-kinds.json:613).
- `sourceAuthor.login: "2"` во всех файлах, например
  [`course-course.demo-card-kinds.json:632`](../public/data/export/v4/course-course.demo-card-kinds.json:632).
  Импорт ставит это в `course.authorId`
  ([`course-bundle-v4-import.ts:94`](../src/app/entities/course/utils/course-bundle-v4-import.ts:94)),
  а [`isSystemAuthor()`](../src/app/entities/user/lib/system-author.constants.ts:4)
  признаёт только `'system'`. Права редактирования и ремонт overlay могут сломаться.

### 1.6. Инфраструктурный долг переключения

**Подтверждено, плюс найдены дополнительные проблемы.**

- [`export-content-seed.mjs:96`](../scripts/export-content-seed.mjs:96) пишет `version: 1`.
- [`export-content-seed.mjs:121-134`](../scripts/export-content-seed.mjs:121) генерирует v2.
- **Дополнительно:** [`export-content-seed.mjs:108`](../scripts/export-content-seed.mjs:108)
  пишет манифест в `cards/content-manifest.json`, а приложение читает
  `/data/content-manifest.json`. То есть текущий генератор вообще не обновляет боевой манифест.
- [`ExportCourseBundle`](../src/app/entities/content-seed/content-seed.types.ts:228) описан как
  `formatVersion: 2`, а [`loadCourseFixture()`](../src/app/entities/content-seed/content-seed.repository.ts:319)
  кастует в него v4.
- Тесты статически импортируют v2:
  [`content-seed.test-utils.ts:18-23`](../src/app/entities/content-seed/content-seed.test-utils.ts:18).
- Десятки спеков используют старые ID: `course-demo-card-kinds`,
  `course-zh-radicals-214`, `course-zh-a1`, `course-zh-conversation`,
  `scenario-demo-select`, `lesson-zh-greetings` и т.п.
- Р��позиторного теста на загрузку v4-фикстуры нет.

### 1.7. Дополнительное Finding: zh-курсы объединены

В v2 было три отдельных курса: `course-zh-a1`, `course-zh-conversation`,
`course-zh-radicals-214`. В v4 один курс `course-zh-radicals-214` с тремя программами
(разговорная практика, A1, радикалы). При переключении манифеста:
- исчезнут курсы `course-zh-a1` и `course-zh-conversation`;
- `RADICALS_COURSE_ID` продолжит резолвиться по slug;
- тесты и UI-ожидания, где эти курсы фигурируют отдельно, нужно обновить или
  разбить v4 на 3 файла.

## 2. Целевая схема

```mermaid
flowchart LR
  A[Generator v4] --> B[public/data/export/v4]
  B --> C[content-manifest.json]
  C --> D[ContentSeedRepository]
  D --> E[importCourseBundleV4 with deterministic IDs]
  E --> F[seed caches]
  F --> G[overlay resolver]
  F --> H[learning results]
  G --> I[UI]
```

## 3. Принятые решения

1. **Стратегия ID — детерминированная.** Используем `<slug>-<ref>` как в CLI-импорте.
   Курс получает ID = `course.slug`, поэтому существующие константы
   `CPP_COMPLETE_COURSE_ID`, `RADICALS_COURSE_ID`, `PERL_INTERVIEW_COURSE_ID`
   продолжают работать. Вложенные ID меняются, для них готовим миграцию.
2. **Прогресс и overlay — мигрируем, не сбрасываем.** Перед удалением v2-файлов
   генерируем карту `старый ID → новый детерминированный ID` и применяем её к
   `learning-results`, overlay, `deletedSystemIds`, `activeCourseId`, `lastScenarioId`.
   Сброс — только как fallback, если сопоставление невозможно.
3. **zh-курс — оставляем объединённым.** Один курс `course-zh-radicals-214` с тремя
   программами; тесты и UI-ожидания обновляем, отдельные `course-zh-a1` и
   `course-zh-conversation` больше не существуют.
4. **Название demo-курса — исправляем опечатку** на `Демонстрационные курсы`
   во всех четырёх местах файла.

## 4. Этапы работ

### Этап 1. Стабилизировать импорт v4 и ID

1. Расширить [`CourseBundleV4ImportOptions`](../src/app/entities/course/utils/course-bundle-v4-import.ts:42):
   `generateId` должен получать контекст `{ kind, ref, slug, naturalKey, title }`.
2. Добавить фабрику `createDeterministicIdFactory(courseSlug)`, повторяющую
   `idPart` + `<base>-<ref>` из CLI-импорта. Для курса использовать `slug` как ID.
3. Передавать фабрику из [`normalizeExportCourseCatalog()`](../src/app/entities/course/utils/course-catalog-state.ts:481)
   для `formatVersion === 4`. Опционально — из
   [`extractFromV4()`](../src/app/shared/export/formats/json/json-parsers.ts:103) для стабильного round-trip.
4. Добавить в mock-хендлер резолв по `slug` как защиту:
   [`courses-catalog.mock.handler.ts:113-119`](../src/app/entities/course/api/mock/courses-catalog.mock.handler.ts:113).
5. Определиться с совместимостью вложенных ID (см. решение 1). Если выбран `naturalKey` —
   обогатить v4-файлы значениями старых ID и научить фабрику предпочитать `naturalKey`.
6. Добавить миграцию/сброс overlay и `learning-results`, привязанную к версии манифеста.
   Обновить `activeCourseId`, `lastScenarioId`, `deletedSystemIds`, `REMOVED_SEED_CARD_IDS`,
   `isObsoleteRadicalsCatalogItem()` под выбранную схему ID.

### Этап 2. Переключить манифест и убрать v2

7. Обновить [`content-manifest.json`](../public/data/content-manifest.json:1): 4 пути
   `/export/v4/course-course.*.json`, `version` больше 40.
8. Удалить 6 старых v2-файлов из `public/data/export/` после обновления тестов.
   Корневую папку `export/` (артефакты CLI/тестов) трогать отдельно, если она нужна.
9. Проверить, что service worker не тянет удалённые файлы:
   [`ngsw-config.json:29`](../ngsw-config.json:29). При необходимости сузить маску до
   `/data/export/v4/**/*.json` и `/data/content-manifest.json`.
10. Добавить репозиторный тест: манифест v4 → загрузка 4 файлов → проверка количества
    курсов/программ/уроков/сценариев/карточек, стабильности ID при повторной загрузке.

### Этап 3. Вернуть `course.authoring`

11. Выяснить, почему источник экспорта v4 не содержит `authoring`:
    проверить [`CoursesApiService.getBundle()`](../src/app/entities/course/api/courses-api.service.ts:518),
    маппинг DTO → домен и экспортный контекст.
12. Перегенерировать v4 с `course.authoring`; для Perl взять идею из v2/seed.
13. Добавить round-trip-тест: `course.authoring` сохраняется в
    [`coursebundle-v4.spec.ts`](../src/app/shared/export/formats/json/coursebundle-v4.spec.ts:622).
14. Проверить, что ремонт Perl-overlay работает с новым ID:
    [`migratePerlInterviewAuthoringToSeed()`](../src/app/entities/user/overlay/user-content-overlay.repair.ts:256).

### Этап 4. Почистить `externalReferences`

15. В [`coursebundle-v4.ts:242-252`](../src/app/shared/export/formats/json/coursebundle-v4.ts:242)
    сопоставлять `preferredIds` с уже включёнными карточками по `id` и `slug`/`naturalKey`.
    Внешней ссылкой считать только реально отсутствующую карточку.
16. Убрать или починить «висячие» `prerequisiteLessonIds` в источниках cpp/zh/perl:
    либо добавить недостающие уроки, либо использовать `placeholder`, либо удалить ссылки.
17. Перегенерировать v4 и проверить, что `externalReferences` пуст или содержит только
    осознанные внешние связи. Добавить тест на отсутствие ложных `cardUsedByScenario`.

### Этап 5. Исправить контент

18. Исправить название demo-курса во всех четырёх местах (`scope`, `path`, `root`, `course`).
19. Обновить описание zh-курса: разговорная практика + A1 + радикалы.
20. Согласовать `published` demo-программы с курсом и сценариями.
21. Для seed-курсов выставить `sourceAuthor.login: "system"` (или иначе привести
    `authorId` к `SYSTEM_AUTHOR_ID`), чтобы [`isSystemAuthor()`](../src/app/entities/user/lib/system-author.constants.ts:4)
    и права редактирования работали ожидаемо.
22. Зафиксировать решение по zh: объединённый курс или 3 отдельных v4-файла.

### Этап 6. Инфраструктура и тесты

23. Переписать [`export-content-seed.mjs`](../scripts/export-content-seed.mjs:1):
    генерировать v4 в `public/data/export/v4/`, писать
    `public/data/content-manifest.json`, bump версии, убрать v2-экспорт и ошибочный путь
    `cards/content-manifest.json`.
24. Обновить типы: разделить `ExportCourseBundleV2` и `CourseBundleV4` (или использовать
    union), убрать каст v4 в v2 в
    [`loadCourseFixture()`](../src/app/entities/content-seed/content-seed.repository.ts:309).
25. Перевести [`content-seed.test-utils.ts`](../src/app/entities/content-seed/content-seed.test-utils.ts:18)
    на 4 v4-файла и детерминированные ID.
26. Обновить спеки со старыми ID: `courses-catalog.mock.handler.spec.ts`,
    `courses-api.mock.interceptor.spec.ts`, `content-seed.test-utils.spec.ts`,
    `courses-storage.spec.ts`, `learning-resume.utils.spec.ts` и другие.
27. Добавить тесты:
    - загрузка v4-фикстуры репозиторием;
    - стабильность ID между перезагрузками;
    - резолв курса по slug;
    - сохранение `authoring`;
    - отсутствие дублей системных курсов в overlay;
    - миграция/сброс прогресса и overlay.
28. Обновить документацию: `docs/FORMATS/COURSE-BUNDLE-V4.md`,
    `docs/FEATURES/COURSE-BUNDLE.md`, `docs/DATA/FILE-FORMATS.md`,
    `docs/PROCESS/MOCK-DATA.md` — зафиксировать схему ID и новый seed-пайплайн.

## 5. Критерии готовности

- В манифесте только 4 v4-пути, версия больше 40.
- В `public/data/export/` не осталось v2-файлов, service worker не префетчит лишнее.
- `getByIdOrNull('course-cpp-complete')` и `getByIdOrNull('course-zh-radicals-214')` работают.
- Нет дублей системных курсов после загрузки overlay.
- Прогресс либо сохраняется миграцией, либо сбрасывается явно и документированно.
- `course.authoring` для Perl виден в UI и переживает экспорт/импорт.
- `externalReferences` не содержит ложных card-ссылок; backend-импорт не ругается.
- Все тесты зелёные, включая новый v4-репозиторный тест.

## 6. Риски и откат

- **Потеря прогресса** при смене вложенных ID. Митигация: миграция по карте старых ID
  или явный сброс с версией.
- **Дубли курсов** при несовпадении ID seed и overlay. Митигация: стабильный ID курса = slug,
  резолв по slug, миграция overlay.
- **Потеря zh-курсов** `course-zh-a1`/`course-zh-conversation` при объединении.
  Митигация: решение о разбиении v4 или обновление UI/тестов.
- **Кэш service worker**: после bump версии нужно проверить обновление и очистку
  IndexedDB-снапшота.
- **Откат**: вернуть прежний `content-manifest.json` и v2-файлы из git, сбросить
  IndexedDB-снапшот и overlay.
