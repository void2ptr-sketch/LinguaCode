# Frontend plan: lossless CourseBundle v4 — раскладка по файлам

> План для отдельного Angular-репозитория (в текущем workspace фронтенда нет).
> Пути указаны относительно корня фронтенд-проекта; существующий файл-якорь —
> `src/app/shared/export/formats/json/coursebundle-v4.ts`.
> Backend-часть: [`PLAN-BACKEND.lossless-course-bundle.md`](PLAN-BACKEND.lossless-course-bundle.md).

## 1. Границы ответственности

| Слой | Владелец | Что делает |
| --- | --- | --- |
| `CourseExportResponse` (плоские списки DTO) | backend | отдаёт поля сущностей |
| Конверт v4: `formatVersion`, `root`, `key`, `parentKey` | frontend | собирает из плоских списков |
| `externalReferences` | frontend (по умолчанию) | вычисляет внешние prerequisites |
| `order` 0-based в bundle | frontend + backend | frontend не меняет; backend конвертирует для lesson |
| Связывание prerequisites | backend | по `prerequisiteKeys` во втором проходе |
| `published`/`visibility` импорта | backend | черновик/PRIVATE, warnings |
| UI выгрузки/загрузки и показ warnings | frontend | кнопки `file_download`/`file_upload`, диалог |

## 2. Карта файлов (где что будет лежать)

### 2.1. Модели и формат

| Файл | Статус | Ответственность |
| --- | --- | --- |
| `src/app/shared/export/formats/json/coursebundle-v4.types.ts` | новый | интерфейсы `CourseBundleV4`, `BundleCourse`, `BundleProgram`, `BundleLesson`, `BundleScenario`, `BundleCard`, `ExternalReference`, `BundleRoot` |
| `src/app/shared/export/formats/json/coursebundle-v4.ts` | существует | сборка конверта v4, генерация `key`/`parentKey`, версия формата |
| `src/app/shared/export/formats/json/coursebundle-v4.constants.ts` | новый | `COURSE_BUNDLE_VERSION = 4`, допустимые `kind`, `difficulty`, `relation` |
| `src/app/shared/export/formats/json/coursebundle-v4.normalize.ts` | новый | нормализация `order`, `published`, `visibility`, `requiredTier`, `kind`, `difficulty` |
| `src/app/shared/export/formats/json/external-references.ts` | новый | вычисление `externalReferences` по неразрешённым prerequisite ID |
| `src/app/shared/export/formats/json/prerequisite-keys.ts` | новый (этап C) | преобразование numeric prerequisite ID ↔ natural key внутри курса |
| `src/app/shared/export/formats/json/index.ts` | новый | публичный экспорт модуля формата |

### 2.2. API-слой

| Файл | Статус | Ответственность |
| --- | --- | --- |
| `src/app/shared/api/generated/` | перегенерируется | модели из OpenAPI backend (этап A/B) |
| `src/app/shared/api/course-bundle.service.ts` | новый | `GET /courses/{id}/bundle`, `POST /content/import`, `dryRun` |
| `src/app/shared/api/content-import.models.ts` | новый | типы запроса/ответа импорта, `warnings`, `stats` |

### 2.3. UI проводника контента

| Файл | Статус | Ответственность |
| --- | --- | --- |
| `src/app/features/content-explorer/content-explorer.component.ts` | существует | дерево; действия ноды `Курс` |
| `src/app/features/content-explorer/actions/course-export.action.ts` | новый | обработчик `file_download`: получить bundle → собрать v4 → скачать файл |
| `src/app/features/content-explorer/actions/course-import.action.ts` | новый | обработчик `file_upload`: прочитать файл → провалидировать локально → отправить |
| `src/app/features/content-explorer/import/import-dialog.component.ts` | новый | выбор файла, `dryRun`, сводка `warnings`/`stats` |
| `src/app/features/content-explorer/import/import-warnings.component.ts` | новый | таблица warnings: `code`, `path`, `nodeKey`, `message` |
| `src/app/features/content-explorer/import/import-result.model.ts` | новый | UI-модель результата импорта |

### 2.4. Тесты и фикстуры

| Файл | Статус | Ответственность |
| --- | --- | --- |
| `src/app/shared/export/formats/json/coursebundle-v4.spec.ts` | существует/дополнить | сборка конверта, ключи, версия |
| `src/app/shared/export/formats/json/coursebundle-v4.normalize.spec.ts` | новый | нормализация `order`/`published`/`visibility` |
| `src/app/shared/export/formats/json/external-references.spec.ts` | новый | 7 внешних prerequisite-уроков из эталона |
| `src/app/shared/export/formats/json/__fixtures__/course-ru-perl-interview.json` | новый | эталонный файл v4 |
| `src/app/shared/export/formats/json/__fixtures__/course-export-response.json` | новый | ответ backend для сборки конверта |
| `src/app/features/content-explorer/import/import-dialog.component.spec.ts` | новый | отображение warnings, `dryRun` |

## 3. Контракт данных

### 3.1. Что фронтенд обязан отправлять

| Уровень | Поля |
| --- | --- |
| Course | `key`, `title`, `description`, `slug`, `languagePair` (коды), `requiredTier`, `visibility`, `published`, `practiceSettings`, `createdAt`, `updatedAt`, `author.login` |
| Program | `key`, `parentKey`, `title`, `description`, `slug`, `order`, `requiredTier`, `visibility`, `published`, `authoringIdea`, `ideaUpdatedAt`, `createdAt` |
| Lesson | то же + `prerequisiteKeys` (этап C) |
| Scenario | то же + `cardKeys` / `cardSource` |
| Card | `key`, `parentKey`, `scenarioKey`, `title`, `kind`, `difficulty`, `dataJson`, `tags`, `slug`, `requiredTier`, `visibility`, `published`, `authoringIdea`, `ideaUpdatedAt`, `createdAt` |
| Envelope | `formatVersion: 4`, `root`, `author`, `mode: attach`, `dryRun` |

### 3.2. Что фронтенд не отправляет

- числовые `authorId`, `id` сущностей, `languagePairId` (только коды пары);
- `prerequisiteLessonIds` как numeric JSON (только `prerequisiteKeys`);
- `published=true` / `visibility != PRIVATE` без явного решения backend (иначе warning и принудительный черновик).

### 3.3. Обработка ответа импорта

- показывать все `warnings` (`code`, `path`, `nodeKey`);
- при `dryRun` не закрывать диалог и не перезагружать дерево;
- при успехе — инвалидировать кэш дерева и открыть созданный `rootId`;
- при `409`/`422` — показать код ошибки без потери выбранного файла.

## 4. Поток

```mermaid
flowchart LR
    A[Кнопка file_download] --> B[GET courses id bundle]
    B --> C[Сборка конверта v4]
    C --> D[Скачивание JSON]
    E[Кнопка file_upload] --> F[Чтение файла]
    F --> G[Локальная проверка формата]
    G --> H[dryRun POST content import]
    H --> I[Диалог warnings]
    I --> J[Реальный импорт]
    J --> K[Обновление дерева]
```

## 5. Пошаговый план

1. Перегенерировать модели из OpenAPI после этапа A backend.
2. Вынести типы конверта в `coursebundle-v4.types.ts`, не менять поведение.
3. Добавить `coursebundle-v4.normalize.ts` и покрыть тестами.
4. Заполнить в `coursebundle-v4.ts` новые поля (см. §3.1), включая `card.slug`, `lesson.published`, `visibility`, `requiredTier`.
5. Реализовать `external-references.ts` на основе неразрешённых prerequisite ID.
6. Реализовать `course-export.action.ts` и подключить к ноде `Курс` (`file_download`).
7. Реализовать `course-import.action.ts`, `import-dialog.component.ts`, `import-warnings.component.ts` (`file_upload`).
8. Добавить фикстуры и тесты сборки/нормализации.
9. После этапа B backend — прогнать round-trip на эталонном файле.
10. Этап C: `prerequisite-keys.ts` и отправка `prerequisiteKeys`.

## 6. Тесты

1. Сборка v4 из `course-export-response.json` даёт поля из §3.1 без `undefined`.
2. `externalReferences` содержит все 7 внешних prerequisite-уроков с `slug`/`relation`/`fromKey`.
3. Нормализация `order` не меняет значения Program/Scenario/Card и корректно обрабатывает Lesson.
4. `published`/`visibility` не подменяются на `true`/`PUBLIC` на клиенте.
5. Импорт: `dryRun` показывает warnings и не пишет данные.
6. Ошибки `409`/`422` отображаются и не теряют выбранный файл.
7. Round-trip на эталоне: сборка → отправка → повторная сборка эквивалентна по нормализованному представлению.

## 7. Зависимости и порядок

| Шаг | Зависит от |
| --- | --- |
| Генерация моделей | этап A backend (OpenAPI) |
| Заполнение новых полей конверта | этап A backend |
| Отправка `practiceSettings`/`authoringIdea` | этап B backend |
| `prerequisiteKeys` | этап C backend |
| Полный round-trip тест | этапы A + B backend |

До этапа A backend фронтенд не начинает изменения конверта.

## 8. Definition of Done

- [ ] Все типы конверта v4 вынесены в `coursebundle-v4.types.ts`.
- [ ] `coursebundle-v4.ts` заполняет все поля из §3.1.
- [ ] `externalReferences` формируются и покрыты тестами.
- [ ] Кнопки `file_download`/`file_upload` работают на ноде `Курс`.
- [ ] Диалог импорта показывает warnings и поддерживает `dryRun`.
- [ ] Тесты §6 зелёные; эталонный файл проходит round-trip.

## 9. Риски

| Риск | Митигация |
| --- | --- |
| Backend ещё не отдаёт новые поля | feature-flag на отправку новых полей; не блокировать выгрузку |
| Расхождение `order` 0-based/1-based | единая функция нормализации + тест round-trip |
| Клиент «публикует» контент | не отправлять `published=true`; показывать warnings backend |
| Дубли `externalReferences` | дедупликация по `kind + slug + relation` |
| Большой файл тормозит UI | сборка в Web Worker при превышении порога размера |
