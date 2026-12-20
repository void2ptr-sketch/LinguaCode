# План рефакторинга: история своих фидбэков на `/help/feedback`

## 1. Цель

Сделать так, чтобы страница `/help/feedback` содержала не только форму отправки,
но и **историю своих обращений**:

- список фидбэков: сущность, тип, текст, статус, дата, ответ автора;
- статус-бар со счётчиками по статусам `NEW`, `UNDER_REVIEW`, `RESOLVED` (+ `REJECTED`).

При этом не дублировать разметку и логику, которые уже есть в
`home-feedback-page` и `feedback-list`.

## 2. Текущее состояние

| Что                     | Где                                                                                                            | Комментарий                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Форма отправки          | [`help-feedback-page.component.html`](../src/app/pages/help-feedback-page/help-feedback-page.component.html:1) | Только форма: тип, серьёзность, экран, описание                     |
| История + статус-бар    | [`home-feedback-page.component.html`](../src/app/pages/home-feedback-page/home-feedback-page.component.html:3) | Полная реализация, но доступна только на `/home/feedback`           |
| Переиспользуемый список | [`feedback-list.component.ts`](../src/app/entities/feedback/components/feedback-list.component.ts:58)          | Читает `store.allFeedbacks` — это авторская/админская выборка       |
| Store                   | [`feedback.store.ts`](../src/app/entities/feedback/models/feedback.store.ts:141)                               | `loadMyFeedbacks` — мои обращения, `loadAllFeedbacks` — все         |
| Роут `/home/feedback`   | [`app.routes.ts`](../src/app/app/app.routes.ts:69)                                                             | Lazy `HomeFeedbackPageComponent`, child of `/home`                  |
| Роут `/help/feedback`   | [`app.routes.ts`](../src/app/app/app.routes.ts:179)                                                            | Lazy `HelpFeedbackPageComponent`, без guard                         |
| Вкладка на `/home`      | [`home-page.component.ts`](../src/app/pages/home/home-page/home-page.component.ts:26)                          | Вкладки «Обратная связь» **нет**                                    |
| Smoke `/home/feedback`  | [`home-feedback-page.smoke.spec.ts`](../src/app/app/home-feedback-page.smoke.spec.ts:108)                      | Ищет текст «Обратная связь», которого страница не рендерит → падает |
| Smoke `/help/feedback`  | [`help-feedback-page.smoke.spec.ts`](../src/app/app/help-feedback-page.smoke.spec.ts:95)                       | Проверяет только форму                                              |

Проблемы текущего состояния:

1. История фидбэков изолирована на `/home/feedback`, куда нельзя попасть из UI `/home`.
2. Разметка карточки фидбэка продублирована в `home-feedback-page` и `feedback-list`.
3. `FeedbackListComponent` нельзя переиспользовать для «моих» фидбэков: он завязан на `allFeedbacks`.
4. Smoke-тест `/home/feedback` заведомо красный.

## 3. Ключевое решение

Рекомендуется вариант **«вынести переиспользуемые компоненты»**:

```mermaid
flowchart TD
  Store[FeedbackStore] --> My["MyFeedbackHistoryComponent"]
  My --> Bar["Status bar inline"]
  My --> Card["FeedbackCardComponent presentational"]
  Help["HelpFeedbackPage"] --> My
  Home["HomeFeedbackPage"] --> My
  List["FeedbackListComponent admin author"] --> Card
  Store --> List
```

Почему не просто вставить разметку в `help-feedback-page`:

- появятся три копии карточки фидбэка;
- любые будущие правки статусов/полей придётся делать в трёх местах;
- нельзя будет переиспользовать блок на других страницах.

Почему не «научить `FeedbackListComponent` читать `myFeedbacks` через input `source`»:

- компонент используется в 4+ местах (`/tools/feedback`, `/admin/feedback`, вкладки билдеров);
- добавление режима `source` смешивает две разные доменные выборки в одном компоненте и повышает риск регрессий;
- отдельный `MyFeedbackHistoryComponent` проще тестировать.

### Принятое решение — Вариант 2, консолидация

История живёт только на `/help/feedback`:

- роут `/home/feedback` превращается в `redirectTo: '/help/feedback'`;
- `pages/home-feedback-page/` удаляется вместе со smoke-тестом;
- вкладка «Обратная связь» в `home-page.component.ts` **не добавляется**;
- все внешние ссылки на `/home/feedback` переводятся на `/help/feedback`.

## 4. Целевая структура файлов

```text
src/app/entities/feedback/components/
├── feedback-card/
│   ├── feedback-card.component.ts        # presentational, input<Feedback>
│   ├── feedback-card.component.html
│   └── feedback-card.component.scss
├── my-feedback-history/
│   ├── my-feedback-history.component.ts  # статус-бар + загрузка + список
│   ├── my-feedback-history.component.html
│   └── my-feedback-history.component.scss
├── feedback-list.component.*             # без изменений логики, внутри → <app-feedback-card>
├── feedback-widget.component.*
└── index.ts                              # + экспорты новых компонентов
```

## 5. Пошаговый план

### Шаг 1. Вынести презентационную карточку `FeedbackCardComponent`

- Создать `entities/feedback/components/feedback-card/` (`ts/html/scss`).
- API: `readonly feedback = input.required<Feedback>()`. Никаких зависимостей от store.
- Перенести в неё разметку карточки из [`feedback-list.component.html`](../src/app/entities/feedback/components/feedback-list.component.html:23) (она идентична карточке в `home-feedback-page`).
- Перенести хелперы `buildRoute`, `getEntityLabel`, `relativeTime`, `statusBadgeColor/Icon/Label`, `statusWarn` и `STATUS_CONFIG` в карточку либо в общий `lib/feedback-status.ts` (предпочтительно — общий модуль, чтобы статус-бар и карточка не дублировали конфиг).
- Стили: перенести `__card`, `__status-icon`, `__entity-link`, `__badges`, `__reply`, `__date` из [`home-feedback-page.component.scss`](../src/app/pages/home-feedback-page/home-feedback-page.component.scss:1).

### Шаг 2. Создать `MyFeedbackHistoryComponent`

- Создать `entities/feedback/components/my-feedback-history/` (`ts/html/scss`).
- Инжектит `FeedbackStore`.
- В конструкторе: `void this.store.loadMyFeedbacks(0, this.pageSize())`.
- Входные сигналы:
  - `pageSize = input<number>(50)`;
  - `showZeroCounts = input<boolean>(true)` — по требованию счётчики показываются всегда, включая `0`;
  - `emptyHint = input<string | null>(null)`;
  - `emptyActionRoute = input<string | null>(null)`;
  - `emptyActionLabel = input<string | null>(null)`.
- Компонентные вычисления: `feedbacks` (сортировка NEW → UNDER_REVIEW → RESOLVED → REJECTED, внутри по severity), `statusCounts`, `totalCount`, `loading`.
- Шаблон: статус-бар + `@if (loading())` + пустое состояние + `@for` по `feedback` с `<app-feedback-card [feedback]="fb" />`.
- Стили статус-бара и пустого состояния переносятся из [`home-feedback-page.component.scss`](../src/app/pages/home-feedback-page/home-feedback-page.component.scss:1).

### Шаг 3. Перевести `FeedbackListComponent` на `FeedbackCardComponent`

- В [`feedback-list.component.html`](../src/app/entities/feedback/components/feedback-list.component.html:20) заменить тело `@for` на `<app-feedback-card [feedback]="fb" />`.
- Удалить из `feedback-list.component.ts` хелперы, переехавшие в карточку/общий модуль; оставить фильтрацию по `entityType`/`entityId` и `loading`.
- Внешний контракт (`selector`, inputs `entityType`/`entityId`) не меняется — вызовы на `/tools/feedback`, `/admin/feedback` и во вкладках билдеров остаются без правок.

### Шаг 4. Подключить историю на `/help/feedback`

- В [`help-feedback-page.component.ts`](../src/app/pages/help-feedback-page/help-feedback-page.component.ts:107) добавить `MyFeedbackHistoryComponent` в `imports`.
- В [`help-feedback-page.component.html`](../src/app/pages/help-feedback-page/help-feedback-page.component.html:84) под формой добавить секцию:
  - заголовок `Мои обращения` (h2);
  - `<app-my-feedback-history />` без action-ссылки (форма уже на этой странице).
- В [`help-feedback-page.component.scss`](../src/app/pages/help-feedback-page/help-feedback-page.component.scss:1) убрать жёсткое `justify-items: center` или обернуть форму/историю в контейнер с `display: grid; gap: 1.5rem`, чтобы история была той же ширины, что и форма.
- После успешной отправки формы ([`submitFeedback`](../src/app/pages/help-feedback-page/help-feedback-page.component.ts:196)) история должна обновиться: `store.createFeedback` уже вызывает `loadMyFeedbacks`, поэтому дополнительный вызов не нужен — проверить это тестом.

### Шаг 5. Удалить `home-feedback-page`

- Удалить каталог `src/app/pages/home-feedback-page/` (`ts`, `html`, `scss`) — вся логика и разметка переезжают в `MyFeedbackHistoryComponent`.
- Перед удалением убедиться, что из него перенесены: `STATUS_CONFIG`, `SEVERITY_ORDER`, `relativeTime`, `buildEntityRoute`, `entityTypeLabel`, разметка статус-бара, карточки и пустого состояния.
- Пустое состояние с кнопкой «Отправить отзыв» больше не нужно: форма теперь на той же странице.

### Шаг 6. Обновить тесты

- Новый unit-тест `my-feedback-history.component.spec.ts`: мок `FeedbackStore` c `myFeedbacks`/`loading`, проверка счётчиков (включая нулевые), сортировки, пустого состояния.
- Новый unit-тест `feedback-card.component.spec.ts`: рендер сущности, типа, текста, статуса, даты, ответа автора; для `entityType: 'APP'` — «общий отзыв» без ссылки.
- [`help-feedback-page.smoke.spec.ts`](../src/app/app/help-feedback-page.smoke.spec.ts:95): добавить проверки `Мои обращения`, `Всего:`, подписей статусов; существующие проверки формы сохранить.
- Удалить [`home-feedback-page.smoke.spec.ts`](../src/app/app/home-feedback-page.smoke.spec.ts:45) вместе со страницей.
- Добавить в [`routes.utils.spec.ts`](../src/app/app/routes.utils.spec.ts:1) или отдельный spec проверку, что `home/feedback` редиректит на `help/feedback`.
- [`home-page.component.spec.ts`](../src/app/pages/home/home-page/home-page.component.spec.ts:40): не меняется — состав вкладок остаётся два.

### Шаг 7. Перевести `/home/feedback` на редирект

- В [`app.routes.ts`](../src/app/app/app.routes.ts:69) заменить `loadComponent` на `{ path: 'feedback', redirectTo: '/help/feedback', pathMatch: 'full' }`.
- Обновить ссылки, ведущие на `/home/feedback` (проверить поиском по `home/feedback` и `home','feedback`), — в первую очередь [`home-feedback-page.component.html`](../src/app/pages/home-feedback-page/home-feedback-page.component.html:38), который удаляется.
- Убедиться, что вкладка «Обратная связь» не добавляется в [`home-page.component.ts`](../src/app/pages/home/home-page/home-page.component.ts:26).

### Шаг 8. Документация и трекер

- Обновить [`TASKS.md`](../TASKS.md:1212): исправить путь smoke-спеки, отметить фактические изменения, зафиксировать решение по `/home/feedback`.
- Создать отсутствующий `docs/FEATURES/FEEDBACK.md` (в таблице [`TASKS.md`](../TASKS.md:1319) он указан как существующий, но файла нет) либо убрать ссылки на него.
- Обновить `docs/ARCHITECTURE/ARCHITECTURE.home.md`, если меняется состав вкладок `/home`.

## 6. Риски и меры

| Риск                                                                                                | Мера                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Регрессия `/tools/feedback` и `/admin/feedback` при рефакторинге `FeedbackListComponent`            | Контракт компонента не менять; прогон существующих тестов `feedback-panel.smoke.spec.ts`                                                                       |
| Двойная загрузка `myFeedbacks` (форма + история)                                                    | `loadMyFeedbacks` идемпотентен по эффекту, но не дедуплицируется; при необходимости добавить проверку «уже загружено» в store или грузить один раз на странице |
| `KeyValuePipe` + `strictTemplates` при передаче `status.key` в `statusWarn(status: FeedbackStatus)` | Типизировать конфиг как `Record<FeedbackStatus, ...>` и итерировать по явному массиву `FEEDBACK_STATUSES`, а не по `keyvalue`                                  |
| Скрытые нулевые счётчики не соответствуют требованию                                                | Ввести `showZeroCounts` и по умолчанию показывать `NEW`/`UNDER_REVIEW`/`RESOLVED` всегда                                                                       |
| Ошибка загрузки истории не видна пользователю                                                       | Показать `store.error()` в истории (сейчас ошибка молча игнорируется)                                                                                          |

## 7. Критерии приёмки

1. На `/help/feedback` под формой отображается блок «Мои обращения» со статус-баром и списком.
2. В списке видны: сущность (ссылка через `buildRoute`/`getEntityLabel`), тип, текст, статус, дата, ответ автора.
3. Счётчики `NEW`, `UNDER_REVIEW`, `RESOLVED` отображаются, включая нулевые значения.
4. После успешной отправки формы новый фидбэк появляется в истории без перезагрузки страницы.
5. Разметка карточки фидбэка существует в одном месте (`FeedbackCardComponent`).
6. `feedback-panel.smoke.spec.ts`, `help-feedback-page.smoke.spec.ts` и новые unit-тесты зелёные.
7. `home/feedback` редиректит на `help/feedback`, каталог `pages/home-feedback-page/` и его smoke-тест удалены, битых ссылок нет.
