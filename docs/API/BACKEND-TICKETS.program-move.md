# Backend ticket: перемещение программы между курсами

Статус: **реализовано на бэкенде; фронтенд интегрирован**.
Endpoint: `PATCH /api/v1/programs/{programId}/move`, тело `ProgramMoveRequest { courseId }`, ответ `ProgramWithLessonsResponse` (тот же DTO, что и `GET /programs/{id}`).
Область: `Проводник контента` → `Редактирование программы` → вкладка `Размещение`.
Связанные документы: [API-CONTRACT.md](API-CONTRACT.md) · [CONTENT-EXPLORER.md](../FEATURES/CONTENT-EXPLORER.md) · [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md) · [BACKEND-TICKETS.lesson-move.md](BACKEND-TICKETS.lesson-move.md).

## 1. Проблема

Ожидаемое поведение вкладки `Размещение` для узла `Программа`:

1. пользователь меняет курс, в котором должна размещаться программа, и нажимает «Сохранить»;
2. узел исчезает в старом курсе и появляется в новом;
3. новый путь сохраняется в БД, поэтому после F5 программа остаётся в новом курсе.

Фактическое поведение:

- пункты 1–2 выполняются: узел в дереве Проводника перемещается;
- пункт 3 не выполняется: после F5 программа возвращается в старый курс.

Причина — не в дереве, а в контракте сохранения: `courseId` не доходит до бэкенда. Дерево перемещается только в клиентском состоянии.

## 2. Root cause

Цепочка вызовов:

1. На вкладке `Размещение` [`ProgramFormComponent.onHierarchyChange()`](../../src/app/features/program-builder/components/program-form/program-form.component.ts:187) обновляет `draft.courseId`. Уровни вкладки объявлены в [`hierarchyLevels`](../../src/app/features/program-builder/components/program-form/program-form.component.ts:122) как `['languagePair', 'course']`.
2. [`ProgramBuilderDialogComponent.saveProgram()`](../../src/app/features/program-builder/components/program-builder-dialog/program-builder-dialog.component.ts:176) закрывает диалог с `{ saved: true, courseId: draft.courseId }`.
3. [`ContentExplorerPageComponent`](../../src/app/pages/content-explorer/content-explorer-page/content-explorer-page.component.ts:242) для узла `program` вызывает [`store.relocateNode(node, { courseId })`](../../src/app/features/content-explorer/services/content-explorer.store.ts:1105). Метод перекладывает узел между `children`, патчит `course.programs` / `course.programIds` и перезагружает данные узла — **но только в памяти**.
4. [`ProgramBuilderStore.updateProgram()`](../../src/app/features/program-builder/services/program-builder.store.ts:219) формирует payload через [`formDraftToProgramUpdatePayload()`](../../src/app/features/program-builder/utils/program-form-draft.utils.ts:112). В [`ProgramWritePayload`](../../src/app/entities/program/repository/program-catalog.port.ts:13) поле `courseId` есть, и в payload оно попадает.
5. [`ProgramsApiService.update()`](../../src/app/entities/program/api/programs-api.service.ts:271) собирает тело `ProgramUpdateRequest` вручную и **не включает `courseId`**. Поле отбрасывается на клиенте.
6. В OpenAPI [`ProgramUpdateRequest`](../../src/assets/openapi.json:4918) не содержит `courseId`. В сгенерированной модели [`ProgramUpdateRequest`](../../src/app/shared/api/generated/models/programUpdateRequest.ts:12) поля тоже нет.
7. Отдельного endpoint для переноса программы нет: в OpenAPI есть только [`PATCH /lessons/{lessonId}/move`](../../src/assets/openapi.json:2030). Для программ аналога нет.
8. После F5 дерево строится из `GET /courses` и `GET /programs/by-course/{courseId}`. В БД `education_programs.course_id` остался прежним, поэтому программа снова отображается в старом курсе.

Дополнительно:

- В mock-режиме [`programsApiMockInterceptor`](../../src/app/entities/program/api/mock/programs-api.mock.interceptor.ts:116) при отсутствии `courseId` подставляет пустую строку, а [`ProgramsCatalogMockHandler.update()`](../../src/app/entities/program/api/mock/programs-catalog.mock.handler.ts:160) записывает её в программу. Это может не «вернуть узел на старое место», а сломать привязку программы к курсу.
- [`API-CONTRACT.md`](API-CONTRACT.md:243) явно фиксирует, что `courseId` в `Update` не передаётся. Это расходится с UI-ожиданием вкладки `Размещение`.

### Почему у урока это работает

Для урока сделан отдельный атомарный перенос:

- [`LessonsApiService.moveLesson()`](../../src/app/entities/lesson/api/lessons-api.service.ts:189) вызывает `PATCH /lessons/{lessonId}/move`;
- [`LessonBuilderStore.updateLesson()`](../../src/app/features/lesson-builder/services/lesson-builder.store.ts:203) сравнивает `previousProgramId` и `draft.programId` и вызывает move только при реальном изменении.

Для программы аналогичный контракт отсутствует.

## 3. Цель

Дать фронтенду атомарную операцию переноса программы в другой курс с сохранением:

- `education_programs.course_id`;
- `education_programs.language_pair_id` — согласованно с целевым курсом;
- порядка программы в старом и новом курсе (`program_order`);
- идентификатора программы — программа не пересоздаётся;
- всех дочерних сущностей: уроков, сценариев и карточек;
- согласованной цепочки `course → program → lesson → scenario → card`.

## 4. Предлагаемый REST-контракт

Рекомендуемый вариант — отдельный endpoint, не меняющий семантику обычного `PUT /programs/{id}`:

```http
PATCH /api/v1/programs/{programId}/move
Content-Type: application/json

{
  "courseId": 10
}
```

### 4.1. Тело запроса

| Поле       | Тип   | Обязательность | Описание          |
| ---------- | ----- | -------------- | ----------------- |
| `courseId` | int64 | required       | ID целевого курса |

`languagePairId` сервер выводит из целевого курса. Клиент не должен передавать его как независимый источник истины.

### 4.2. Ответ

Ответ должен быть тем же DTO, что и `GET /programs/{id}` (`ProgramWithLessons`), чтобы фронтенд мог сразу обновить узел дерева без дополнительного запроса:

```json
{
  "data": {
    "id": 42,
    "title": "Программа 1",
    "courseId": 10,
    "languagePairId": 1,
    "order": 3,
    "lessonIds": [7, 8],
    "lessons": [
      {
        "id": 7,
        "programId": 42,
        "courseId": 10,
        "languagePairId": 1,
        "title": "Урок 1",
        "lessonOrder": 1
      }
    ],
    "updatedAt": "2026-11-22T00:00:00Z"
  }
}
```

## 5. Серверная логика

1. Проверить JWT и права: автор исходного курса и автор целевого курса, либо `ROLE_ADMIN`.
2. Найти программу по `programId`; иначе `404`.
3. Найти целевой курс по `courseId`; иначе `404`.
4. Если `courseId` совпадает с текущим — вернуть программу без изменений, идемпотентно.
5. Обновить `education_programs.course_id` и `education_programs.language_pair_id` из целевого курса.
6. Пересчитать `program_order`:
   - удалить программу из порядка старого курса;
   - добавить в конец целевого курса или сохранить переданный порядок, если он появится в контракте;
   - нормализовать порядок без дыр.
7. Синхронизировать иерархию дочерних сущностей:
   - `education_lessons.course_id` и `language_pair_id` — для всех уроков программы;
   - `education_scenarios.course_id`, `program_id`, `language_pair_id` — для всех сценариев уроков;
   - `education_cards.course_id`, `program_id`, `language_pair_id` — для всех карточек сценариев.
8. Не менять `id` программы, уроков, сценариев и карточек, а также `scenarioIds`, `prerequisiteLessonIds` и результаты обучения.
9. Выполнить операцию в транзакции.
10. Вернуть обновлённую программу с уроками.

### 5.1. Политика переноса между языковыми парами

Нужно явно зафиксировать одно из двух решений:

- **Рекомендуется:** разрешить перенос только в курс с тем же `language_pair_id`; иначе `409 Conflict`. Это безопаснее, потому что содержимое карточек может не соответствовать новой языковой паре.
- **Альтернатива:** разрешить перенос между любыми курсами с каскадным обновлением `language_pair_id` у программы, уроков, сценариев и карточек. Тогда нужна отдельная проверка совместимости контента.

В текущем UI курсы в селекторе отфильтрованы по выбранной языковой паре, поэтому базовый сценарий — перенос внутри одной пары.

## 6. Валидация и коды ошибок

| Код | Ситуация                                                                        |
| --- | ------------------------------------------------------------------------------- |
| 400 | Не передан `courseId` или он не число                                           |
| 401 | Нет валидного JWT                                                               |
| 403 | Пользователь не автор исходного/целевого курса и не администратор               |
| 404 | Программа не найдена                                                            |
| 404 | Целевой курс не найден                                                          |
| 409 | Целевой курс принадлежит другой языковой паре, если перенос между ними запрещён |
| 409 | Нарушение уникальности порядка, если она есть в схеме                           |
| 422 | Целевой курс не проходит бизнес-валидацию                                       |

## 7. Изменения схемы БД

Схема уже содержит нужные колонки, миграции не требуются. Нужно проверить:

- `education_programs.course_id`, `language_pair_id`, `program_order`;
- `education_lessons.course_id`, `language_pair_id`;
- `education_scenarios.course_id`, `program_id`, `lesson_id`, `language_pair_id`;
- `education_cards.course_id`, `program_id`, `lesson_id`, `scenario_id`, `language_pair_id`;
- внешние ключи `course_id → education_courses.id`, `program_id → education_programs.id`;
- каскады и `ON DELETE` при переносе/удалении курса;
- индексы по `course_id`, `program_order`;
- триггеры или серверные расчёты, которые могут перезаписывать `course_id` при обычном update.

## 8. Альтернатива: `courseId` в `PUT /programs/{id}`

Можно добавить опциональное поле `courseId` в `ProgramUpdateRequest`:

```json
{
  "title": "Программа 1",
  "courseId": 10
}
```

Плюсы: меньше изменений на фронтенде, не нужен новый endpoint.

Минусы:

- обычный update начинает выполнять бизнес-операцию переноса со своей валидацией и каскадом;
- сложнее логировать и ограничивать права;
- фронтенд должен вызывать update с `courseId` только при реальном изменении курса;
- смешиваются семантика «редактирование программы» и «перенос программы».

Рекомендация: **отдельный `PATCH /programs/{programId}/move`**, по аналогии с уроком.

## 9. Влияние на фронтенд после реализации

1. Добавить `moveProgram(programId, courseId)` в [`ProgramsApiService`](../../src/app/entities/program/api/programs-api.service.ts:271).
2. В [`ProgramBuilderStore.updateProgram()`](../../src/app/features/program-builder/services/program-builder.store.ts:219) сравнивать `editingProgram()?.courseId` с `draft.courseId` и вызывать move только при изменении.
3. При переносе обновлять `languagePairId` из целевого курса, чтобы обычный update не отправил устаревшую пару.
4. Сохранить возврат `courseId` в [`ProgramBuilderDialogResult`](../../src/app/features/program-builder/components/program-builder-dialog/program-builder-dialog.types.ts:1) — Проводник уже использует его для `relocateNode()`.
5. В [`ContentExplorerStore`](../../src/app/features/content-explorer/services/content-explorer.store.ts:1105) отдельная доработка не нужна: перемещение узла уже реализовано.
6. В mock-слое:
   - добавить обработку `PATCH /programs/{id}/move`;
   - не подставлять `courseId = ''`, если поле отсутствует в update-запросе;
   - сохранять перенос в overlay.
7. Добавить тесты:
   - API service: move-запрос и тело;
   - store: move вызывается только при смене курса;
   - mock: перенос сохраняется после повторного чтения;
   - Проводник: узел остаётся в новом курсе после перезагрузки данных.
8. Обновить [`API-CONTRACT.md`](API-CONTRACT.md), [`CONTENT-EXPLORER.md`](../FEATURES/CONTENT-EXPLORER.md) и [`ARCHITECTURE.content-explorer.md`](../ARCHITECTURE/ARCHITECTURE.content-explorer.md).

## 10. Критерии приёмки

- [x] `PATCH /programs/{programId}/move` реализован и описан в OpenAPI.
- [x] Перенос меняет `education_programs.course_id` и `language_pair_id`.
- [x] Порядок программы в старом и новом курсе остаётся корректным.
- [x] Уроки, сценарии и карточки сохраняют свои ID и согласованную иерархию.
- [ ] Проверены права автора исходного/целевого курса и администратора.
- [x] Идемпотентный повторный перенос в тот же курс не создаёт побочных эффектов.
- [x] Ответ содержит полную обновлённую программу с уроками.
- [ ] После F5 программа отображается в новом курсе — требуется браузерная проверка.
- [x] Фронтенд после сохранения сразу перемещает узел в дереве без перезагрузки страницы.
- [x] Mock-слой не теряет `courseId` и поддерживает перенос.

## 11. Тестовые сценарии

1. Программа переносится в другой курс той же языковой пары.
2. Программа переносится в курс другой языковой пары — поведение соответствует выбранной политике (`409` или каскад).
3. Перенос в тот же курс возвращает программу без изменений.
4. Несуществующая программа — `404`.
5. Несуществующий курс — `404`.
6. Пользователь без прав — `403`.
7. Программа с уроками, сценариями и карточками переносится без потери связей.
8. После переноса `GET /programs/{id}` возвращает новый `courseId`.
9. После переноса `GET /programs/by-course/{oldCourseId}` не содержит программу.
10. После переноса `GET /programs/by-course/{newCourseId}` содержит программу.
11. После F5 дерево Проводника показывает программу в новом курсе.

## 12. Вне рамок задачи

- Перемещение уроков между программами — уже поддерживается `PATCH /lessons/{lessonId}/move`.
- Перемещение сценариев между уроками — уже поддерживается `PUT /scenarios/{id}`.
- Перемещение карточек между сценариями — отдельный контракт `POST/DELETE/PATCH /scenarios/{id}/cards`.
- Массовый перенос программ.
- Изменение структуры результатов обучения.
