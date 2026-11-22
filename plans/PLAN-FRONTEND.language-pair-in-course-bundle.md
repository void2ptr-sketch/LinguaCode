# Frontend plan: языковая пара курса в v4-экспорте «Проводника контента»

Область: кнопка `file_download` (JSON v4) в `Проводник контента` → `CourseBundle v4`.
Связанные документы: [PLAN-BACKEND.language-pair-in-course-bundle.md](PLAN-BACKEND.language-pair-in-course-bundle.md) · [CONTENT-EXPLORER.md](../docs/FEATURES/CONTENT-EXPLORER.md) · [LANGUAGE-PAIR.md](../docs/FEATURES/LANGUAGE-PAIR.md) · [COURSE-BUNDLE-V4.md](../docs/FORMATS/COURSE-BUNDLE-V4.md).

## 1. Симптом и root cause

Симптом: любой курс, выгруженный из UI в v4, получает `course.languagePair = { known: "ru", learning: "en" }` — C++, Perl, китайский. «Корректно» только demo-card-kinds, потому что там реальная пара совпадает с дефолтом.

Цепочка (проверено):

1. [`ExportService.fetchAllEntities()`](../src/app/shared/export/services/export.service.ts:243) для корня-курса берёт [`coursesApi.getBundle()`](../src/app/shared/export/services/export.service.ts:243) и кладёт `bundle.courses` в `allEntities.course` ([строка 285](../src/app/shared/export/services/export.service.ts:285)).
2. [`CoursesApiService.getBundle()`](../src/app/entities/course/api/courses-api.service.ts:510) — «сырой» прокси без нормализации. В отличие от [`normalizeCourseData()`](../src/app/entities/course/api/courses-api.service.ts:195) и [`attachLanguagePair()`](../src/app/entities/course/api/courses-api.service.ts:144), которые применяются в `getById`.
3. Бэкенд отдаёт в `CourseExportBundle.courses` схему `Course` с `languagePairId` и без `languagePair` ([`openapi-patched.json`](../src/assets/openapi-patched.json:5177), [`course.ts`](../src/app/shared/api/generated/models/course.ts:16)).
4. [`CourseAdapter`](../src/app/entities/course/export/export.adapter.ts:27) спредит сущность как есть → `languagePair` отсутствует.
5. [`buildCourseNode()`](../src/app/shared/export/formats/json/coursebundle-v4.ts:410) вызывает [`normalizeLanguagePair()`](../src/app/shared/export/formats/json/coursebundle-v4.ts:783), где [`known ?? 'ru'`, `learning ?? 'en'`](../src/app/shared/export/formats/json/coursebundle-v4.ts:785) — молчаливый дефолт.
6. [`stripIdFields`](../src/app/shared/export/formats/json/coursebundle-v4.ts:175) вырезает `languagePairId`, поэтому в файле нет следов реальной пары.

Дополнительно: для корней `program/lesson/scenario/card` пара обычно верная, потому что курс-предок грузится через [`loadCourseAncestor()`](../src/app/shared/export/services/export.service.ts:397) → `getById` → `attachLanguagePair`. То есть дефект локализован в course-root экспорте и в `getBundle`.

### 1.1. Статус бэкенда: закрыт

Бэкенд уже отдаёт пару в бандле, поэтому F1/F3 выполняются сразу, без ожидания:

| Что                                                                | Где в сгенерированных моделях                                                                                                                                  |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Course.languagePair?: { known?, learning? }`                      | [`course.ts`](../src/app/shared/api/generated/models/course.ts:19), [`languagePairRef.ts`](../src/app/shared/api/generated/models/languagePairRef.ts:11)       |
| `GET /courses/{id}/bundle` → `CourseExportResponse` (+ `warnings`) | [`courseExportResponse.ts`](../src/app/shared/api/generated/models/courseExportResponse.ts:17), [`courses.ts`](../src/app/shared/api/generated/courses.ts:455) |
| `CourseExportWarning { code?, courseId? }`                         | [`courseExportWarning.ts`](../src/app/shared/api/generated/models/courseExportWarning.ts:11)                                                                   |
| `CourseImportNodeDto.languagePair?`                                | [`courseImportNodeDto.ts`](../src/app/shared/api/generated/models/courseImportNodeDto.ts:27)                                                                   |

Ограничения, которые остаются на фронте:

- `known`/`learning` в `LanguagePairRef` **опциональны** — частичную пару нельзя «дополнять» дефолтом `ru/en`.
- «Нет пары» описано комментарием как `null`, но в TS-типе нет `| null` — фронт обязан корректно обрабатывать и `null`, и отсутствие поля.
- Код языка в БД может быть `cplus` вместо `cpp` (см. `CODE_MAP` в [`COURSE-BUNDLE-V4.md`](../docs/FORMATS/COURSE-BUNDLE-V4.md:997)) — не нормализовать коды на клиенте, писать как пришло.

## 2. Задачи

### F1. Нормализовать курс в `getBundle()` (ядро фикса)

Файл: [`courses-api.service.ts`](../src/app/entities/course/api/courses-api.service.ts:510).

Бандл по-прежнему приходит в сыром DTO-виде (`courseDescription`, `practiceSettings` строкой, плоские `authoring*`), поэтому одной пары мало — нужна полная нормализация:

- Возвращать новый объект (`{ ...bundle, courses: normalized, warnings }`), не мутировать ответ.
- Для каждого курса применять существующий [`normalizeCourseData()`](../src/app/entities/course/api/courses-api.service.ts:195): он приводит `languagePairId` к числу, вызывает [`attachLanguagePair()`](../src/app/entities/course/api/courses-api.service.ts:144), парсит `practiceSettings`, собирает `authoring`, мапит `courseDescription → description` и `authorId → string`.
- Приоритет пары: `course.languagePair` от бэкенда → резолв по `languagePairId` через `/language-pairs` → ничего (без дефолта).
- Частичную пару (`known` без `learning` или наоборот) считать отсутствующей, а не дополнять `ru/en`; диагностику выдаёт F2.
- Пробросить `warnings` из `CourseExportResponse` (см. F3) в результат, чтобы UI мог показать `COURSE_LANGUAGE_PAIR_MISSING`.

Acceptance: `getBundle()` возвращает курсы с полной парой и восстановленными `description`/`practiceSettings`/`authoring`; `warnings` доступны вызывающему.

### F2. Убрать молчаливый дефолт в v4-трансформере

Файл: [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:783).

- Для узла курса не подставлять `ru/en`: либо взять `course.languagePair`, либо (если есть) резолв по `languagePairId` до вызова трансформера.
- Если пара так и не определена — прерывать экспорт с понятной ошибкой (`ExportService.error()` + `ErrorToastService` уже показывают сообщение): «Не удалось определить языковую пару курса. Проверьте languagePairId курса.»
- Не менять поведение для `card.meta.knownLanguage/learningLanguage` и для legacy v2-импорта: дефолты там остаются.
- Валидатор [`validateCourseBundleV4()`](../src/app/entities/course/utils/course-bundle.utils.ts:368) дополнить проверкой `course.languagePair.known/learning` на непустые строки и на `known !== learning` (сейчас проверяются только ref/scope/meta).

Acceptance: экспорт курса без пары не создаёт файл с `ru/en`; вместо этого пользователь видит ошибку.

### F3. Привести типы к `CourseExportResponse` (бэкенд закрыт)

- [`CourseExportBundle`](../src/app/entities/course/repository/course-catalog.port.ts:20) расширить:
  - `warnings?: readonly { code?: string; courseId?: number }[]`;
  - DTO-форму курса отделить от доменного `Course`: в домене `languagePair` обязателен, в бандле он опционален/`null`. Ввести `CourseExportCourse` (поля `Course` + `languagePair?: LanguagePairRef | null`) и не кастовать сырой ответ в доменный тип.
- Использовать сгенерированные [`CourseExportResponse`](../src/app/shared/api/generated/models/courseExportResponse.ts:17), [`CourseExportWarning`](../src/app/shared/api/generated/models/courseExportWarning.ts:11), [`LanguagePairRef`](../src/app/shared/api/generated/models/languagePairRef.ts:11) вместо ручных дублей.
- Импорт: [`mapCourse()`](../src/app/shared/export/formats/json/content-import-adapter.ts:385) дополнительно передавать `languagePair` (коды) рядом с `languagePairId`, чтобы бэкенд мог сверить пару (`CourseImportNodeDto.languagePair`).
- Mock-хендлер [`CoursesCatalogMockHandler.getBundle()`](../src/app/entities/course/api/mock/courses-catalog.mock.handler.ts:304) — привести к расширенному типу (`warnings` опционально), поведение не менять.
- [`courses-api.generated.ts`](../src/app/entities/course/api/courses-api.generated.ts:180) — проверить использование; если мёртвый код, удалить, иначе синхронизировать тип.

### F4. Починить фильтр языковых пар в дереве (сопутствующий дефект того же экрана)

- [`ContentExplorerStore.createCourseNode()`](../src/app/features/content-explorer/services/content-explorer.store.ts:2007) кладёт в `node.data` объект `CourseIndexEntry` ([строка 2016](../src/app/features/content-explorer/services/content-explorer.store.ts:2016)), а не `Course`.
- [`availablePairKeys`](../src/app/features/content-explorer/components/explorer-tree/explorer-tree.component.ts:84) и [`visibleRoots`](../src/app/features/content-explorer/components/explorer-tree/explorer-tree.component.ts:124) читают `data.languagePair`, которого у `CourseIndexEntry` нет — там `knownLanguage`/`learningLanguage` ([`course-index.types.ts`](../src/app/entities/course/model/course-index.types.ts:18)).
- Итог: [`showLanguageFilter`](../src/app/features/content-explorer/components/explorer-tree/explorer-tree.component.ts:98) всегда `false`.
- Решение: типизированный хелпер `pairKeyOfNode(node)` c fallback `languagePair` → `knownLanguage/learningLanguage`; использовать в обоих computed.

### F5. Тесты

1. [`courses-api.service.spec.ts`](../src/app/entities/course/api/courses-api.service.spec.ts:439): `getBundle` с курсами, у которых только `languagePairId` (в т.ч. строковый), → `languagePair` разрешён из `/language-pairs`; при недоступном справочнике — поле отсутствует, ошибки нет.
   1a. `getBundle` с `languagePair` от бэкенда → значение не перезаписывается; `courseDescription → description`, `practiceSettings` распарсен, `warnings` проброшены.
   1b. `getBundle` с частичной парой (`{ known: 'ru' }`) → пара считается отсутствующей (не `ru/en`).
2. [`coursebundle-v4.spec.ts`](../src/app/shared/export/formats/json/coursebundle-v4.spec.ts:197): course-root v4 из сущности без `languagePair` → ожидаемая ошибка (не `ru/en`).
3. Регресс по реальным парам: `ru→cpp`, `ru→perl`, `ru→zh` попадают в `bundle.course.languagePair`.
4. Round-trip: экспорт → `ImportService.preview()` → `ContentImportRequest.languagePairId` соответствует паре курса (проверить в [`import.service.spec.ts`](../src/app/shared/export/services/import.service.spec.ts:148)).
5. [`explorer-tree` / `content-explorer.store` specs](../src/app/features/content-explorer/components/explorer-tree/explorer-tree.component.spec.ts:26): при двух и более парах фильтр отображается и фильтрует корни.

### F6. Документация

- [`LANGUAGE-PAIR.md`](../docs/FEATURES/LANGUAGE-PAIR.md): правило «в v4 пара курса обязательна, дефолта нет».
- [`COURSE-BUNDLE-V4.md`](../docs/FORMATS/COURSE-BUNDLE-V4.md): источник пары и поведение при отсутствии.
- [`CONTENT-EXPLORER.md`](../docs/FEATURES/CONTENT-EXPLORER.md): экспорт курса сохраняет пару; фильтр пар в дереве.
- [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md): синхронизировать с backend-планом.

### F7. Технический долг (отдельным PR, не блокирует фикс)

- Точечный ремонт оверлея для Perl ([`bindPerlInterviewCourseLanguagePair()`](../src/app/entities/user/overlay/user-content-overlay.repair.ts:68), версия [`perl-interview-ru-perl-v2`](../src/app/entities/user/overlay/user-content-overlay.repair.ts:26)) оставить: он чинит уже испорченные localStorage-данные. После F1/F2 новые данные в нём не нуждаются — добавить комментарий «legacy data repair, not a substitute for export fix».
- [`mergeStoredCourse()`](../src/app/entities/course/utils/course-catalog-state.ts:80) принудительно берёт `languagePair` из default-курса ([строка 88](../src/app/entities/course/utils/course-catalog-state.ts:88)). Проверить, что это не маскирует потерю пары при сохранении оверлея; при необходимости — ревизия в отдельной задаче.

## 3. Порядок выполнения и зависимости

```mermaid
flowchart LR
    F1["F1 normalize getBundle"] --> F2["F2 убрать дефолт в v4"]
    F2 --> F5["F5 тесты"]
    F1 --> F5
    F4["F4 фильтр пар в дереве"] --> F5
    B["Backend: languagePair в bundle"] --> F3["F3 использовать languagePair с бэка"]
    F3 --> F5
    F5 --> F6["F6 документация"]
    F5 --> F7["F7 техдолг отдельным PR"]
```

F1+F2+F4+F5 закрывают баг без ожидания бэкенда. F3 — упрочнение после backend-релиза, порядок выкатки: бэкенд → фронтенд.

## 4. Acceptance criteria

- [ ] Экспорт курса C++ из «Проводника» даёт `course.languagePair = { known: "ru", learning: "cpp" }` (или канонический код из БД, если это `cplus` — фиксируется в тесте как есть).
- [ ] То же для Perl (`ru → perl`) и китайского (`ru → zh`).
- [ ] `course.description`, `practiceSettings` и `authoring` не теряются в course-root экспорте.
- [ ] Курс без пары не экспортируется с `ru/en`: показывается ошибка (или предупреждение бэкенда), файл не скачивается.
- [ ] `warnings` из бандла (например, `COURSE_LANGUAGE_PAIR_MISSING`) доходят до UI экспорта.
- [ ] Импорт выгруженного файла ставит курс в исходную пару (round-trip), в `ContentImportRequest` заполнены `languagePairId` и `languagePair`.
- [ ] `program/lesson/scenario/card`-экспорты не изменили поведение (пара по-прежнему из курса-предка).
- [ ] Фильтр языковых пар в дереве «Проводника» отображается при ≥ 3 парах и корректно фильтрует.
- [ ] Тесты F5 зелёные, линт/типы без ошибок.

## 5. Риски

| Риск                                                   | Митигация                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `/language-pairs` недоступен → пара не резолвится      | явная ошибка экспорта (F2), а не дефолт; после backend-релиза пара приходит в бандле |
| Коды языков в `/language-pairs` не совпадают с бандлом | сверять `knownCode/learningCode`; контрактный тест из backend-плана                  |
| Курсы без `languagePairId` в БД                        | политика из backend-плана (warnings) + ошибка на фронте вместо подстановки           |
| Массовые правки в общем трансформере v4                | менять только ветку курса, не трогать meta карточек и legacy v2                      |
