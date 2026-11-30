# План: вкладки «Идея …» для Урока / Сценария / Карточки и сквозной контракт `authoringIdea` / `ideaUpdatedAt`

## 1. Цель и границы задачи

Довести механизм авторской идеи до паритета с Курсом и Программой:

- добавить закладки `Идея урока`, `Идея сценария`, `Идея карточки` в соответствующие диалоги Проводника контента;
- провести поля `authoringIdea` и `ideaUpdatedAt` через доменные модели, REST-слой, mock-слой, черновики и CourseBundle;
- обеспечить, чтобы идея не терялась при редактировании, сохранении, экспорте и импорте.

Принятые границы:

- `ideaUpdatedAt` — серверное поле. Клиент его только читает, экспортирует и импортирует; в create/update payload не отправляет.
- Реализация недостающих кнопок экспорта/импорта в диалогах (program, lesson, scenario, card) в текущую задачу не входит.
- Путь сохранения импорта из диалога сущности (overlay / REST / SQL) — отдельная задача.
- SQL/seed-скрипты импорта в БД относятся к задаче импорта и в текущий объём не входят.

## 2. Аудит текущего состояния

Сгенерированные DTO уже содержат поля (`lesson.ts`, `scenario.ts`, `card.ts`, `cardExport.ts`, `lessonExport.ts`, `scenarioExport.ts`), то есть контракт бэкенда готов. Не хватает проброса в прикладном коде.

| Слой | Курс | Программа | Урок | Сценарий | Карточка |
| --- | --- | --- | --- | --- | --- |
| Доменная модель | `authoring.idea` | `authoringIdea` + `ideaUpdatedAt` | нет | нет | нет |
| REST payload | есть | есть | нет | нет | нет |
| Чтение из API | есть | есть | нет | нет | нет |
| Черновик формы | есть | есть | нет | нет | нет |
| Вкладка | `Идея каталога` | `Идея программы` | нет | нет | нет |
| Mock create/update | есть | есть | нет | нет | частично |
| CourseBundle v4 export | `course.authoring` | `program.authoringIdea` | нет | нет | нет |
| CourseBundle v4 import | есть | есть | нет | нет | нет |
| CourseBundle v2/v3 | spread полей | spread полей | заработает после домена | заработает после домена | заработает после домена |

Ключевые точки, где поля сейчас теряются:

- [`lesson-form-draft.utils.ts`](../src/app/features/lesson-builder/utils/lesson-form-draft.utils.ts:13) — черновик и payload без идеи.
- [`lessons-api.service.ts`](../src/app/entities/lesson/api/lessons-api.service.ts:229) — `mapLessonDto` не читает поля.
- [`scenario-card-source.utils.ts`](../src/app/entities/scenario/utils/scenario-card-source.utils.ts:67) — `normalizeScenario` собирает объект вручную и отбрасывает неизвестные поля.
- [`card-backend-adapter.ts`](../src/app/entities/card/model/card-backend-adapter.ts:611) — `toCard` и write-payload не знают о полях.
- [`card-validation.utils.ts`](../src/app/features/card-editor/utils/validation/card-validation.utils.ts:1018) — `normalizeCardDraft` не переносит идею.
- Mock-интерсепторы [`lessons-api.mock.interceptor.ts`](../src/app/entities/lesson/api/mock/lessons-api.mock.interceptor.ts:121), [`scenarios-api.mock.interceptor.ts`](../src/app/entities/scenario/api/mock/scenarios-api.mock.interceptor.ts:180), [`cards-api.mock.interceptor.ts`](../src/app/entities/card/api/mock/cards-api.mock.interceptor.ts:118) собирают payload по белому списку.
- [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:259) — узлы урока и сценария сериализуются явно, узлы карточки — через `omit`, поэтому карточка подхватит поля автоматически после правки домена.

## 3. Целевой поток

```mermaid
flowchart LR
  Tab[Закладка Идея] --> Draft[Черновик формы]
  Draft --> Store[Store]
  Store --> Payload[Write payload authoringIdea]
  Payload --> Api[ApiService]
  Api --> Rest[REST]
  Rest --> Mapper[Mapper DTO]
  Mapper --> Entity[Доменная сущность]
  Entity --> Draft
  Entity --> Export[Export adapter]
  Export --> V4[CourseBundle v4]
  V4 --> Json[JSON файл]
  Json --> ImportV4[Импорт v4]
  ImportV4 --> Entity
```

`ideaUpdatedAt` приходит только из REST или из импортируемого пакета и никуда в write-payload не попадает.

## 4. Пошаговый план

### Фаза 1. Доменные модели и контракты

1. [`lesson.types.ts`](../src/app/entities/course/model/lesson.types.ts:8): добавить `authoringIdea?: string` и `ideaUpdatedAt?: string` (второе — только для чтения).
2. [`scenario.types.ts`](../src/app/entities/scenario/model/scenario.types.ts:10): добавить оба поля в `Scenario` и `LegacyScenario`.
3. [`card.types.ts`](../src/app/entities/card/model/card.types.ts:61): добавить оба поля в `CardBase`.
4. [`lesson-builder.types.ts`](../src/app/features/lesson-builder/types/lesson-builder.types.ts:9): добавить `authoringIdea` в `LessonFormDraft`.
5. [`scenario-builder.types.ts`](../src/app/features/scenario-builder/types/scenario-builder.types.ts:18) и [`scenario-form-draft.utils.ts`](../src/app/features/scenario-builder/utils/scenario-form-draft.utils.ts:9): добавить `authoringIdea` в `ScenarioDraft` и `ScenarioFormDraft`.
6. [`card-draft.types.ts`](../src/app/features/card-editor/types/card-draft.types.ts:340): добавить `authoringIdea?: string` в пересечение `CardDraft`.

### Фаза 2. REST-слой и mock-слой

1. [`lessons-api.service.ts`](../src/app/entities/lesson/api/lessons-api.service.ts:17):
   - `LessonCreatePayload` — `authoringIdea?`;
   - `LessonUpdatePayload` — `authoringIdea?`;
   - `create` и `update` — прокинуть `authoringIdea` в тело при `!== undefined`;
   - `mapLessonDto` — читать `authoringIdea` и `ideaUpdatedAt`.
2. [`scenario-catalog.port.ts`](../src/app/entities/scenario/repository/scenario-catalog.port.ts:14): добавить `authoringIdea` в `ScenarioWritePayload`.
3. [`scenarios-api.service.ts`](../src/app/entities/scenario/api/scenarios-api.service.ts:386): прокинуть `authoringIdea` в `create` и `update`.
4. [`scenario-card-source.utils.ts`](../src/app/entities/scenario/utils/scenario-card-source.utils.ts:67): перенести `authoringIdea` и `ideaUpdatedAt` в `base` внутри `normalizeScenario`.
5. [`card-backend-dto.types.ts`](../src/app/entities/card/model/card-backend-dto.types.ts:54):
   - `BackendCardDto` — оба поля;
   - `BackendCardCreatePayload` — `authoringIdea`;
   - `BackendCardUpdatePayload` — `authoringIdea`.
6. [`card-backend-adapter.ts`](../src/app/entities/card/model/card-backend-adapter.ts:611): читать оба поля в `toCard`, отправлять `authoringIdea` в `toCreatePayload` и `toUpdatePayload`.
7. Mock-слой:
   - [`lessons-api.mock.interceptor.ts`](../src/app/entities/lesson/api/mock/lessons-api.mock.interceptor.ts:121) и [`lessons-catalog.mock.handler.ts`](../src/app/entities/lesson/api/mock/lessons-catalog.mock.handler.ts:93) — читать и сохранять `authoringIdea`, штамповать `ideaUpdatedAt` при изменении идеи;
   - [`scenarios-api.mock.interceptor.ts`](../src/app/entities/scenario/api/mock/scenarios-api.mock.interceptor.ts:180) и [`scenarios-catalog.mock.handler.ts`](../src/app/entities/scenario/api/mock/scenarios-catalog.mock.handler.ts:90) — то же;
   - [`cards-api.mock.interceptor.ts`](../src/app/entities/card/api/mock/cards-api.mock.interceptor.ts:118) — копировать `authoringIdea` из payload в `Card` и штамповать `ideaUpdatedAt`; `CardsCatalogMockHandler` уже хранит объект целиком.

### Фаза 3. Черновики и вкладка «Идея урока»

1. [`lesson-form-draft.utils.ts`](../src/app/features/lesson-builder/utils/lesson-form-draft.utils.ts:13): `emptyLessonFormDraft`, `lessonToFormDraft`, `serializeLessonFormDraft`, `formDraftToLessonCreatePayload`, `formDraftToLessonUpdatePayload`.
2. [`lesson-form.component.html`](../src/app/features/lesson-builder/components/lesson-form/lesson-form.component.html:4): новая вкладка `Идея урока` после «Основное», `app-markdown-field`.
3. [`lesson-form.component.ts`](../src/app/features/lesson-builder/components/lesson-form/lesson-form.component.ts:49): импорт `MarkdownFieldComponent`, метод `updateAuthoringIdea`.
4. SCSS: стили подсказки и поля по образцу program/course form.

### Фаза 4. Черновики и вкладка «Идея сценария»

1. [`scenario-form-draft.utils.ts`](../src/app/features/scenario-builder/utils/scenario-form-draft.utils.ts:30): пустой черновик, `scenarioToFormDraft`, `formDraftToScenarioDraft`.
2. [`scenario-editor-form.component.html`](../src/app/features/scenario-builder/components/scenario-editor-form/scenario-editor-form.component.html:6): вкладка `Идея сценария` с `app-markdown-field`.
3. [`scenario-editor-form.component.ts`](../src/app/features/scenario-builder/components/scenario-editor-form/scenario-editor-form.component.ts:54): импорт и обработчик `updateAuthoringIdea`.
4. [`scenario-builder.store.ts`](../src/app/features/scenario-builder/services/scenario-builder.store.ts:526): прокинуть `authoringIdea` в `normalizeDraft`.

### Фаза 5. Черновики и вкладка «Идея карточки»

1. [`card-form-tabs.component.ts`](../src/app/features/card-editor/components/card-form-tabs/card-form-tabs.component.ts:12): `TabId` + `'idea'`.
2. [`card-form.component.ts`](../src/app/features/card-editor/components/card-form/card-form.component.ts:215): вкладка `Идея карточки`, импорт `MarkdownFieldComponent`, обработчик `updateAuthoringIdea`.
3. [`card-form.component.html`](../src/app/features/card-editor/components/card-form/card-form.component.html:8): `@case ('idea')` с markdown-полем.
4. [`card-draft.utils.ts`](../src/app/features/card-editor/utils/draft/card-draft.utils.ts:225): переносить идею в `cardToDraft`.
5. [`card-validation.utils.ts`](../src/app/features/card-editor/utils/validation/card-validation.utils.ts:1018): переносить идею в итоговый `Card` в диспетчере `normalizeCardDraft`, а не в 13 ветках.

### Фаза 6. CourseBundle v4: экспорт

1. [`course-bundle.types.ts`](../src/app/entities/course/utils/course-bundle.types.ts:381): добавить поля в `CardNodeV4`, `ScenarioNodeV4`, `LessonNodeV4`.
2. [`coursebundle-v4.ts`](../src/app/shared/export/formats/json/coursebundle-v4.ts:259): копировать поля в `buildScenarioNode` и `buildLessonNode`; карточка подхватится через `omit`.
3. Валидатор v4 менять не нужно: он запрещает только ID-подобные ключи, `authoringIdea` и `ideaUpdatedAt` под ограничение не попадают.

### Фаза 7. CourseBundle v4: импорт

1. [`course-bundle-v4-import.ts`](../src/app/entities/course/utils/course-bundle-v4-import.ts:134): перенести поля в `Lesson` и `Scenario`.
2. Карточка — через `buildCard` spread, отдельная правка не нужна.
3. Проверить, что `ideaUpdatedAt` из пакета сохраняется как есть и не перезаписывается текущим временем.

### Фаза 8. CourseBundle v2/v3

1. v2: [`course-bundle.utils.ts`](../src/app/entities/course/utils/course-bundle.utils.ts:38) использует spread сущностей — заработает автоматически после Фазы 1; при необходимости расширить типы v2.
2. v3: [`coursebundle-v3.ts`](../src/app/shared/export/formats/json/coursebundle-v3.ts:305) использует `omit` + cast — тоже заработает автоматически; проверить типами.
3. Убедиться, что legacy-форматы не отбрасывают поля при сериализации.

### Фаза 9. Тесты

1. Урок: `lesson-form-draft.utils.spec.ts`, `lesson-builder.store.spec.ts`, `lessons-api.service.spec.ts`, `lessons-catalog.mock.handler.spec.ts`.
2. Сценарий: `scenario-form-draft.utils.spec.ts`, `scenario-builder.store.spec.ts`, `scenarios-api.service.spec.ts`, `scenarios-catalog.mock.handler.spec.ts`.
3. Карточка: `card-draft.utils.spec.ts`, `card-validation.utils.spec.ts`, `cards-api.service.spec.ts`, `cards-catalog.mock.handler.spec.ts`, `card-form.component.spec.ts`.
4. Bundle: `coursebundle-v4.spec.ts`, `course-bundle-v4-import.spec.ts`.
5. Проверить сценарии: сохранение идеи, очистка идеи пустой строкой, сохранение `ideaUpdatedAt` при импорте, отсутствие `ideaUpdatedAt` в write-payload.

### Фаза 10. Документация

1. [`COURSE-BUNDLE-V4.md`](../docs/FORMATS/COURSE-BUNDLE-V4.md:234) — схемы узлов урока, сценария и карточки.
2. [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md) — поля lesson/scenario/card.
3. [`EXPORT-IMPORT.md`](../docs/FEATURES/EXPORT-IMPORT.md:57) — отметить, что поля идеи входят в round-trip, а кнопки диалогов остаются в прежнем состоянии.
4. Архитектурные документы lesson/scenario/card-editor/program — краткое описание нового поля.

## 5. Решения и риски

1. `ideaUpdatedAt` — серверное поле: клиент его только читает, экспортирует и импортирует. В create/update payload не отправляем. Mock-слой имитирует сервер и штампует время при изменении `authoringIdea`.
2. Очистка идеи: на update отправлять пустую строку при `!== undefined`, иначе значение не очистить.
3. Идея карточки — поле сущности, а не `CardIndexMetaOverride`; в `meta` её не кладём.
4. `normalizeScenario` и mock-интерсепторы собирают объекты по белому списку — это главные места потери полей.
5. `CardBackendAdapter.toCard` имеет fast-path для уже готовых frontend-карточек: для реального бэкенда поля нужно маппить явно.
6. Импорт из Проводника (`ImportService.confirmImport`) пока является заглушкой; фактическая запись идёт через overlay в CourseBuilder. Это не входит в текущую задачу.
