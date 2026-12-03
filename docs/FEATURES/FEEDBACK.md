# Обратная связь (Feedback)

## Назначение

Пользователь отправляет отзывы о контенте и приложении и видит историю своих
обращений со статусами и ответами автора. Авторы и администраторы видят общий
список отзывов на единой ролевой странице `/help/feedback`; старые адреса
`/tools/feedback` и `/admin/feedback` редиректят туда же.

> **Политика работы с обращениями** (роли, зоны ответственности, статусная
> модель и правила редактирования) зафиксирована в
> [FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md). Недостающие серверные
> эндпоинты и проверки — в
> [BACKEND-TICKETS.feedback.md](../API/BACKEND-TICKETS.feedback.md).

## Маршруты

| Маршрут           | Компонент                   | Назначение                                                |
| ----------------- | --------------------------- | --------------------------------------------------------- |
| `/help/feedback`  | `pages/help-feedback-page/` | Ролевой реестр: свои / по контенту автора / все + фильтры |
| `/home/feedback`  | —                           | `redirectTo: '/help/feedback'`                            |
| `/tools/feedback` | —                           | `redirectTo: '/help/feedback'`, `authorGuard`             |
| `/admin/feedback` | —                           | `redirectTo: '/help/feedback'`, `adminGuard`              |

## Слои

```text
entities/feedback/
├── api/
│   ├── feedback.port.ts               # контракт API
│   ├── feedback.service.ts            # обёртка над Orval-клиентом
│   └── mock/feedback.mock.interceptor.ts
├── models/
│   ├── feedback.types.ts              # Orval-типы + алиасы
│   └── feedback.store.ts              # signal-store: справочники, myFeedbacks, allFeedbacks
├── lib/
│   ├── entity-route.mapper.ts         # buildRoute / getEntityLabel
│   └── feedback-status.ts             # статусы, сортировка, relativeTime
└── components/
    ├── feedback-card/                 # презентационная карточка одного фидбэка
    ├── feedback-form-dialog/          # форма отправки в MatDialog + сервис
    ├── my-feedback-history/           # статус-бар + список моих фидбэков
    ├── feedback-list.component.ts     # общий список (author/admin)
    └── feedback-widget.component.ts   # inline-виджет отправки
```

## Данные

- `FeedbackStore.loadReferences()` — справочники типов, статусов и серьёзности.
- `FeedbackStore.loadMyFeedbacks(page, size, filters?)` — `GET /feedback/my` с
  мульти-фильтрами `status`/`severity`/`feedbackType`.
- `FeedbackStore.loadAllFeedbacks(params)` — серверная выборка для автора/администратора
  (мульти-фильтры, `sort`, пагинация).
- `FeedbackStore` хранит `scope` (`my` | `my-content` | `all`), `filters`, `page`,
  `size`, `sort`, `total`, `currentFeedbacks`; `reload()` перезагружает выборку,
  `resetFilters()` сбрасывает фильтры.
- `FeedbackStore.pendingCount` / `refreshPendingCount()` — `GET /feedback/count`
  в scope роли (для бейджа).
- `FeedbackStore.getActiveFeedback(...)` — `GET /feedback/active`: активное обращение
  пользователя по сущности (`NEW` / `UNDER_REVIEW`).
- `FeedbackStore.getById(id)` — `GET /feedback/{id}`: актуализация версии перед
  сохранением и восстановление после конфликта.
- `FeedbackStore.createFeedback(request)` — создание; на `409` бросает
  `FeedbackConflictError` с `existingFeedbackId` и `code`.
- `FeedbackStore.updateFeedback(id, request)` — `PUT /feedback/{id}`, редактирование
  содержимого в статусе `NEW` (с `version` для оптимистической блокировки).
  На `409` бросает `FeedbackConflictError` с машиночитаемым `code`
  (`STALE_VERSION`, `FEEDBACK_NOT_EDITABLE`, …); прочие ошибки пробрасываются.
- `FeedbackStore.changeStatus(id, status, authorReply?, version?)` — `PATCH` с
  одним авто-повтором при `STALE_VERSION` (через `GET /feedback/{id}`).
- `FeedbackStore.addComment` / `loadComments` и кэш `commentsByFeedback`
  (`commentsFor`, `loadCommentsFor`, `addCommentTo`) — уточнения активных обращений.
- `FeedbackStore.updateStatus(...)` — низкоуровневая смена статуса; при ошибке
  бросает типизированную ошибку с кодом.

## Форма и история на `/help/feedback`

Страница показывает только историю обращений и кнопку **«Оставить обращение»**.
Форма отправки живёт в `FeedbackFormDialogComponent` и открывается в `MatDialog`
через `FeedbackFormDialogService`, поэтому не занимает значительную часть страницы.

`FeedbackFormDialogComponent`:

- поля: тип проблемы, серьёзность (подставляется по умолчанию при выборе типа),
  экран, описание (до 500 символов);
- при успешной отправке закрывается с результатом `{ submitted: true }`;
- при ошибке остаётся открытой, чтобы можно было повторить отправку без потери черновика.

`MyFeedbackHistoryComponent`:

- читает `store.myFeedbacks()`, сортирует через `sortFeedbacks` (NEW → UNDER_REVIEW → RESOLVED → REJECTED, внутри — по severity);
- показывает статус-бар: «Всего» и счётчики по каждому статусу, включая нулевые (`showZeroCounts`, по умолчанию `true`);
- состояния: загрузка, ошибка (`store.error()`), пустое состояние, список карточек;
- после успешной отправки формы список обновляется автоматически, потому что `createFeedback` перезагружает `myFeedbacks`.

`FeedbackCardComponent` отвечает только за отображение одной записи: статус,
ссылка на сущность через `buildRoute`/`getEntityLabel`, тип, серьёзность, текст,
ответ автора, даты создания и решения. Компонент не зависит от store.

## Ролевой реестр и фильтры

`HelpFeedbackPageComponent` определяет режим по роли:

| Роль          | Заголовок                     | Источник                          |
| ------------- | ----------------------------- | --------------------------------- |
| `ROLE_USER`   | «Мои обращения»               | `GET /feedback/my`                |
| `ROLE_AUTHOR` | «Обращения по моему контенту» | `GET /feedback` (scope серверный) |
| `ROLE_ADMIN`  | «Все обращения»               | `GET /feedback`                   |

`FeedbackFiltersComponent` — презентационный компонент мульти-фильтров:
статус (включая пресет «Активные» = `NEW` + `UNDER_REVIEW`), серьёзность,
тип обращения, тип сущности, сортировка. Фильтры и страница синхронизируются
с query-параметрами (`status=NEW,UNDER_REVIEW`, `severity`, `feedbackType`,
`entityType`, `page`, `size`, `sort`), пустые значения в URL не попадают.
Пагинация серверная (`page` / `size` ≤ 100).

## Политика (кратко)

- У пользователя может быть только одно **активное** обращение
  (`NEW` / `UNDER_REVIEW`) на сущность.
- Редактировать содержательные поля можно только в `NEW`; в `UNDER_REVIEW`
  допускается уточнение, после `RESOLVED` / `REJECTED` — только новое обращение.
- Автор контента разбирает обращения по своему контенту, администратор — по
  любому; своё обращение автор не разбирает.
- Уникальность и переходы статусов проверяются на бэкенде; фронтенд
  дополнительно предзаполняет активное обращение и обрабатывает `409`.

Полные правила, матрица прав и RACI — в
[FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md).

## Режимы виджета

`FeedbackWidgetComponent` при инициализации запрашивает активное обращение
(`GET /feedback/active`) и открывает меню в одном из режимов:

| Режим     | Условие                   | Поведение                                              |
| --------- | ------------------------- | ------------------------------------------------------ |
| `create`  | активного обращения нет   | пустая форма, `POST /feedback`                         |
| `edit`    | активное в `NEW`          | предзаполнение, `PUT /feedback/{id}` с `version`       |
| `clarify` | активное в `UNDER_REVIEW` | поля только для чтения, `POST /feedback/{id}/comments` |

Обработка конфликтов и ошибок сохранения:

- при открытии меню версия активного обращения актуализируется
  (`GET /feedback/active`), чтобы не отправлять заведомо устаревшую `version`;
- `STALE_VERSION` — введённый текст сохраняется, виджет запрашивает свежую
  версию (`GET /feedback/{id}`) и повторяет `PUT` один раз; при повторном
  конфликте показывает сообщение и кнопку «Повторить»;
- `FEEDBACK_NOT_EDITABLE` — обращение перезагружается, виджет переходит в режим
  уточнения, текст из описания переносится в поле уточнения;
- `FEEDBACK_CLOSED` — форма возвращается в режим создания нового обращения,
  текст пользователя сохраняется;
- `ACTIVE_FEEDBACK_EXISTS` — виджет переключается на существующее обращение;
- прочие ошибки (сеть, `5xx`) не закрывают меню и не теряют черновик.

Успешное сохранение закрывает меню и показывает snackbar-подтверждение.

## Разбор обращения

`FeedbackCardComponent` показывает inline-блок разбора, если `canReview = true`:

| Статус                  | Действия                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `NEW`                   | «Взять в работу» (`→ UNDER_REVIEW`), «Решить» (`→ RESOLVED`), «Отклонить» (`→ REJECTED`) |
| `UNDER_REVIEW`          | «Решить», «Отклонить», «Нужны уточнения» (`→ NEW`)                                       |
| `RESOLVED` / `REJECTED` | действий нет                                                                             |

- `authorReply` — необязательный ответ (≤1000), обязателен только при `REJECTED`;
- для «Нужны уточнения» тот же текст используется как пояснение «Что нужно уточнить?»;
- `FeedbackCommentsComponent` показывает ленту уточнений и форму добавления
  для `NEW` / `UNDER_REVIEW`; для закрытых обращений форма скрыта;
- `FeedbackListComponent` скрывает действия для собственного обращения автора;
- `FeedbackStore.changeStatus` при `STALE_VERSION` один раз подтягивает актуальную
  версию и повторяет `PATCH`; остальные коды (`SELF_REVIEW_FORBIDDEN`,
  `AUTHOR_REPLY_REQUIRED`, `FEEDBACK_CLOSED`, `INVALID_STATUS_TRANSITION`)
  показываются понятным сообщением.

## Уведомления

Канал уведомлений о результате хранится в `UserPreferences.feedbackResultChannel`
(`NONE | IN_APP | EMAIL | BOTH`) и настраивается на вкладке «Уведомления»
профиля через `PATCH /users/me/preferences`. В UI доступны только `IN_APP` и
`NONE`: email на бэкенде пока реализован логирующим адаптером. Сохранённые
`EMAIL` / `BOTH` отображаются как `IN_APP` и не перезаписываются без действия
пользователя.

## Тесты

- `feedback-card.component.spec.ts` — рендер полей, ссылка на сущность, общий отзыв, дата решения, действия по статусам, «Нужны уточнения», обязательная причина отклонения.
- `feedback-comments.component.spec.ts` — лента уточнений, добавление, disabled при пустом вводе.
- `feedback-filters.component.spec.ts` — мульти-выбор, пресет «Активные», сброс.
- `feedback-form-dialog.component.spec.ts` — поля формы, валидация, отправка, сброс и отмена.
- `feedback-form-dialog.service.spec.ts` — параметры `MatDialog.open`, результат и защита от повторного открытия.
- `feedback-widget.component.spec.ts` — create/edit/clarify режимы, предзаполнение, `409` и комментарии.
- `my-feedback-history.component.spec.ts` — загрузка, счётчики (включая нулевые), сортировка, пустое и ошибочное состояния.
- `help-feedback-page.smoke.spec.ts` — ролевые заголовки, фильтры и открытие формы.
- `app.routes.spec.ts` — редиректы `/home/feedback`, `/tools/feedback`, `/admin/feedback` → `/help/feedback`.
- `feedback-panel.smoke.spec.ts` — редиректы старых панелей на единую страницу.
- `user-notifications-tab.component.spec.ts` — канал уведомлений, только `IN_APP`/`NONE`, маппинг `EMAIL`/`BOTH`.
