# Backend tickets: Feedback (обратная связь)

Статус: **REST API реализован на бэкенде; фронтенд интегрирован**. Документ
сохраняется как контракт и чек-лист приёмки для последующих изменений.
Область: создание, редактирование, разбор и закрытие обращений (`Feedback`).
Политика и правила — в [FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md).
Текущая реализация фронтенда — в [FEEDBACK.md](../FEATURES/FEEDBACK.md).

Текущий контракт (Orval): [`src/app/entities/feedback/models/feedback.types.ts`](../../src/app/entities/feedback/models/feedback.types.ts),
[`src/app/entities/feedback/api/feedback.service.ts`](../../src/app/entities/feedback/api/feedback.service.ts),
[`src/app/shared/api/generated/feedback.ts`](../../src/app/shared/api/generated/feedback.ts).

---

## 1. Итоговая оценка готовности

| Блок                                              | Готовность  | Комментарий                                                                   |
| ------------------------------------------------- | ----------- | ----------------------------------------------------------------------------- |
| Создание обращения (`POST /feedback`)             | ⚠️ частично | Нет проверки единственного активного обращения; `APP` использует `entityId=0` |
| Список «мои» (`GET /feedback/my`)                 | ⚠️ частично | Нет фильтров по `entityType` / `entityId` / активному статусу                 |
| Список для автора/админа (`GET /feedback`)        | ⚠️ частично | Нет гарантированной фильтрации по `contentAuthorId` на уровне запроса         |
| Смена статуса (`PATCH /feedback/{id}`)            | ⚠️ частично | Нет проверки допустимых переходов, ролей и разделения обязанностей            |
| Редактирование содержимого                        | ❌ нет      | Нет `PUT/PATCH /feedback/{id}` для полей обращения                            |
| Уточнения в `UNDER_REVIEW`                        | ❌ нет      | Нет API комментариев/уточнений                                                |
| Поиск активного обращения по сущности             | ❌ нет      | Фронтенд вынужден фильтровать кэш последних 50 записей                        |
| Серверная уникальность активного обращения        | ❌ нет      | Нужен частичный уникальный индекс и обработка `409`                           |
| Аудит (`resolvedBy`, `resolvedAt`, `authorReply`) | ✅ есть     | Поля присутствуют в модели                                                    |

---

## 2. Модель данных

Текущая модель `Feedback` (по OpenAPI): `id`, `userId`, `entityType`,
`entityId`, `feedbackType`, `severity`, `description`, `suggestedFix`, `status`,
`resolvedBy`, `resolvedAt`, `contentAuthorId`, `authorReply`, `entityName`,
`createdAt`, `updatedAt`.

> Имя таблицы уточнить по миграциям; в SQL ниже используется `feedback`.
> Стек предполагается Spring Boot + PostgreSQL + Flyway (по признакам в
> контракте: `MultipartFile`, Spring Security, `int64`/`Long`).

### 2.1. Обязательные ограничения БД

```sql
-- Допустимые значения (если ещё не заданы)
ALTER TABLE feedback
  ADD CONSTRAINT feedback_status_chk
    CHECK (status IN ('NEW', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED')),
  ADD CONSTRAINT feedback_type_chk
    CHECK (feedback_type IN ('WRONG_TEXT', 'TOO_DIFFICULT', 'NEEDS_EXAMPLE', 'NEEDS_CODE', 'OTHER')),
  ADD CONSTRAINT feedback_severity_chk
    CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'));

-- Одно активное обращение на сущность у пользователя
CREATE UNIQUE INDEX feedback_active_entity_uniq
  ON feedback (user_id, entity_type, entity_id)
  WHERE status IN ('NEW', 'UNDER_REVIEW')
    AND entity_type <> 'APP';

-- Для APP — одно активное на тип проблемы
CREATE UNIQUE INDEX feedback_active_app_type_uniq
  ON feedback (user_id, entity_type, feedback_type)
  WHERE status IN ('NEW', 'UNDER_REVIEW')
    AND entity_type = 'APP';

-- Ускорить выборки
CREATE INDEX feedback_my_entity_idx
  ON feedback (user_id, entity_type, entity_id, status);
CREATE INDEX feedback_author_status_idx
  ON feedback (content_author_id, status, created_at DESC);
```

### 2.2. Таблица уточнений (для `UNDER_REVIEW`)

```sql
CREATE TABLE feedback_comment (
  id          BIGSERIAL PRIMARY KEY,
  feedback_id BIGINT NOT NULL REFERENCES feedback (id) ON DELETE CASCADE,
  author_id   BIGINT NOT NULL,          -- автор комментария (пользователь)
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX feedback_comment_feedback_idx
  ON feedback_comment (feedback_id, created_at);
```

---

## 3. Изменения REST-контракта

Все ответы сохраняют текущие обёртки `ApiOneResponse<T>` / `ApiListResponse<T>`.
Базовый путь: `/api/v1`.

### 3.1. Поиск активного обращения по сущности (новый)

```http
GET /api/v1/feedback/active?entityType=CARD&entityId=123
```

| Параметр     | Тип    |         Обязательный          | Примечание                                               |
| ------------ | ------ | :---------------------------: | -------------------------------------------------------- |
| `entityType` | string |              ✅               | `CARD`, `SCENARIO`, `LESSON`, `COURSE`, `PROGRAM`, `APP` |
| `entityId`   | int64  | ✅ для контента, ❌ для `APP` | Для `APP` не передаётся                                  |

Ответы:

- `200` + `ApiOneResponse<Feedback>` — найдено активное обращение;
- `204 No Content` — активного обращения нет.

Требования:

- Возвращать только обращения текущего пользователя (`userId` из JWT).
- Активные статусы: `NEW`, `UNDER_REVIEW`.
- Для `APP` искать по `(userId, 'APP', feedbackType)`; без `feedbackType`
  возвращать `400`.

Альтернатива: расширить `GET /feedback/my` параметрами
`entityType`, `entityId`, `active=true`. Допустимо, но отдельный endpoint
проще для виджета.

### 3.2. Редактирование содержимого (новый)

```http
PUT /api/v1/feedback/{id}
Content-Type: application/json
```

`FeedbackUpdateRequest`:

```json
{
  "feedbackType": "WRONG_TEXT",
  "severity": "HIGH",
  "description": "Пиньинь написан с ошибкой",
  "suggestedFix": "nǐ hǎo"
}
```

Требования:

- Только автор обращения (`userId` из JWT).
- Только статус `NEW`. В `UNDER_REVIEW` / `RESOLVED` / `REJECTED` — `409 Conflict`.
- `feedbackType`, `severity`, `description`, `suggestedFix` — optional,
  частичное обновление.
- `status`, `userId`, `contentAuthorId`, `resolvedBy`, `resolvedAt`,
  `createdAt`, `updatedAt` из тела **игнорировать**.
- Обновлять `updated_at` на сервере.
- Валидация полей — см. раздел 6.

### 3.3. Уточнения в `UNDER_REVIEW` (новый)

```http
POST /api/v1/feedback/{id}/comments
Content-Type: application/json
```

`FeedbackCommentCreateRequest`:

```json
{ "body": "Уточнение: ошибка только во втором тоне" }
```

Ответ: `201` + `ApiOneResponse<FeedbackComment>`.

```http
GET /api/v1/feedback/{id}/comments
```

Ответ: `ApiListResponse<FeedbackComment>`, сортировка по `createdAt ASC`.

Требования:

- Комментарий может оставить автор обращения (в любом активном статусе) и
  автор контента / администратор (при разборе).
- Для закрытых обращений (`RESOLVED` / `REJECTED`) — `409 Conflict`.
- `body`: 1..1000 символов, trim, без пустых строк.
- Комментарий не меняет статус и не меняет поля обращения.

### 3.4. Смена статуса и ответ (доработать существующий)

```http
PATCH /api/v1/feedback/{id}
Content-Type: application/json
```

`FeedbackStatusUpdateRequest` (уже есть):

```json
{ "status": "REJECTED", "authorReply": "Это не ошибка: так задумано" }
```

Требования к переходам:

| Из             | В              | Разрешено              |
| -------------- | -------------- | ---------------------- |
| `NEW`          | `UNDER_REVIEW` | автор контента / админ |
| `NEW`          | `RESOLVED`     | автор контента / админ |
| `NEW`          | `REJECTED`     | автор контента / админ |
| `UNDER_REVIEW` | `NEW`          | автор контента / админ |
| `UNDER_REVIEW` | `RESOLVED`     | автор контента / админ |
| `UNDER_REVIEW` | `REJECTED`     | автор контента / админ |
| `RESOLVED`     | любое          | ❌ `409 Conflict`      |
| `REJECTED`     | любое          | ❌ `409 Conflict`      |

Дополнительно:

- `authorReply` **обязателен** при `REJECTED` (иначе `400 Bad Request`).
- При `RESOLVED` / `REJECTED` сервер выставляет `resolvedBy` (ID из JWT) и
  `resolvedAt = now()`.
- При возврате в `NEW` очищать `resolvedBy` / `resolvedAt` (зафиксировать
  поведение; рекомендуется очищать).
- Автор контента может менять статус только обращений по **своему** контенту
  (`content_author_id = currentUserId`).
- Администратор — любых.
- **Разделение обязанностей:** если `feedback.user_id = currentUserId`, то
  автор не может менять статус своего обращения (`403 Forbidden`); админ может.

### 3.5. Список для автора/администратора (доработать)

```http
GET /api/v1/feedback?status=NEW&severity=HIGH&entityType=CARD&page=0&size=20
```

Требования:

- `ROLE_AUTHOR` (без `ROLE_ADMIN`): сервер **обязан** фильтровать по
  `content_author_id = currentUserId`; параметры клиента не должны это обходить.
- `ROLE_ADMIN`: без фильтра по автору, видит всё.
- `ROLE_USER`: `403 Forbidden`.
- Поддержать фильтры `status`, `severity`, `entityType`, пагинацию.
- Сортировка по умолчанию: `created_at DESC` (сначала новые).

### 3.6. Список «мои» (доработать)

```http
GET /api/v1/feedback/my?entityType=CARD&entityId=123&page=0&size=50
```

Требования:

- Всегда фильтровать по `user_id = currentUserId`.
- Поддержать `entityType`, `entityId`, `active=true`.
- Сортировка по умолчанию: `created_at DESC` (последнее обращение первым).

### 3.7. Формат конфликта `409`

Для программной обработки на фронтенде:

```json
{
  "error": "ACTIVE_FEEDBACK_EXISTS",
  "message": "У пользователя уже есть активное обращение по этой сущности",
  "existingFeedbackId": 42
}
```

Для попытки редактирования в недопустимом статусе:

```json
{
  "error": "FEEDBACK_NOT_EDITABLE",
  "message": "Обращение можно редактировать только в статусе NEW",
  "status": "UNDER_REVIEW",
  "currentVersion": 3
}
```

Для устаревшей версии (`PUT /feedback/{id}` с неактуальным `version`):

```json
{
  "error": "STALE_VERSION",
  "message": "Feedback was modified by another request; reload and retry",
  "currentVersion": 3
}
```

Требования к версионированию:

- `version` в `FeedbackUpdateRequest` и `FeedbackStatusUpdateRequest` обязателен.
- Сервер сравнивает присланный `version` с текущим и возвращает `STALE_VERSION`
  при несовпадении; `currentVersion` позволяет клиенту повторить запрос без
  дополнительного `GET`.
- Ответы `FeedbackResponse` (включая list/active) должны содержать `version`,
  иначе клиент не может безопасно выполнить `PUT`.

Для недопустимого перехода:

```json
{
  "error": "INVALID_STATUS_TRANSITION",
  "message": "Переход RESOLVED → NEW запрещён",
  "from": "RESOLVED",
  "to": "NEW"
}
```

---

## 4. Авторизация и проверка прав

Права определяются по JWT (`ROLE_USER`, `ROLE_AUTHOR`, `ROLE_ADMIN`) и
`content_author_id` обращения.

| Действие                            | Проверка на сервере                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| Создать обращение                   | Аутентифицирован; `userId` из JWT                                      |
| Читать своё обращение               | `user_id = currentUserId`                                              |
| Читать обращения по своему контенту | `content_author_id = currentUserId` и роль `ROLE_AUTHOR`/`ROLE_ADMIN`  |
| Читать все обращения                | `ROLE_ADMIN`                                                           |
| Редактировать содержимое            | `user_id = currentUserId` и `status = NEW`                             |
| Добавить уточнение                  | автор обращения или автор контента / админ; статус активный            |
| Менять статус                       | автор контента / админ; `content_author_id = currentUserId` для автора |
| Менять статус своего обращения      | запрещено автору (`403`), разрешено админу                             |
| Управлять справочниками             | `ROLE_ADMIN`                                                           |

`content_author_id` при создании обращения:

- определяется по сущности (`entityType` + `entityId`) на сервере;
- для `APP` — `NULL`;
- клиент не передаёт `contentAuthorId` в теле.

---

## 5. Транзакционность и конкурентные изменения

### 5.1. Создание

- В одной транзакции: вычислить `contentAuthorId`, вставить обращение.
- При нарушении частичного уникального индекса — поймать
  `DataIntegrityViolationException` и вернуть `409` с `existingFeedbackId`.
- Не использовать «проверить и вставить» без индекса — гонка двух вкладок
  создаст дубль.

### 5.2. Обновление

- Рекомендуется оптимистическая блокировка: поле `version` или проверка
  `updated_at` из запроса. При конфликте — `409 Conflict`.
- Изменение статуса и запись `resolvedBy` / `resolvedAt` — в одной транзакции.

### 5.3. Уточнения

- Вставка комментария и проверка статуса — в одной транзакции, чтобы не
  добавить комментарий в уже закрытое обращение.

---

## 6. Валидация

| Поле           | Правило                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| `entityType`   | enum: `CARD`, `SCENARIO`, `LESSON`, `COURSE`, `PROGRAM`, `APP`                            |
| `entityId`     | обязателен для контента; для `APP` — `null`/отсутствует (или `0`, нормализовать в `NULL`) |
| `feedbackType` | enum из справочника                                                                       |
| `severity`     | enum из справочника; если не передан — дефолт по типу (см. ниже)                          |
| `description`  | до 500 символов (как в UI), trim; пустая строка → `NULL`                                  |
| `suggestedFix` | до 500 символов, trim; пустая строка → `NULL`                                             |
| `authorReply`  | до 1000 символов; обязателен при `REJECTED`                                               |
| `comment.body` | 1..1000 символов, trim                                                                    |
| `status`       | enum: `NEW`, `UNDER_REVIEW`, `RESOLVED`, `REJECTED`                                       |

Дефолтная серьёзность по типу (как в UI):

| Тип             | Severity |
| --------------- | -------- |
| `WRONG_TEXT`    | `HIGH`   |
| `TOO_DIFFICULT` | `MEDIUM` |
| `NEEDS_EXAMPLE` | `MEDIUM` |
| `NEEDS_CODE`    | `LOW`    |
| `OTHER`         | `LOW`    |

Коды ошибок:

| Код   | Когда                                                     |
| ----- | --------------------------------------------------------- |
| `400` | невалидные поля, `authorReply` отсутствует при `REJECTED` |
| `401` | нет/просрочен токен                                       |
| `403` | нет прав на действие или чужое обращение                  |
| `404` | обращение не найдено                                      |
| `409` | активное обращение уже есть, недопустимый статус/переход  |

---

## 7. Обновление OpenAPI

Добавить/изменить схемы и операции:

- `GET /feedback/active` — `feedback.getActive`;
- `PUT /feedback/{id}` — `feedback.update`, тело `FeedbackUpdateRequest`;
- `POST /feedback/{id}/comments` — `feedback.addComment`;
- `GET /feedback/{id}/comments` — `feedback.listComments`;
- `FeedbackComment`, `FeedbackCommentCreateRequest`;
- `FeedbackConflictResponse`;
- `FeedbackCreateRequest.entityId` — сделать nullable/optional для `APP`
  (или явно задокументировать `0`);
- `FeedbackStatusUpdateRequest` — задокументировать обязательность
  `authorReply` при `REJECTED`;
- `GET /feedback` — добавить фильтры и пагинацию;
- `GET /feedback/my` — добавить `entityType`, `entityId`, `active`.

После изменения — перегенерировать Orval-клиент (`npm run generate:api`).

---

## 8. Критерии приёмки (тесты бэкенда)

1. **Создание**
   - первое обращение по сущности → `201`, статус `NEW`;
   - второе активное по той же сущности → `409` + `existingFeedbackId`;
   - после `RESOLVED`/`REJECTED` новое обращение → `201`;
   - `APP`: два обращения с разными `feedbackType` → оба `201`;
   - `APP`: второе с тем же `feedbackType` → `409`.
2. **Редактирование**
   - автор меняет поля в `NEW` → `200`, `updatedAt` обновился;
   - редактирование в `UNDER_REVIEW` → `409`;
   - редактирование чужого обращения → `403`;
   - попытка передать `status`/`userId` в теле → поля игнорируются.
3. **Уточнения**
   - автор добавляет комментарий в `UNDER_REVIEW` → `201`;
   - комментарий в `RESOLVED` → `409`;
   - пустой `body` → `400`.
4. **Статусы**
   - автор контента: `NEW → UNDER_REVIEW → RESOLVED` → `200`;
   - `REJECTED` без `authorReply` → `400`;
   - `RESOLVED → NEW` → `409`;
   - автор чужого контента → `403`;
   - автор своего обращения → `403`;
   - админ меняет статус любого обращения → `200`;
   - при закрытии выставлены `resolvedBy` / `resolvedAt`.
5. **Списки**
   - автор видит только обращения по своему контенту;
   - админ видит все;
   - `ROLE_USER` на `/feedback` → `403`;
   - фильтры `status`, `severity`, `entityType` работают;
   - `/feedback/my` всегда ограничен текущим пользователем.
6. **Конкурентность**
   - два параллельных `POST` по одной сущности → один `201`, один `409`.

---

## 9. Порядок внедрения (совместимость)

1. Миграции: check-constraints, частичные уникальные индексы, таблица
   комментариев, индексы выборок.
2. Серверные проверки уникальности и `409` на `POST /feedback`.
3. Новый `GET /feedback/active` (фронтенд может начать использовать сразу).
4. `PUT /feedback/{id}` и правила редактирования.
5. Ужесточение `PATCH /feedback/{id}`: переходы, роли, разделение обязанностей.
6. Комментарии.
7. Обновление OpenAPI и генерация клиента.
8. Только после этого фронтенд переключает виджет с «создать» на «обновить».

Обратная совместимость:

- существующий `POST /feedback` продолжает работать;
- `entityId=0` для `APP` временно принимать и нормализовать в `NULL`;
- новые проверки не должны ломать чтение старых записей.

---

## 10. Что сделать фронтенду после бэкенда

- Добавить в `FeedbackApiService`: `getActive`, `update`, `addComment`,
  `listComments`.
- В `FeedbackWidgetComponent` при инициализации загружать активное обращение
  по сущности (а не полагаться на кэш 50 записей).
- При наличии активного обращения в `NEW` вызывать `update`, иначе `create`.
- В `UNDER_REVIEW` показывать read-only поля и форму уточнения.
- Обрабатывать `409` (`ACTIVE_FEEDBACK_EXISTS`) — открывать существующее
  обращение с пояснением.
- В панели `/tools/feedback` и `/admin/feedback` добавить UI смены статуса
  (сейчас `store.updateStatus` не вызывается ни из одного компонента).

---

## 11. Definition of Done

- Миграции применены, индексы и constraints созданы.
- Все новые/изменённые эндпоинты описаны в OpenAPI и покрыты тестами.
- Серверные проверки уникальности, прав и переходов статусов работают.
- `409` возвращает машиночитаемый код и `existingFeedbackId`.
- Автор видит только свой контент, админ — всё; своё обращение автор не
  разбирает.
- Orval-клиент перегенерирован, фронтенд собирается.
- Документы [FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md) и
  [API-CONTRACT.md](./API-CONTRACT.md) обновлены под фактический контракт.
