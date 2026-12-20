# План фронтенда: Feedback — ролевой `/help/feedback`, фильтры, разбор, уведомления

> **Статус: контракт бэкенда готов (R1–R7). Реализация не начата.**
> Старт работ — по отдельной команде. Orval уже перегенерирован; ниже план
> приведён в соответствие с фактическими моделями и бэкенд-планом
> [`PLAN-BACKEND.feedback-review-and-filters.md`](./PLAN-BACKEND.feedback-review-and-filters.md:1).

## 0. Сверка с обновлённым бэкенд-планом

Бэкенд-план переведён в статус **IMPLEMENTED (R1–R7)**. Расхождения с первой
редакцией фронтенд-плана и фактические решения:

| Пункт | Было в плане фронта | Факт по контракту |
|---|---|---|
| `version` в `PATCH` | обязателен | **optional** (D9); при передаче проверяется, иначе — JPA `@Version` |
| Настройки уведомлений | `GET/PATCH /users/me/notification-settings` | поле `feedbackResultChannel` в `UserPreferences` через `/users/me/preferences` (D10) |
| Параметр счётчика | `contentAuthorId`/`userId` | `FeedbackCountPendingParams.contentAuthorId?`, учитывается **только у админа** |
| `authorReply` | необязателен везде | обязателен **только для `REJECTED`**, максимум 1000 символов |
| Фильтры `GET /feedback` | статус/серьёзность/тип/сущность + даты/поиск | статус/серьёзность/тип/сущность — **массивы**, плюс `sort`; `from/to/q` — не реализованы (этап 2) |
| `GET /feedback/my` | + фильтры | `status`, `severity`, `feedbackType` — **массивы**, плюс `entityType`/`entityId`/`active` |
| Коды ошибок | 5 кодов | добавлены `SELF_REVIEW_FORBIDDEN` (403), `AUTHOR_REPLY_REQUIRED` (400), `FORBIDDEN_SCOPE` (403); `COMMENT_TOO_LONG` не вводится |
| Закрытое обращение | `FEEDBACK_NOT_EDITABLE` | для комментариев/изменений — `FEEDBACK_CLOSED` |
| Документы | считались обновлёнными | [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:752) и [`FEEDBACK.md`](../docs/FEATURES/FEEDBACK.md:46) в этом репозитории **ещё описывают старый контракт** |

## 1. Предусловия: что уже есть в сгенерированном клиенте

| Что | Где |
|---|---|
| Мульти-фильтры и `sort` для списка | [`feedbackListAllParams.ts`](../src/app/shared/api/generated/models/feedbackListAllParams.ts:12) |
| Мульти-фильтры для «моих» | [`feedbackMyFeedbackParams.ts`](../src/app/shared/api/generated/models/feedbackMyFeedbackParams.ts:12) |
| `contentAuthorId?` для счётчика | [`feedbackCountPendingParams.ts`](../src/app/shared/api/generated/models/feedbackCountPendingParams.ts:8) |
| `authorReply?` (≤1000) и `version?` в `PATCH` | [`feedbackStatusUpdateRequest.ts`](../src/app/shared/api/generated/models/feedbackStatusUpdateRequest.ts:12) |
| `version` в ответе | [`feedback.ts`](../src/app/shared/api/generated/models/feedback.ts:31) |
| Канал уведомлений | [`userPreferences.ts`](../src/app/shared/api/generated/models/userPreferences.ts:31) |
| Методы счётчика и настроек | [`feedback.ts`](../src/app/shared/api/generated/feedback.ts:645), [`user-preferences.ts`](../src/app/shared/api/generated/user-preferences.ts:88) |

## 2. Границы

Входит:

- единая ролевая страница `/help/feedback` со списком, фильтрами и пагинацией;
- inline-блок разбора в карточке (статус + ответ + «Нужны уточнения»);
- лента уточнений и добавление комментария;
- настройка канала уведомлений через `UserPreferences`;
- обработка `409`/`403`/`400` по кодам;
- маршруты, меню, бейдж;
- синхронизация устаревших документов.

Не входит:

- отдельный диалог разбора (второй этап);
- отдельный центр уведомлений;
- серверные правила и миграции;
- поиск по тексту и диапазон дат (этап 2 бэкенда).

## 3. Целевая архитектура

```mermaid
flowchart TD
    Help["/help/feedback — HelpFeedbackPage"] --> Filters[FeedbackFiltersComponent]
    Help --> List[FeedbackListComponent scope-aware]
    List --> Card[FeedbackCardComponent]
    Card --> Review[Блок разбора inline]
    Card --> Thread[Лента уточнений]
    Help --> Dialog[FeedbackFormDialog — создание]
    List --> Store[FeedbackStore]
    Review --> Store
    Thread --> Store
    Store --> Api[FeedbackApiService]
    Profile[Профиль] --> Prefs[UserPreferencesService]
    Prefs --> Store
```

Принципы:

- scope и фильтрация — серверные; клиент передаёт только параметры;
- карточка презентационная, разбор — через output'ы;
- настройки уведомлений — часть `UserPreferences`, отдельного API нет.

## 4. Слой данных

### 4.1. Типы

[`feedback.types.ts`](../src/app/entities/feedback/models/feedback.types.ts:109):

```ts
export type FeedbackListFilters = {
  status?: FeedbackStatus[];
  severity?: FeedbackSeverity[];
  feedbackType?: FeedbackType[];
  entityType?: string;
  entityId?: string | null;
  userId?: number;      // учитывается сервером только у админа
  sort?: string;        // createdAt|updatedAt|severity|status + ,ASC|,DESC
};

export type FeedbackMyFeedbacksParams = {
  pageable: Pageable;
  status?: FeedbackStatus[];
  severity?: FeedbackSeverity[];
  feedbackType?: FeedbackType[];
  entityType?: string;
  entityId?: string | null;
  active?: boolean;
};

export type FeedbackListParams = FeedbackListFilters & { pageable: Pageable };

export type FeedbackNotifyChannel = 'NONE' | 'IN_APP' | 'EMAIL' | 'BOTH';
```

Текущие `FeedbackListParams`/`FeedbackMyFeedbacksParams` — одиночные значения
([`feedback.types.ts`](../src/app/entities/feedback/models/feedback.types.ts:110)),
их нужно заменить массивами. Значения Orval `*Item[]` совпадают с enum'ами —
достаточно привести тип при вызове сервиса.

### 4.2. API-слой

[`feedback.service.ts`](../src/app/entities/feedback/api/feedback.service.ts:118),
[`feedback.port.ts`](../src/app/entities/feedback/api/feedback.port.ts:21):

- `list(params)` — передавать массивы `status`/`severity`/`feedbackType`, `sort`;
- `myFeedbacks(params)` — массивы фильтров;
- `countPending(contentAuthorId?: number)` — сделать параметр **опциональным**;
  роль-зависимую семантику определяет сервер
  ([`feedback.service.ts`](../src/app/entities/feedback/api/feedback.service.ts:302));
- настройки канала — через [`UserPreferencesService`](../src/app/shared/api/generated/user-preferences.ts:82)
  (`userPreferencesGet` / `userPreferencesPatch`), не через `FeedbackApiService`.

### 4.3. Ошибки

[`feedback.errors.ts`](../src/app/entities/feedback/models/feedback.errors.ts:14),
[`feedback.types.ts`](../src/app/entities/feedback/models/feedback.types.ts:145):

- расширить `FeedbackErrorCode`: `SELF_REVIEW_FORBIDDEN`, `FORBIDDEN_SCOPE`,
  `AUTHOR_REPLY_REQUIRED` (сейчас только 5 кодов);
- текущий `toFeedbackConflictError` обрабатывает только `409` — добавить разбор
  `403`/`400` (отдельный `FeedbackForbiddenError`/`FeedbackApiError` или общий
  `FeedbackRequestError` с `status`);
- `FEEDBACK_ERROR_MESSAGES` дополнить русскими сообщениями;
- `readCurrentVersion` уже есть — использовать в `STALE_VERSION`.

### 4.4. Store

[`feedback.store.ts`](../src/app/entities/feedback/models/feedback.store.ts:32):

- состояние фильтров, страницы, сортировки;
- `loadFeedbacks()` выбирает `/feedback/my` или `/feedback` по роли;
- `loadAllFeedbacks` принимает массивы и `sort`;
- `pendingCount` — не вычислять из `myFeedbacks`
  ([`feedback.store.ts`](../src/app/entities/feedback/models/feedback.store.ts:74)),
  а грузить через `countPending()` и хранить в сигнале;
- `updateStatus` меняет контракт: при `409`/`403`/`400` **бросает** типизированную
  ошибку (по образцу `updateFeedback`), а не возвращает `null`
  ([`feedback.store.ts`](../src/app/entities/feedback/models/feedback.store.ts:299));
- кэш комментариев по `feedbackId`;
- настройка канала: `loadNotificationChannel()` / `saveNotificationChannel()`.

### 4.5. Mock-интерцептор

[`feedback.mock.interceptor.ts`](../src/app/entities/feedback/api/mock/feedback.mock.interceptor.ts:346)
нужно привести к новому контракту:

- мульти-значения `status`/`severity`/`feedbackType` (повтор и CSV);
- `sort`, `userId` (только админ), `contentAuthorId` для счётчика;
- `version` в `PATCH`: при передаче проверять и отдавать
  `409 STALE_VERSION` + `currentVersion`;
- коды `SELF_REVIEW_FORBIDDEN`, `AUTHOR_REPLY_REQUIRED`, `FEEDBACK_CLOSED`;
- `authorReply` обязателен только для `REJECTED`, ≤1000;
- комментарии для закрытого обращения → `FEEDBACK_CLOSED`.

## 5. Страница `/help/feedback`

### 5.1. Ролевой режим

| Роль | Заголовок | Источник | Действия разбора |
|---|---|---|---|
| `ROLE_USER` | «Мои обращения» | `/feedback/my` | нет |
| `ROLE_AUTHOR` | «Обращения по моему контенту» | `/feedback` (scope серверный) | есть, кроме своих |
| `ROLE_ADMIN` | «Все обращения» | `/feedback` | есть, включая свои |

### 5.2. Фильтры

MVP: статус (мульти + пресет «Активные»), серьёзность (мульти),
тип обращения (мульти), тип сущности, сортировка, пагинация.

Требования:

- фильтры синхронизируются с query-параметрами; массивы — повтор параметра или CSV;
- изменение фильтра сбрасывает страницу на `0` и вызывает загрузку
  (сейчас в панели фильтры не применяются — [`feedback-panel.component.ts`](../src/app/widgets/feedback-panel/feedback-panel.component.ts:161));
- пустые значения не попадают в URL;
- счётчики статусов считаются по текущей серверной выборке.

Второй этап (после бэкенда): даты `from/to`, поиск `q`, автор `userId` (админ),
конкретная сущность.

### 5.3. Список

- серверная пагинация, без загрузки «всего» на клиент;
- состояния: загрузка, ошибка, пусто, список;
- переиспользовать [`FeedbackCardComponent`](../src/app/entities/feedback/components/feedback-card/feedback-card.component.ts:51);
- `MyFeedbackHistoryComponent` либо получает `scope`, либо заменяется на
  `FeedbackListComponent` с серверной выборкой (решить в F1).

## 6. UX разбора (MVP — без нового диалога)

```mermaid
flowchart LR
    Card[Карточка] --> Actions[Статусные действия]
    Actions -->|UNDER_REVIEW| Reply1[Ответ необязателен]
    Actions -->|RESOLVED| Reply2[Ответ необязателен]
    Actions -->|REJECTED| Reply3[Причина обязательна]
    Actions -->|NEW| Reply4[Что уточнить — желательно]
    Reply1 & Reply2 & Reply3 & Reply4 --> Save[Сохранить]
    Save --> Store --> Patch[PATCH]
    Patch -->|409 STALE_VERSION| Reload[Перезагрузить и повторить]
```

- блок разбора обобщает существующий reject-блок
  ([`feedback-card.component.html`](../src/app/entities/feedback/components/feedback-card/feedback-card.component.html:73));
- `authorReply` — textarea ≤1000, обязательна только для `REJECTED`;
- действие «Нужны уточнения» (`UNDER_REVIEW → NEW`);
- `version` передавать, если известна; если нет — сначала `GET /feedback/{id}`;
- при `STALE_VERSION` — взять `currentVersion` из тела, перезагрузить карточку,
  повторить один раз с тем же черновиком;
- `SELF_REVIEW_FORBIDDEN` → скрыть действия и показать пояснение;
- `AUTHOR_REPLY_REQUIRED` → подсветить поле ответа;
- ошибки не теряют черновик; «Сохраняем…» и подтверждение успеха.

Лента уточнений:

- `GET /feedback/{id}/comments` при раскрытии;
- поле «Добавить комментарий» для владельца, автора и админа;
- закрытое обращение → `FEEDBACK_CLOSED`, поле скрыто;
- после отправки список обновляется.

Второй этап: `MatDialog` «Разобрать обращение» (статус + ответ + лента).

## 7. Уведомления

- настройка в профиле: «Сообщать о результате» — **только `IN_APP` и `NONE`**;
- **решение:** `EMAIL` и `BOTH` в UI **скрыты**, пока бэкенд использует
  логирующий адаптер вместо реальной отправки писем; настройка всё равно
  хранится в `UserPreferences.feedbackResultChannel`, поэтому после включения
  доставки останется вернуть два пункта;
- хранение — `UserPreferences.feedbackResultChannel`
  ([`userPreferences.ts`](../src/app/shared/api/generated/models/userPreferences.ts:31));
- загрузка/сохранение — `userPreferencesGet` / `userPreferencesPatch`
  ([`user-preferences.ts`](../src/app/shared/api/generated/user-preferences.ts:88));
- если в сохранённых настройках уже стоит `EMAIL`/`BOTH` — показывать `IN_APP`
  как выбранное значение и не терять исходное до следующего сохранения;
- ошибка сохранения настройки не блокирует остальной профиль.

## 8. Маршруты, меню, бейдж

- `/help/feedback` — все авторизованные, ролевой режим;
- `/tools/feedback` и `/admin/feedback` — решить: `redirectTo` на
  `/help/feedback` с пресетом фильтров **или** оставить отдельные панели;
  guard'ы сохраняются;
- пункт меню — один «Обратная связь»; бейдж — `countPending()` без аргумента
  (у админа опционально `contentAuthorId`);
- `/home/feedback` остаётся редиректом.

## 9. Синхронизация документации

Бэкенд-план заявляет R7, но в этом репозитории документы отстают:

- [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:752) — «`version` обязателен»
  для `PUT`; нет мульти-фильтров, `sort`, `feedbackResultChannel`,
  `SELF_REVIEW_FORBIDDEN`/`AUTHOR_REPLY_REQUIRED`;
- [`FEEDBACK.md`](../docs/FEATURES/FEEDBACK.md:46) — сигнатуры store без
  массивов, нет раздела про фильтры и `UserPreferences`;
- [`FEEDBACK-POLICY.md`](../docs/PRODUCT/FEEDBACK-POLICY.md:215) — уточнить
  семантику `/count` и необязательность `version`.

Обновить в рамках F6.

## 10. Тесты

- `feedback.store.spec.ts` — фильтры-массивы, пагинация, scope, `updateStatus`
  с `STALE_VERSION`/`SELF_REVIEW_FORBIDDEN`/`AUTHOR_REPLY_REQUIRED`, кэш
  комментариев, `pendingCount` из API.
- `feedback.errors.spec.ts` — разбор `409`/`403`/`400` и `currentVersion`.
- `feedback-filters.component.spec.ts` — мульти-выбор, сброс, URL.
- `feedback-card.component.spec.ts` — «Нужны уточнения», необязательный ответ,
  обязательная причина отклонения, скрытие действий для своего обращения.
- `feedback-comments.component.spec.ts` — загрузка, добавление, `FEEDBACK_CLOSED`.
- `help-feedback-page.smoke.spec.ts` — три роли, фильтры, пагинация.
- `notification-settings.component.spec.ts` — `UserPreferences.feedbackResultChannel`.
- `app.routes.spec.ts` — редиректы.
- Регрессия: вкладки Feedback в билдерах, `feedback-panel.smoke.spec.ts`.

## 11. Критерии приёмки

- `/help/feedback` показывает данные согласно роли; пользователь не видит чужих.
- Фильтры (мульти) применяются сразу и сохраняются в URL.
- Автор/админ меняет статус, пишет ответ и возвращает на уточнение без потери черновика.
- `REJECTED` без ответа — ошибка; `RESOLVED` без ответа — успех.
- `version` передаётся при наличии; `STALE_VERSION` обрабатывается через `currentVersion`.
- `SELF_REVIEW_FORBIDDEN` не показывает сырой текст сервера.
- Лента уточнений доступна владельцу, автору и админу; закрытое — `FEEDBACK_CLOSED`.
- Настройка `feedbackResultChannel` сохраняется через `/users/me/preferences`.
- В настройках доступны только `IN_APP` и `NONE`; `EMAIL`/`BOTH` не показываются.
- Бейдж показывает `NEW + UNDER_REVIEW` в scope роли.
- Документы §9 синхронизированы; существующие панели/вкладки не регрессируют.

## 12. Порядок работ

| Шаг | Содержание | Зависимости |
|---|---|---|
| F1 | Типы (массивы), API-слой, ошибки `403/400`, store, mock | контракт готов |
| F2 | Ролевой `/help/feedback`: фильтры, URL, пагинация | F1 |
| F3 | Inline-разбор: «Нужны уточнения», ответ, конфликты | F1 |
| F4 | Лента уточнений | F1 |
| F5 | Настройка `feedbackResultChannel` в профиле | F1 |
| F6 | Маршруты/меню/бейдж, документация, тесты | F1–F5 |

## 13. Риски и открытые вопросы

| Риск | Митигация |
|---|---|
| Утечка чужих обращений через query | scope только на сервере; клиент не передаёт `contentAuthorId` |
| Большие списки у админа | серверная пагинация и фильтры обязательны |
| `version` не передан → конфликт не детектируется как `STALE_VERSION` | всегда передавать известную `version`, иначе `GET` перед `PATCH` |
| Email в MVP только логируется | решено: `EMAIL`/`BOTH` скрыты в UI до реальной доставки |
| Регрессия вкладок билдеров | контракт `FeedbackListComponent` не менять без нужды |
| Устаревшие документы | включить синхронизацию в F6 |

Открытые вопросы:

1. Редирект `/tools/feedback` и `/admin/feedback` или сохранение панелей?
2. Входит ли лента уточнений в MVP?
3. Заменяем ли `MyFeedbackHistoryComponent` на `FeedbackListComponent`?
4. Нужен ли админу фильтр по автору обращения (`userId`) уже в MVP?
