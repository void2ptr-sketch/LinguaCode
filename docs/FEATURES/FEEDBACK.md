# Обратная связь (Feedback)

## Назначение

Пользователь отправляет отзывы о контенте и приложении и видит историю своих
обращений со статусами и ответами автора. Авторы и администраторы видят общий
список отзывов в панели `/tools/feedback` и `/admin/feedback`.

> **Политика работы с обращениями** (роли, зоны ответственности, статусная
> модель и правила редактирования) зафиксирована в
> [FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md).

## Маршруты

| Маршрут           | Компонент                   | Назначение                                         |
| ----------------- | --------------------------- | -------------------------------------------------- |
| `/help/feedback`  | `pages/help-feedback-page/` | История своих фидбэков + кнопка отправки в диалоге |
| `/home/feedback`  | —                           | `redirectTo: '/help/feedback'`                     |
| `/tools/feedback` | `widgets/feedback-panel/`   | Панель автора (`authorGuard`)                      |
| `/admin/feedback` | `widgets/feedback-panel/`   | Панель администратора (`adminGuard`)               |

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
- `FeedbackStore.loadMyFeedbacks(page, size)` — `GET /feedback/my`, кэш последних 50 записей.
- `FeedbackStore.loadAllFeedbacks(...)` — серверная выборка для автора/администратора.
- `FeedbackStore.createFeedback(request)` — создание и обновление кэша.
- `FeedbackStore.updateStatus(id, status, authorReply)` — смена статуса и ответ автора.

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

## Политика (кратко)

- У пользователя может быть только одно **активное** обращение
  (`NEW` / `UNDER_REVIEW`) на сущность.
- Редактировать содержательные поля можно только в `NEW`; в `UNDER_REVIEW`
  допускается уточнение, после `RESOLVED` / `REJECTED` — только новое обращение.
- Автор контента разбирает обращения по своему контенту, администратор — по
  любому; своё обращение автор не разбирает.
- Уникальность и переходы статусов должны проверяться на бэкенде; текущая
  клиентская дедупликация опирается на кэш `myFeedbacks` (последние 50 записей).

Полные правила, матрица прав и RACI — в
[FEEDBACK-POLICY.md](../PRODUCT/FEEDBACK-POLICY.md).

## Тесты

- `feedback-card.component.spec.ts` — рендер полей, ссылка на сущность, общий отзыв, дата решения.
- `feedback-form-dialog.component.spec.ts` — поля формы, валидация, отправка, сброс и отмена.
- `feedback-form-dialog.service.spec.ts` — параметры `MatDialog.open`, результат и защита от повторного открытия.
- `my-feedback-history.component.spec.ts` — загрузка, счётчики (включая нулевые), сортировка, пустое и ошибочное состояния.
- `help-feedback-page.smoke.spec.ts` — кнопка «Оставить обращение», история и открытие формы в диалоге.
- `app.routes.spec.ts` — редирект `/home/feedback` → `/help/feedback`.
- `feedback-panel.smoke.spec.ts` — панели автора и администратора.
