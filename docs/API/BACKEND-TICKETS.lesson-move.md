# Backend ticket: перемещение урока между треками

Статус: **реализовано на бэкенде; фронтенд интегрирован**.
Endpoint: `PATCH /api/v1/lessons/{lessonId}/move`, тело `LessonMoveRequest { programId }`, ответ `LessonResponse`.
Область: `Проводник контента` → `Редактирование` → вкладка `Размещение` для узла `Урок`.
Связанные документы: [API-CONTRACT.md](API-CONTRACT.md) · [CONTENT-EXPLORER.md](../FEATURES/CONTENT-EXPLORER.md) · [ARCHITECTURE.content-explorer.md](../ARCHITECTURE/ARCHITECTURE.content-explorer.md).

## 1. Проблема

На вкладке `Размещение` пользователь может выбрать другой курс и трек для урока. Фронтенд сохраняет выбор в форме, но фактическое перемещение урока не происходит:

- [`LessonUpdatePayload`](../../src/app/entities/lesson/api/lessons-api.service.ts:39) не содержит `programId`;
- [`formDraftToLessonUpdatePayload()`](../../src/app/features/lesson-builder/utils/lesson-form-draft.utils.ts:124) сознательно не отправляет `programId`;
- [`LessonUpdateRequest`](../../src/assets/openapi.json:5087) в OpenAPI не содержит `programId`;
- [`CoursesApiService.update()`](../../src/app/entities/course/api/courses-api.service.ts:411) не отправляет вложенные `programs`, поэтому перенести урок через `PUT /courses/{id}` тоже нельзя.

В результате после сохранения урока в дереве Проводника ничего не меняется, а после F5 урок остаётся в старом треке. Это расходится с ожидаемым поведением вкладки `Размещение`.

## 2. Цель

Дать фронтенду атомарную операцию переноса урока в другой трек и, при необходимости, в другой курс с сохранением:

- `education_lessons.program_id`;
- согласованной цепочки `course → program → lesson`;
- порядка урока в целевом треке;
- всех существующих связей урока: `scenarioIds`, `prerequisiteLessonIds`, результаты обучения;
- идентификатора урока — урок не пересоздаётся.

## 3. Предлагаемый REST-контракт

Рекомендуемый вариант — отдельный endpoint, не меняющий семантику обычного `PUT /lessons/{id}`:

```http
PATCH /api/v1/lessons/{lessonId}/move
Content-Type: application/json

{
  "programId": 42
}
```

Альтернатива — добавить опциональное поле `programId` в `LessonUpdateRequest`:

```json
{
  "title": "Урок 1",
  "programId": 42
}
```

Рекомендация: **отдельный `PATCH /lessons/{lessonId}/move`**, потому что:

- обычный update остаётся неизменным и обратно совместимым;
- перемещение — отдельная бизнес-операция с собственной валидацией и пересчётом порядка;
- проще логировать и ограничивать права;
- фронтенд может вызывать move только при реальном изменении трека.

### 3.1. Тело запроса

| Поле        | Тип   | Обязательность | Описание          |
| ----------- | ----- | -------------- | ----------------- |
| `programId` | int64 | required       | ID целевого трека |

`courseId` и `languagePairId` сервер выводит из целевого трека. Клиент не должен передавать их как независимые источники истины.

### 3.2. Ответ

```json
{
  "data": {
    "id": 7,
    "programId": 42,
    "courseId": 10,
    "languagePairId": 1,
    "title": "Урок 1",
    "lessonOrder": 3,
    "scenarioIds": [11, 12],
    "prerequisiteLessonIds": [],
    "published": true,
    "requiredTier": "FREE",
    "updatedAt": "2026-11-22T00:00:00Z"
  }
}
```

Ответ должен быть тем же DTO, что и `GET /lessons/{id}`, чтобы фронтенд мог сразу обновить узел дерева без дополнительного запроса.

## 4. Серверная логика

1. Проверить JWT и права: автор курса или `ROLE_ADMIN`.
2. Найти урок по `lessonId`; иначе `404`.
3. Найти целевой трек по `programId`; иначе `404`.
4. Проверить, что целевой трек принадлежит существующему курсу; иначе `404` или `409`.
5. Если `programId` совпадает с текущим — вернуть урок без изменений, идемпотентно.
6. Обновить `education_lessons.program_id`.
7. Синхронизировать `course_id` и `language_pair_id` урока с целевым треком и курсом.
8. Пересчитать `lesson_order`:
   - удалить урок из порядка старого трека;
   - добавить в конец целевого трека или сохранить переданный порядок, если он появится в контракте;
   - нормализовать порядок без дыр.
9. Не менять `scenarioIds`, `prerequisiteLessonIds`, результаты обучения и ID урока.
10. Если урок был в `prerequisiteLessonIds` других уроков старого трека — политику решить отдельно. Базовый вариант: не трогать, но вернуть warning в ответе или писать в лог.
11. Выполнить операцию в транзакции.
12. Вернуть обновлённый урок.

## 5. Валидация и коды ошибок

| Код | Ситуация                                                                    |
| --- | --------------------------------------------------------------------------- |
| 400 | Не передан `programId` или он не число                                      |
| 401 | Нет валидного JWT                                                           |
| 403 | Пользователь не автор курса и не администратор                              |
| 404 | Урок не найден                                                              |
| 404 | Целевой трек не найден                                                      |
| 409 | Целевой трек принадлежит другому курсу, если перенос между курсами запрещён |
| 409 | Нарушение уникальности порядка, если она есть в схеме                       |
| 422 | Целевой трек не проходит бизнес-валидацию                                   |

Нужно явно зафиксировать, разрешён ли перенос между курсами. Вкладка `Размещение` позволяет выбрать другой курс, поэтому базовое ожидание — **разрешён**, с пересчётом `course_id` и `language_pair_id`.

## 6. Изменения схемы БД

Схема `education_lessons` уже содержит `program_id`, `course_id`, `language_pair_id`, поэтому миграции не требуются. Нужно проверить:

- внешний ключ `program_id → education_programs.id`;
- каскады и `ON DELETE` для переноса/удаления трека;
- индексы по `program_id`, `lesson_order`;
- триггеры или серверные расчёты, которые могут перезаписывать `program_id` при обычном update.

## 7. Влияние на фронтенд после реализации

После появления endpoint нужно:

1. Добавить метод `moveLesson(lessonId, programId)` в [`LessonsApiService`](../../src/app/entities/lesson/api/lessons-api.service.ts:152).
2. В [`LessonBuilderStore.updateLesson()`](../../src/app/features/lesson-builder/services/lesson-builder.store.ts:201) сравнивать исходный и новый `programId` и вызывать move только при изменении.
3. Снять блокировку выбора `course` / `program` в [`LessonFormComponent`](../../src/app/features/lesson-builder/components/lesson-form/lesson-form.component.ts:142).
4. Возвращать `courseId` и `programId` в [`LessonBuilderDialogResult`](../../src/app/features/lesson-builder/components/lesson-builder-dialog/lesson-builder-dialog.types.ts:32).
5. В [`ContentExplorerPageComponent`](../../src/app/pages/content-explorer/content-explorer-page/content-explorer-page.component.ts:221) вызывать `store.relocateNode(node, { courseId, programId })`.
6. В [`ContentExplorerStore`](../../src/app/features/content-explorer/services/content-explorer.store.ts:133) поддержать перемещение узла `lesson` между треками, обновляя `program.lessons` и `program.lessonIds`.
7. Добавить тесты: успешный перенос, перенос в тот же трек, ошибки прав и отсутствия трека, обновление дерева без F5.

## 8. Критерии приёмки

- [ ] `PATCH /lessons/{lessonId}/move` или `programId` в `LessonUpdateRequest` реализован и описан в OpenAPI.
- [ ] Перенос меняет `program_id`, `course_id`, `language_pair_id` урока.
- [ ] Порядок урока в старом и новом треке остаётся корректным.
- [ ] `scenarioIds`, `prerequisiteLessonIds`, результаты обучения и ID урока не меняются.
- [ ] Проверены права автора курса и администратора.
- [ ] Идемпотентный повторный перенос в тот же трек не создаёт побочных эффектов.
- [ ] Ответ содержит полный обновлённый урок.
- [ ] Добавлены интеграционные тесты на успешный перенос и ошибки.
- [ ] После F5 урок отображается в новом треке.
- [ ] Фронтенд после сохранения сразу перемещает узел в дереве без перезагрузки страницы.

## 9. Тестовые сценарии

1. Урок в треке A переносится в трек B того же курса.
2. Урок переносится в трек другого курса, если это разрешено.
3. Перенос в тот же трек возвращает урок без изменений.
4. Несуществующий урок — `404`.
5. Несуществующий трек — `404`.
6. Пользователь без прав — `403`.
7. Урок со сценариями и предпосылками переносится без потери связей.
8. После переноса `GET /lessons/{id}` и `GET /lessons/by-program/{newProgramId}` возвращают урок в новом треке.
9. После переноса `GET /lessons/by-program/{oldProgramId}` не содержит урок.

## 10. Вне рамок задачи

- Перемещение сценариев между уроками — уже поддерживается `PUT /scenarios/{id}`.
- Перемещение карточек между сценариями — отдельный контракт `POST/DELETE/PATCH /scenarios/{id}/cards`.
- Массовый перенос уроков.
- Изменение структуры результатов обучения.
