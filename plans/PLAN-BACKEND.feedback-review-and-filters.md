# План бэкенда: Feedback — разбор, ролевой реестр, фильтры, уведомления

> **Статус: IMPLEMENTED (R1–R7).**
> Реализованы мульти-фильтры и сортировка списков, роль-зависимый счётчик, `currentVersion`
> и согласованные коды ошибок, `feedbackResultChannel` в `UserPreferences`, события переходов
> и доставка после коммита, OpenAPI-аннотации и синхронизация документов.
> Email-доставка в MVP реализована логирующим адаптером; outbox-таблица для гарантированной
> доставки — следующий шаг. Регенерация Orval выполняется во фронтенд-репозитории и в этот
> план не входит.
>
> Раздел «Остаток» сохранён как историческая трассировка R1–R7.

## 0. Контекст и принятые решения

Фича расширяет существующий Feedback: авторы и администраторы отвечают на обращения и
меняют статусы, страница `/help/feedback` становится ролевым реестром с фильтрами.

| # | Решение | Статус |
|---|---|---|
| D1 | `authorReply` — ответ разбора на любом переходе | реализовано |
| D2 | `authorReply` **обязателен только для `REJECTED`**; для `RESOLVED` не обязателен | реализовано, вопрос закрыт |
| D3 | Переход `UNDER_REVIEW → NEW` («Нужны уточнения») | реализовано |
| D4 | Уведомления in-app и email, канал выбирает пользователь | реализовано; email — логирующий адаптер, outbox — следующий шаг |
| D5 | Scope: `ROLE_USER` — свои, `ROLE_AUTHOR` — по своему контенту, `ROLE_ADMIN` — все | реализовано (списки и `/count`) |
| D6 | Scope определяется на сервере по JWT, не по query-параметру | реализовано |
| D7 | MVP-фильтры: статус, серьёзность, тип обращения, тип сущности | реализовано (multi/CSV + `feedbackType` + `sort`) |
| D8 | Разбор в UI: inline-блок в карточке | вне бэкенда |
| D9 | **`version` в `PATCH` остаётся optional** — обратная совместимость контракта; при передаче проверяется, при `null` защита обеспечивается JPA `@Version` | принято |
| D10 | **Настройки уведомлений хранятся в `UserPreferences` (JSONB `users.preferences`)**, отдельной таблицы `user_profile` не существует и не создаётся | принято |

Текущие документы: [`FEEDBACK-POLICY.md`](../docs/PRODUCT/FEEDBACK-POLICY.md:1),
[`FEEDBACK.md`](../docs/FEATURES/FEEDBACK.md:100),
[`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:1924).

## 1. Фактическое состояние

### 1.1. Уже реализовано

| Возможность | Где |
|---|---|
| Переходы `NEW → UNDER_REVIEW/RESOLVED/REJECTED`, `UNDER_REVIEW → NEW/RESOLVED/REJECTED`, терминальность, запрет identity-переходов | [`FeedbackStatusPolicy.validateTransition()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackStatusPolicy.java:49) |
| `authorReply` обязателен для `REJECTED` | [`FeedbackService.updateStatus()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:335) |
| `resolvedBy`/`resolvedAt` выставляются и очищаются при возврате | [`FeedbackService.updateStatus()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:343) |
| Запрет разбора своего обращения, scope автора/админа | [`requireStatusChangeAccess()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:387) |
| Scope `GET /feedback`: автор — свой контент, админ — всё | [`FeedbackService.listAll()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:236) |
| `version` в ответе и оптимистическая проверка | [`FeedbackService.validateVersion()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:399), [`FeedbackResponse`](../src/main/java/com/linguacode/features/content/feedback/dto/FeedbackResponse.java:1) |
| Комментарии: доступ владелец/автор/админ, только активные, `body` 1..1000 | [`FeedbackCommentService`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackCommentService.java:54), [`FeedbackCommentCreateRequest`](../src/main/java/com/linguacode/features/content/feedback/dto/FeedbackCommentCreateRequest.java:13) |
| Безопасное извлечение userId | [`FeedbackActorContext.from()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackActorContext.java:34) |
| Колонки `content_author_id`, `author_reply`, `entity_name`, `version`, индексы | changelog `083-learning-feedback/006`, `007`, `010`, `012` |
| Unit-тесты переходов, прав, версии, комментариев | [`FeedbackServiceTest`](../src/test/java/com/linguacode/features/content/feedback/FeedbackServiceTest.java:321), [`FeedbackCommentServiceTest`](../src/test/java/com/linguacode/features/content/feedback/FeedbackCommentServiceTest.java:49) |

### 1.2. Остаток

| # | Что было не сделано | Статус |
|---|---|---|
| R1 | Мульти-фильтры `status`/`severity`/`feedbackType`, `sort` whitelist в `GET /feedback` | реализовано |
| R2 | Фильтры `status`/`severity`/`feedbackType` в `GET /feedback/my` | реализовано |
| R3 | Роль-зависимая семантика `GET /feedback/count` | реализовано |
| R4 | `currentVersion` в теле `STALE_VERSION`; коды ошибок §6 | реализовано |
| R5 | Настройка канала уведомлений в `UserPreferences` | реализовано |
| R6 | События переходов статуса и доставка уведомлений | реализовано; email — логирующий адаптер, outbox — следующий шаг |
| R7 | OpenAPI-аннотации параметров и синхронизация `API-CONTRACT.md`/`FEEDBACK.md` | реализовано |

## 2. Границы

Входит:

- мульти-фильтры и сортировка списков, роль-зависимый счётчик;
- `currentVersion` в конфликте версии и согласованные коды ошибок;
- настройка канала уведомлений в `UserPreferences` и события переходов;
- OpenAPI-аннотации и обновление `API-CONTRACT.md`, `FEEDBACK.md`, `FEEDBACK-POLICY.md`;
- индексы под новые фильтры.

Не входит:

- модерация контента и управление пользователями;
- отдельный центр уведомлений с лентой (второй этап);
- удаление обращений;
- регенерация Orval-моделей и conformance-тест фронтенда — другой репозиторий;
- изменение UI (отдельный план фронтенда).

## 3. Статусная модель (реализована)

```mermaid
stateDiagram-v2
    [*] --> NEW: create
    NEW --> NEW: edit owner
    NEW --> UNDER_REVIEW: взять в работу
    NEW --> RESOLVED: решить
    NEW --> REJECTED: отклонить с authorReply
    UNDER_REVIEW --> UNDER_REVIEW: уточнение
    UNDER_REVIEW --> NEW: нужны уточнения
    UNDER_REVIEW --> RESOLVED: решить
    UNDER_REVIEW --> REJECTED: отклонить с authorReply
    RESOLVED --> [*]
    REJECTED --> [*]
```

Правила (действуют в коде):

- `RESOLVED`/`REJECTED` терминальны, дальнейшие изменения → `409 INVALID_STATUS_TRANSITION`;
- при `RESOLVED`/`REJECTED` заполняются `resolvedBy`, `resolvedAt`;
- при возврате в `NEW`/`UNDER_REVIEW` поля очищаются, `authorReply` сохраняется как история;
- `authorReply` при возврате в `NEW` — текст «Что нужно уточнить»;
- владелец не меняет статус; автор контента не разбирает своё обращение.

## 4. Изменения API (остаток)

### 4.1. `PATCH /feedback/{id}` — уже реализовано

Действующее поведение фиксируем как целевое:

- `status` обязателен, `authorReply` обязателен только для `REJECTED` (до 1000 символов);
- `version` **optional**: если передан и не совпал → `409 STALE_VERSION`; если не передан —
  параллельные изменения ловит JPA `@Version`;
- допустимые переходы — только из §3;
- права: `ROLE_AUTHOR` — только свой контент, `ROLE_ADMIN` — любые, своё обращение
  не-админу разбирать нельзя;
- ответ — `FeedbackResponse` с актуальными `version`, `status`, `authorReply`,
  `resolvedBy`, `resolvedAt`, `updatedAt`.

Остаток по `PATCH`: добавить `currentVersion` в `STALE_VERSION` (R4) и уведомление владельцу (R6).

### 4.2. `GET /feedback` — реестр для автора/админа (R1)

Параметры:

| Параметр | Тип | Кому | Примечание |
|---|---|---|---|
| `status` | multi `FeedbackStatus` | все | повторяющийся параметр или CSV |
| `severity` | multi `FeedbackSeverity` | все | |
| `feedbackType` | multi `FeedbackType` | все | новый параметр |
| `entityType` | `String` | все | нормализуется резолвером |
| `entityId` | `Long` | все | |
| `userId` | `Long` | админ | у автора игнорируется |
| `sort` | `String` | все | whitelist: `createdAt`, `updatedAt`, `severity`, `status`; default `createdAt,DESC` |
| `page`, `size` | `int` | все | серверная пагинация, `size` ≤ 100 |
| `from`, `to`, `q` | — | — | этап 2, не входит |

Scope по JWT — без изменений:

- `ROLE_USER` → `403`;
- `ROLE_AUTHOR` → принудительно `contentAuthorId = currentUserId`;
- `ROLE_ADMIN` → без ограничений.

Реализация:

- параметры контроллера — `List<FeedbackStatus> status`, `List<FeedbackSeverity> severity`,
  `List<FeedbackType> feedbackType` (Spring сам поддержит и повтор, и CSV);
- фильтрацию и сортировку перевести на `Specification` (репозиторий дополнить
  `JpaSpecificationExecutor<Feedback>`) либо на JPQL с `IN :statuses` и явными проверками
  на пустой/null список. Предпочтительно `Specification`: убирает конфликт с `ORDER BY`
  в `@Query` и даёт безопасный whitelist сортировки;
- невалидное значение `sort` → `400 VALIDATION_ERROR` с `details[].field = sort`.

Ответ: `ApiListResponse<FeedbackResponse>`; `version`, `contentAuthorId`, `entityName`,
`authorReply`, `updatedAt` уже присутствуют в DTO.

### 4.3. `GET /feedback/my` (R2)

Добавить `status`, `severity`, `feedbackType` (multi) к существующим `entityType`,
`entityId`, `active`. `version` в ответе уже есть. Список всегда ограничен текущим
пользователем.

### 4.4. `GET /feedback/count` (R3)

Считать `NEW + UNDER_REVIEW` по роли:

| Роль | Что считаем | Репозиторий |
|---|---|---|
| `ROLE_USER` | свои обращения (`user_id = currentUserId`) | новый `countPendingByUserId(Long)` |
| `ROLE_AUTHOR` (не админ) | обращения по своему контенту (`content_author_id = currentUserId`) | существующий `countPendingForAuthor(Long)` |
| `ROLE_ADMIN` | все; при переданном `contentAuthorId` — по конкретному автору | `countPendingReview()` / `countPendingForAuthor()` |

Текущий [`countPendingForAuthor()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:214)
для `ROLE_USER` считает `contentAuthorId = currentUserId`, что неверно. Нужна ветка по
`actor.admin()` / `actor.author()` / иначе. Параметр `contentAuthorId` учитывается только
для админа.

### 4.5. Комментарии/уточнения — уже реализовано

`GET/POST /feedback/{id}/comments`: доступ владелец/автор контента/админ, только
`NEW`/`UNDER_REVIEW`, `body` 1..1000, `authorId` из JWT. Остаток: для закрытого обращения
отдавать `409 FEEDBACK_CLOSED` вместо текущего `FEEDBACK_NOT_EDITABLE` (R4).

### 4.6. Настройки уведомлений (R5)

Отдельного `/users/me/notification-settings` и таблицы `user_profile` **не вводим**.
Канал хранится в `UserPreferences` (JSONB `users.preferences`) и доступен через
существующий [`/users/me/preferences`](../src/main/java/com/linguacode/features/user/controller/UserPreferencesController.java:46):

```json
{ "feedbackResultChannel": "BOTH" }
```

- новое поле `feedbackResultChannel` в [`UserPreferences`](../src/main/java/com/linguacode/shared/valueobject/UserPreferences.java:32)
  (enum `NONE | IN_APP | EMAIL | BOTH`, default `IN_APP`);
- добавить в `UserPreferencesUpdateRequest`/`UserPreferencesResponse` и
  [`UserPreferencesMapper`](../src/main/java/com/linguacode/features/user/mapper/UserPreferencesMapper.java:1);
- миграция БД не нужна: JSONB, отсутствующее поле десериализуется в default;
- **стоимость:** `UserPreferences` — record, добавление компонента требует обновить все
  вызовы `new UserPreferences(...)` и десериализатор; проверить компиляцией и тестами.

## 5. Права и scope (действует)

| Действие | Владелец | Автор своего контента | Автор чужого контента | Админ |
|---|:---:|:---:|:---:|:---:|
| Видеть своё обращение | ✅ | ✅ | ✅ | ✅ |
| Видеть обращения по своему контенту | ❌ | ✅ | ❌ | ✅ |
| Видеть все | ❌ | ❌ | ❌ | ✅ |
| Менять статус | ❌ | ✅ | ❌ | ✅ |
| Менять статус своего обращения | ❌ | ❌ | ❌ | ✅ |
| Писать комментарий | ✅ | ✅ | ❌ | ✅ |

Проверки выполняются на сервере; клиентские ограничения — только UX.

## 6. Ошибки (R4)

| Код | HTTP | Сейчас | Цель |
|---|---|---|---|
| `STALE_VERSION` | 409 | есть, без `currentVersion` | добавить `currentVersion` в тело |
| `INVALID_STATUS_TRANSITION` | 409 | есть | без изменений |
| `FEEDBACK_CLOSED` | 409 | `FEEDBACK_NOT_EDITABLE` | новый код для комментариев/изменений закрытого обращения |
| `FEEDBACK_NOT_EDITABLE` | 409 | есть | оставить для редактирования содержимого не в `NEW` |
| `SELF_REVIEW_FORBIDDEN` | 403 | `AUTHORIZATION_DENIED` | отдельный код |
| `FORBIDDEN_SCOPE` | 403 | `AUTHORIZATION_DENIED` | отдельный код для `ROLE_USER` на `GET /feedback` |
| `AUTHOR_REPLY_REQUIRED` | 400 | `VALIDATION_ERROR` | отдельный код |
| `COMMENT_TOO_LONG` | 400 | `VALIDATION_ERROR` | **не вводим**: `@Size` на DTO даёт `VALIDATION_ERROR` с `details[].field = body`; отдельный код не нужен |
| `ACTIVE_FEEDBACK_EXISTS` | 409 | есть | без изменений |

Механизм:

- `FeedbackConflictException`: добавить поле `currentVersion` и фабрику
  `closed(...)`; [`FeedbackConflictResponse`](../src/main/java/com/linguacode/shared/web/FeedbackConflictResponse.java:19)
  дополнить `currentVersion`; [`GlobalExceptionHandler`](../src/main/java/com/linguacode/platform/advice/GlobalExceptionHandler.java:155)
  пробрасывает поле в тело.
- `AuthorizationException`: добавить необязательный `errorCode` (default
  `AUTHORIZATION_DENIED`); [`GlobalExceptionHandler`](../src/main/java/com/linguacode/platform/advice/GlobalExceptionHandler.java:126)
  использует его. Обратная совместимость сохраняется.
- `ValidationException`: аналогично добавить необязательный `errorCode` (default
  `VALIDATION_ERROR`) для `AUTHOR_REPLY_REQUIRED`.
- `FORBIDDEN_SCOPE`: [`listAll()`](../src/main/java/com/linguacode/features/content/feedback/controller/FeedbackController.java:184)
  сейчас закрыт `@PreAuthorize("hasAnyRole('AUTHOR','ADMIN')")`, поэтому до сервиса
  `ROLE_USER` не доходит. Варианты:
  1. снять `@PreAuthorize` с `listAll` и оставить проверку в сервисе (сервис уже бросает
     `AuthorizationException`) — даёт `FORBIDDEN_SCOPE`;
  2. оставить аннотацию и принять `AUTHORIZATION_DENIED`.
  Рекомендация: вариант 1, защита остаётся в сервисе, добавляется тест на `ROLE_USER`.

## 7. База данных

Новые колонки `learning_feedbacks` **не нужны**: `content_author_id`, `author_reply`,
`entity_name`, `version`, `resolved_by`, `resolved_at`, `updated_at` уже есть
(changelog `002`, `006`, `012`). `version` имеет default `0`, менять не нужно.

Нужны только индексы под новые фильтры — новый changelog
`083-learning-feedback/013-add-feedback-filter-indexes.yaml`:

```sql
CREATE INDEX IF NOT EXISTS idx_learning_feedbacks_type
  ON learning_feedbacks (feedback_type);

CREATE INDEX IF NOT EXISTS idx_learning_feedbacks_status_created
  ON learning_feedbacks (status, created_at DESC);
```

Существующие индексы (`status`, `severity`, `status+severity`, `content_author_id`,
`content_author_id+status+created`, `user_id`, `entity_type+entity_id`,
`user_id+entity_type+entity_id+status`) сохраняются. Частичные уникальные индексы активного
обращения не меняются.

Таблица `user_profile` не создаётся: настройки — JSONB `users.preferences`.

## 8. Уведомления (R6)

События: `UNDER_REVIEW`, `NEW` («Нужны уточнения»), `RESOLVED`, `REJECTED`.

| Канал | MVP | Этап 2 |
|---|---|---|
| in-app | статус и `authorReply` видны в истории `/help/feedback` + бейдж `GET /feedback/count` | отдельная таблица `notification` и лента |
| email | доставка после коммита (`AFTER_COMMIT`), шаблон с текстом `authorReply` | настройка типов событий |

Реализация:

- новый доменный event `FeedbackStatusChangedEvent(feedbackId, userId, from, to, authorReply, version, occurredAt)`;
- публикация в [`updateStatus()`](../src/main/java/com/linguacode/features/content/feedback/service/FeedbackService.java:321)
  через существующий [`DomainEventPublisherPort`](../src/main/java/com/linguacode/platform/event/DomainEventPublisherPort.java:1);
- доставка — `@TransactionalEventListener(phase = AFTER_COMMIT)`: выполняется синхронно после
  коммита (в проекте нет `@EnableAsync`/исполнителя, поэтому `@Async` не используется), ошибки
  доставки логируются и не откатывают `PATCH`;
- канал берётся из `UserPreferences.feedbackResultChannel`; `NONE` — не отправлять;
- идемпотентность: ключ `feedbackId:to:occurredAt` в лог/таблицу доставки; ключ
  `(feedbackId, status, version)` **не использовать** — `version` меняется на каждом переходе
  и не идентифицирует повторную доставку;
- для надёжного email при нескольких инстансах — outbox-таблица; в MVP допустима
  at-least-once доставка с логированием.

Почтовая инфраструктура в MVP отсутствует: email-канал реализован логирующим адаптером
(`LoggingFeedbackEmailAdapter`), реальная отправка отложена. Адаптер чтения канала —
`FeedbackNotificationChannelAdapter` (фича `user`). Outbox-таблица для гарантированной доставки
при нескольких инстансах — следующий шаг; текущая доставка at-least-once с логированием ошибок,
не откатывающих `PATCH`.

## 9. OpenAPI и документация (R7)

Обновить:

- `FeedbackController.listAll` — `@Parameter` для мульти-значений и `sort`, описание scope;
- `FeedbackController.myFeedback` — новые фильтры;
- `FeedbackController.countPending` — семантика по ролям;
- `FeedbackStatusUpdateRequest` — `version` optional, `authorReply` required only for `REJECTED`;
- `FeedbackConflictResponse` — `currentVersion`, коды из §6;
- `UserPreferencesResponse`/`UserPreferencesUpdateRequest` — `feedbackResultChannel`;
- [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:1924) — параметры, коды, примеры;
- [`FEEDBACK.md`](../docs/FEATURES/FEEDBACK.md:100) — параметры и настройки;
- [`FEEDBACK-POLICY.md`](../docs/PRODUCT/FEEDBACK-POLICY.md:68) — семантика `/count`,
  `version` optional.

Регенерация Orval и `feedback-port.conformance.spec.ts` — во фронтенд-репозитории,
в этом плане только контракт.

## 10. Тесты и критерии приёмки

- `GET /feedback`: мульти-значения `status`/`severity`/`feedbackType`, CSV и повтор;
  комбинация фильтров; `sort` по whitelist и отклонение неизвестного поля;
  пагинация; автор не может выйти за свой scope.
- `GET /feedback/my`: новые фильтры, `version` в ответе.
- `GET /feedback/count`: `ROLE_USER` — свои, `ROLE_AUTHOR` — по контенту, `ROLE_ADMIN` —
  все и по `contentAuthorId`; значения совпадают со списками.
- `PATCH`: регресс существующих тестов; `version = null` — успех; mismatch —
  `STALE_VERSION` с `currentVersion`; `REJECTED` без `authorReply` —
  `AUTHOR_REPLY_REQUIRED`; своё обращение — `SELF_REVIEW_FORBIDDEN`.
- Комментарии: закрытое обращение — `FEEDBACK_CLOSED`; `body` > 1000 — `400` c
  `details[].field = body`.
- Уведомления: событие создаётся на каждом переходе; `NONE` — не отправляется;
  ошибка доставки не откатывает `PATCH`.
- Регрессия: создание, редактирование `NEW`, активное обращение,
  `409 ACTIVE_FEEDBACK_EXISTS`.

## 11. Порядок работ

```mermaid
flowchart LR
    R1[R1 Мульти-фильтры и sort GET feedback] --> F2[Фронт: ролевой реестр]
    R2[R2 Фильтры GET feedback my] --> F3[Фронт: история]
    R3[R3 Счётчик по ролям] --> F2
    R4[R4 currentVersion и коды ошибок] --> F1[Фронт: разбор]
    R5[R5 Настройки канала в UserPreferences] --> F4[Фронт: настройки]
    R6[R6 События и доставка] --> F4
    R7[R7 OpenAPI и docs] --> F1
    R7 --> F2
```

| Шаг | Содержание | Разблокирует |
|---|---|---|
| R1 | `GET /feedback`: мульти-фильтры, `feedbackType`, `sort` whitelist, индексы | Ролевой реестр и фильтры |
| R2 | `GET /feedback/my`: фильтры статуса/серьёзности/типа | История владельца |
| R3 | `GET /feedback/count`: семантика по ролям | Корректный бейдж |
| R4 | `currentVersion` и коды ошибок §6 | UX разбора и обработка конфликтов |
| R5 | `feedbackResultChannel` в `UserPreferences` | Настройки в профиле |
| R6 | События переходов и доставка после коммита | Уведомления |
| R7 | OpenAPI и синхронизация документов | Старт фронтенда по контракту |

Фронтенд по разбору и реестру может стартовать после **R1 + R3 + R4 + R7**.
Настройки уведомлений — после **R5 + R7**; доставка (**R6**) не блокирует UI.

## 12. Открытые вопросы

1. Вводить ли `FORBIDDEN_SCOPE` через снятие `@PreAuthorize` с `listAll` (вариант 1) или
   оставить `AUTHORIZATION_DENIED` (вариант 2)?
2. Достаточно ли in-app (история + бейдж) в MVP, или email обязателен сразу? Зависит от
   наличия почтовой инфраструктуры.
3. Нужна ли таблица аудита переходов `feedback_history` для метрик политики?
4. Судьба `/tools/feedback` и `/admin/feedback` — влияет на необходимость `userId`-фильтра.
