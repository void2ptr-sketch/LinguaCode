# Frontend plan: импорт/экспорт CourseBundle v4 без потерь

Область: `Проводник контента → Курс → file_download / file_upload`.
Связанные документы: [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md) · [PLAN-BACKEND.lossless-course-bundle.md](PLAN-BACKEND.lossless-course-bundle.md) · [PLAN-BACKEND.language-pair-in-course-bundle.md](PLAN-BACKEND.language-pair-in-course-bundle.md).

## 0. Предусловие (не начинать раньше)

Фронт стартует **только после** выкатки backend-изменений из [backend-плана](PLAN-BACKEND.lossless-course-bundle.md) и проверки эталонного экспорта:

- `course.requiredTier`, `course.createdAt`, `course.author.login`;
- `slug`/`order` у program/lesson/scenario;
- `externalReferences[].slug`;
- `card.createdAt`, `card.published`, `visibility`.

Контрольная точка: файл, аналогичный `/home/alex/Downloads/course-course-ru-perl-interview-20261122.json`, но с перечисленными полями. После этого — перегенерировать API-модели (orval).

## 1. Типы v4 — [`course-bundle.types.ts`](../src/app/entities/course/utils/course-bundle.types.ts:380)

| Тип | Добавить |
| --- | --- |
| `CourseNodeV4` | `requiredTier?`, `createdAt?`, `visibility?`, `author?: { login: string }` |
| `ProgramNodeV4` | `slug?`, `order?` (уже есть), `visibility?`, `createdAt?` |
| `LessonNodeV4` | `slug?`, `visibility?`, `createdAt?` |
| `ScenarioNodeV4` | `slug?`, `visibility?`, `createdAt?` |
| `CardNodeV4` | `visibility?` |
| `ExternalReferenceV4` | использовать существующий `slug?` ([516](../src/app/entities/course/utils/course-bundle.types.ts:516)) |

Решение по `naturalKey` vs `slug`: канон — `slug`; `naturalKey` читать как fallback (старые файлы).

## 2. Экспортёр — [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:172)

1. **Хелпер** `readSlug(data) = asString(data['slug']) ?? asString(data['naturalKey'])`.
2. **Course** ([426](../src/app/shared/export/formats/json/coursebundle-v4.ts:426)): читать `requiredTier`, `createdAt`, `visibility`; автора — `options.sourceAuthorId ?? courseData['author']?.login ?? courseData['authorId']`; `practiceSettings` уже есть.
3. **Program** ([360](../src/app/shared/export/formats/json/coursebundle-v4.ts:360)) / **Lesson** ([311](../src/app/shared/export/formats/json/coursebundle-v4.ts:311)) / **Scenario** ([279](../src/app/shared/export/formats/json/coursebundle-v4.ts:279)):
   - заменить `data['naturalKey']` на `readSlug(data)`;
   - читать `order` (фактический, не позицию);
   - `published` писать всегда (`asBoolean(...) ?? false`);
   - читать `requiredTier`, `createdAt`, `visibility`.
4. **Prerequisites** ([455](../src/app/shared/export/formats/json/coursebundle-v4.ts:455), [475](../src/app/shared/export/formats/json/coursebundle-v4.ts:475)): в `externalReferences` заполнять `slug`/`naturalKey` из загруженной сущности; если сущность не загружена — из `prerequisiteId` (если это slug) и `title`.
5. **Опция `includePrerequisites`** в `ExportOptions` + [`fetchAllEntities()`](../src/app/shared/export/services/export.service.ts:225): догружать целевые программы/уроки, чтобы экспорт был самодостаточным.
6. **Card** ([172](../src/app/shared/export/formats/json/coursebundle-v4.ts:172)): убедиться, что `createdAt`, `published`, `visibility`, `optionsKnown`, `optionsLexemes` не вырезаются `omit`-списком.
7. **Нормализация `null`**: `authoringIdea: null` / `ideaUpdatedAt: null` писать как `null`, не удалять.

## 3. Валидатор — [`course-bundle.utils.ts`](../src/app/entities/course/utils/course-bundle.utils.ts:448)

Добавить проверки:

- типы и ISO-формат `createdAt`/`updatedAt`;
- уникальность `slug` в пределах файла;
- `externalReferences` имеют `slug` **или** `title` + `fromRef`, указывающий на существующий `ref`;
- отсутствие «висячих» `prerequisiteRefs` без соответствующей записи в `externalReferences`;
- `languagePair` обязательна (уже есть).

## 4. Импорт-адаптер — [`content-import-adapter.ts`](../src/app/shared/export/formats/json/content-import-adapter.ts:103)

1. `ContentImportAdapterOptions`: добавить `preserveTimestamps?: boolean`, `defaults?: { published?: boolean; requiredTier?: string; visibility?: string }`, `externalPrerequisitePolicy?: 'fail' | 'placeholder'`.
2. [`mapCourse`](../src/app/shared/export/formats/json/content-import-adapter.ts:385): `requiredTier`, `practiceSettings`, `createdAt`, `visibility`.
3. [`mapProgram`](../src/app/shared/export/formats/json/content-import-adapter.ts:404) / [`mapLesson`](../src/app/shared/export/formats/json/content-import-adapter.ts:424):
   - `slug: node.slug ?? node.naturalKey`;
   - `order: node.order ?? entry.index`;
   - `prerequisiteKeys: node.prerequisiteRefs`;
   - `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility`.
4. [`mapScenario`](../src/app/shared/export/formats/json/content-import-adapter.ts:441): то же + `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility`.
5. [`mapCard`](../src/app/shared/export/formats/json/content-import-adapter.ts:469): **добавить `createdAt`** (сейчас теряется) и `visibility`; `published` передавать явно по политике дефолтов.
6. `externalReferences` → `request.externalPrerequisites`; убрать/сохранить warning [`EXTERNAL_REFERENCES_IGNORED`](../src/app/shared/export/formats/json/content-import-adapter.ts:113) только для неразрешимых записей.
7. [`buildCardDataJson`](../src/app/shared/export/formats/json/content-import-adapter.ts:490): сохранять `meta`, `authoringIdea: null`, `ideaUpdatedAt: null`, `optionsKnown`, `optionsLexemes`.
8. Прокинуть `preserveTimestamps`/`defaults` в итоговый `ContentImportRequest`.

## 5. ImportService и UI — [`import.service.ts`](../src/app/shared/export/services/import.service.ts:87)

1. Пробросить опции импорта в `buildContentImportRequest` (preview и confirm — одинаково).
2. Пред-проверки:
   - `LANGUAGE_PAIR_UNRESOLVED` → блокировать или требовать подтверждение;
   - `AUTHOR_UNRESOLVED` → показать в диалоге;
   - внешние prerequisites без `slug` → показать список до импорта.
3. Диалог импорта: чекбоксы «сохранить timestamps», «публиковать импортированный контент», политика внешних prerequisites.
4. После импорта: выводить все `warnings` (не только toast), включая `TIMESTAMPS_NORMALIZED`, `PUBLISHED_DEFAULTED`, `EXTERNAL_PREREQUISITE_PLACEHOLDER`.
5. Экспорт: в диалоге экспорта — чекбокс «включать зависимости (prerequisites)».

## 6. Сгенерированные модели

После backend-релиза:

```bash
# перегенерировать orval-модели (см. orval.config.ts)
npm run <orval-скрипт>
```

Проверить, что в `*ImportNodeDto` появились новые поля; иначе TypeScript не пропустит маппинг.

## 7. Тесты и фикстуры

1. Обновить [`course-v4.fixture.json`](../scripts/fixtures/course-v4.fixture.json:1): добавить `requiredTier`, `createdAt`, `author`, `slug/order` узлов, `externalReferences[].slug`, `published` у lesson/card.
2. [`coursebundle-v4.spec.ts`](../src/app/shared/export/formats/json/coursebundle-v4.spec.ts:1): экспорт новых полей; внешние prerequisites с `slug`.
3. [`content-import-adapter.spec.ts`](../src/app/shared/export/formats/json/content-import-adapter.spec.ts:1): маппинг новых полей, `externalPrerequisites`, `preserveTimestamps`, дефолты.
4. [`import.service.spec.ts`](../src/app/shared/export/services/import.service.spec.ts:1): проброс опций в preview/confirm, блокировка при неизвестной паре.
5. Новый round-trip spec: `export → buildContentImportRequest → повторный export` с нормализацией (удалить ID/`exportedAt`).
6. Проверить обратную совместимость: старые файлы без новых полей импортируются с warnings, не падают.

## 8. Обратная совместимость

- Все новые поля — опциональные; `formatVersion` остаётся `4`.
- Старые файлы: `slug` отсутствует → `naturalKey`; `createdAt` отсутствует → `now()` на бэке; `published` отсутствует → дефолт + warning.
- Никаких дефолтов языковой пары на фронте: неизвестная пара — ошибка/подтверждение, не `ru/en`.

## 9. Definition of Done

- [ ] Типы v4 расширены.
- [ ] Экспортёр пишет `requiredTier`, `createdAt`, `visibility`, `author.login`, `slug`, `order`, `published` для всех уровней.
- [ ] `externalReferences` содержат `slug`; работает `includePrerequisites`.
- [ ] Импорт-адаптер передаёт `practiceSettings`, `prerequisiteKeys`, `externalPrerequisites`, `authoringIdea`, `ideaUpdatedAt`, `createdAt`, `visibility`, `preserveTimestamps`.
- [ ] `mapCard` передаёт `createdAt` и `visibility`.
- [ ] UI-опции и вывод warnings реализованы.
- [ ] Модели перегенерированы.
- [ ] Тесты §7 зелёные; round-trip без потерь подтверждён на эталонном файле.

## 10. Порядок работ

1. Дождаться backend-релиза и эталонного экспорта.
2. Перегенерировать модели.
3. Типы → экспортёр → валидатор.
4. Импорт-адаптер → ImportService/UI.
5. Фикстуры и тесты → round-trip проверка.
6. Контрольная выгрузка/загрузка курса `ru → perl` и SQL-сверка.

## 11. Риски

| Риск | Митигация |
| --- | --- |
| Backend назвал поля иначе | синхронизировать имена по OpenAPI до начала работ |
| `naturalKey` и `slug` смешаны в старых файлах | `readSlug` с fallback, тесты на legacy |
| `order` 0/1-based | использовать `node.order`, контрактный тест |
| Потеря внешних prerequisites | `includePrerequisites` + `externalPrerequisites` + warnings |
| Скрытый контент после импорта | явная политика `defaults.published` и отображение warning |
