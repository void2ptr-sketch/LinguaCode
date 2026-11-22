# Backend plan: языковая пара курса в `CourseExportBundle`

Область: `GET /api/v1/courses/{courseId}/bundle` (используется экспортом CourseBundle v4 в «Проводнике контента»).
Связанные документы: [API-CONTRACT.md](../docs/API/API-CONTRACT.md) · [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md) · [LANGUAGE-PAIR.md](../docs/FEATURES/LANGUAGE-PAIR.md) · [PLAN-FRONTEND.language-pair-in-course-bundle.md](PLAN-FRONTEND.language-pair-in-course-bundle.md).

## 1. Проблема

В v4-пакете, выгруженном из UI, у всех курсов `course.languagePair = { known: "ru", learning: "en" }` — включая C++, Perl и китайский. Значение корректно только для demo-card-kinds (там реальная пара `ru → en`).

Причина на стороне контракта:

1. В `CourseExportBundle.courses` используется схема `Course`, а в ней есть только `languagePairId` и нет объекта пары — см. `courses.items → Course` в [openapi-patched.json](../src/assets/openapi-patched.json:5177).
2. Сгенерированная модель [`course.ts`](../src/app/shared/api/generated/models/course.ts:16) содержит `languagePairId?: number` и не содержит `languagePair`.
3. Фронтенд в узле-курсе получает бандл «как есть» и не резолвит `languagePairId` (подробности — в frontend-плане). В результате v4-трансформер молча подставляет дефолт `ru → en`, а `languagePairId` из v4 вырезается как ID-поле.
4. Импорт такого пакета ставит курс в пару `ru → en`, потому что `languagePairId` резолвится из `bundle.course.languagePair`.

Итог: в пакете не остаётся ни одного поля, по которому можно восстановить реальную пару. Бэкенд — единственный источник истины для `education_courses.language_pair_id`, поэтому пара должна приходить уже разрешённой.

## 2. Цель

Отдавать в бандле самодостаточную языковую пару курса в виде кодов, чтобы:

- v4-экспорт не зависел от клиентского резолва `/language-pairs`;
- round-trip «экспорт → импорт» сохранял пару без ручных действий;
- контракт оставался обратно совместимым (старые клиенты игнорируют новое поле).

## 3. Предлагаемое изменение контракта

### 3.1. Схема `CourseExport`

Ввести/расширить схему для элементов `CourseExportBundle.courses`:

```json
{
  "id": 42,
  "title": "Язык C++",
  "courseDescription": "",
  "languagePairId": 7,
  "languagePair": { "known": "ru", "learning": "cpp" },
  "published": true,
  "authorId": 1,
  "updatedAt": "2026-11-22T00:00:00Z",
  "programIds": [10, 11]
}
```

Требования:

| Поле | Тип | Обязательность | Правило |
| --- | --- | --- | --- |
| `languagePairId` | int64 \| null | optional | как сейчас, сохранить для обратной совместимости |
| `languagePair.known` | string | required при `languagePairId != null` | `language_pairs.known_language.code` |
| `languagePair.learning` | string | required при `languagePairId != null` | `language_pairs.learning_language.code` |

Правила заполнения:

1. Значение берётся строго из `education_courses.language_pair_id` → `JOIN language_pairs` (+ `JOIN languages` для кодов).
2. Никаких дефолтов `ru/en` на сервере: если `language_pair_id IS NULL`, поле `languagePair` не отдаётся (`null`/отсутствует), а в ответ добавляется предупреждение (см. п. 3.4).
3. Коды языков должны совпадать с тем, что отдаёт `GET /api/v1/language-pairs` (`knownCode` / `learningCode`), иначе фронтовый резолв и импорт разойдутся.

### 3.2. Согласованность дочерних узлов

`languagePairId` у `ProgramExport`, `LessonExport`, `ScenarioExport`, `CardExport` в бандле должен быть равен паре курса. Если в БД встречается расхождение — это дефект данных: бандл должен отдавать пару курса как канон и логировать расхождение, а не молча транслировать разные пары в одном пакете.

### 3.3. `GET /courses/{id}` (не бандл)

Для симметрии добавить `languagePair {known, learning}` в обычный ответ курса (сейчас фронт резолвит его самостоятельно через `/language-pairs`). Это снимает лишний запрос и убирает класс ошибок «пара не резолвилась». Если изменение признано слишком широким — вынести в отдельный тикет, но контракт бандла обязателен.

### 3.4. Диагностика

Для курса без пары (`language_pair_id IS NULL`) предпочтительно:

- вариант A (строгий): `422 UNPROCESSABLE_ENTITY` с кодом `COURSE_LANGUAGE_PAIR_MISSING` — бандл без пары невалиден для v4;
- вариант B (мягкий): отдать бандл без `languagePair` и добавить в ответ `warnings: [{ code: "COURSE_LANGUAGE_PAIR_MISSING", courseId }]`.

Рекомендуется вариант B, чтобы не ломать чтение «грязных» курсов, при этом фронт обязан трактовать отсутствие пары как ошибку экспорта, а не подставлять дефолт.

## 4. Изменения в OpenAPI и генерации

1. Добавить `CourseExport` (или расширить `Course` для контекста бандла) с полем `languagePair`.
2. Обновить `src/assets/openapi.json` и `src/assets/openapi-patched.json`.
3. Перегенерировать модели (`npm run`-скрипты orval, см. [orval.config.ts](../orval.config.ts)) — появится `courseExport.ts` / обновлённый `course.ts`.
4. Обновить [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md): раздел про bundle и про обязательность пары.
5. Обновить [`COURSE-BUNDLE-V4.md`](../docs/FORMATS/COURSE-BUNDLE-V4.md): `course.languagePair` обязателен и не имеет дефолта.

## 5. Серверная логика

1. В запросе бандла подгружать курс вместе с `language_pairs` и кодами языков одним запросом (избегать N+1 для `courses[]`).
2. Сериализовать `languagePair` из БД, не из запроса.
3. При `language_pair_id IS NULL` — действовать по выбранному варианту из п. 3.4.
4. Для дочерних сущностей бандла отдавать `languagePairId` курса (канон), расхождения логировать.
5. Не менять поведение `POST /api/v1/content/import`: он уже принимает `languagePairId` в `ContentImportRequest`; при импорте проверять, что `languagePairId` соответствует `bundle.course.languagePair`, и возвращать `warning`/`error` при расхождении (`LANGUAGE_PAIR_MISMATCH`).

## 6. Тесты

Обязательные (backend):

1. `GET /courses/{id}/bundle` для курса `ru → cpp` → `courses[0].languagePair = { known: "ru", learning: "cpp" }`.
2. То же для `ru → perl` и `ru → zh`.
3. Курс с `language_pair_id IS NULL` → поведение по п. 3.4 (без дефолта `ru/en`).
4. Контрактный тест: все `programs/lessons/scenarios/cards` бандла имеют `languagePairId` курса.
5. Регресс импорта: `ContentImportRequest`, собранный из бандла, содержит `languagePairId`, равный паре курса; при подмене пары в файле — `LANGUAGE_PAIR_MISMATCH`.

## 7. Обратная совместимость

- Новое поле аддитивно: старые сборки фронтенда его игнорируют.
- `languagePairId` остаётся в ответе, поэтому существующие потребители бандла не ломаются.
- Порядок выкатки: бэкенд → фронтенд (фронт использует `languagePair` при наличии и падает на резолв по `languagePairId` при отсутствии).

## 8. Definition of Done

- [ ] `CourseExportBundle.courses[].languagePair` описан в OpenAPI и отдаётся из БД.
- [ ] Модели перегенерированы, `API-CONTRACT.md` и `COURSE-BUNDLE-V4.md` обновлены.
- [ ] Ни одного серверного дефолта `ru/en`.
- [ ] Тесты п. 6 зелёные, включая cpp/perl/zh.
- [ ] Импорт возвращает `LANGUAGE_PAIR_MISMATCH` при расхождении пары в файле и в запросе.

## 9. Риски

| Риск | Митигация |
| --- | --- |
| Расхождение кодов языков между бандлом и `/language-pairs` | брать коды из той же таблицы `languages`, контрактный тест на совпадение |
| Дорогой JOIN на больших бандлах | один запрос на курс, предзагрузка справочника пар в память |
| «Грязные» курсы без пары ломают экспорт | вариант B из п. 3.4 + явная ошибка на фронте вместо дефолта |
| Фронт уже выкачен и ждёт `languagePairId` | поле сохранено, резолв остаётся как fallback до релиза фронта |
