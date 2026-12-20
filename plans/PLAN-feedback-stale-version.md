# План: обработка `409 STALE_VERSION` при редактировании отзыва

## 1. Контекст и корневая причина

Симптом: в виджете «Уточнить отзыв» кнопка «Сохранить» не закрывает меню; `PUT /api/v1/feedback/{id}` возвращает `409 Conflict` с `error: "STALE_VERSION"`; пользователь не видит никакой реакции.

Причина:

1. [`FeedbackStore.updateFeedback()`](../src/app/entities/feedback/models/feedback.store.ts:219) на любую ошибку пишет текст в `errorState` и возвращает `null` ([строки 227–230](../src/app/entities/feedback/models/feedback.store.ts:227)), не бросая типизированное исключение.
2. [`FeedbackWidgetComponent.submitFeedback()`](../src/app/entities/feedback/components/feedback-widget.component.ts:272) закрывает меню только при `if (updated)` ([строка 296](../src/app/entities/feedback/components/feedback-widget.component.ts:296)), а `conflictMessage` выставляет только в `handleConflict()`, который вызывается из `catch` — то есть только для `createFeedback`, где ошибка действительно бросается.
3. Версия берётся из локального снимка `activeFeedback`, который грузится один раз в `effect` ([строка 135](../src/app/entities/feedback/components/feedback-widget.component.ts:135)); `openMenu()` ([строка 256](../src/app/entities/feedback/components/feedback-widget.component.ts:256)) версию не обновляет. Любое изменение обращения в другой вкладке/сессии или устаревший кэш `myFeedbacks` дают stale-версию.
4. Сообщение с бэка англоязычное, потому что [`getApiErrorMessage`](../src/app/shared/api/api-error.utils.ts:87) пробрасывает `message` сервера.

Mock-интерцептор ([`feedback.mock.interceptor.ts:278`](../src/app/entities/feedback/api/mock/feedback.mock.interceptor.ts:278)) версию **не проверяет**, поэтому в dev-режиме баг не воспроизводится.

## 2. Цели

- Пользователь всегда видит результат нажатия «Сохранить»: либо меню закрывается с подтверждением, либо остаётся открытым с понятным русским сообщением и возможностью повторить.
- При `STALE_VERSION` изменения пользователя **не теряются**: автоматически подтягивается актуальная версия и выполняется один повторный `PUT` с тем же draft.
- При `FEEDBACK_NOT_EDITABLE` виджет переходит в режим уточнения (read-only + комментарий) с пояснением.
- Конфликты различаются по машиночитаемому коду, а не «любой 409».
- Поведение покрыто unit-тестами и воспроизводимо в mock-режиме.

Не входит в задачу: изменение backend-кода (только фиксация требований в контракте), редизайн виджета, правки других сущностей feedback (история, панель автора).

## 3. Проектные решения

### 3.1. Модель ошибок

- Расширить [`FeedbackConflictError`](../src/app/entities/feedback/models/feedback.types.ts:145): добавить `code: FeedbackErrorCode | null` и опциональный `currentVersion?: number`.
- Ввести тип `FeedbackErrorCode = 'ACTIVE_FEEDBACK_EXISTS' | 'FEEDBACK_NOT_EDITABLE' | 'STALE_VERSION' | 'INVALID_STATUS_TRANSITION'`.
- Хелпер разбора `body.error` из `HttpApiError` (`toHttpApiError` уже даёт `body`).
- `updateFeedback` меняет контракт: при `409` бросает `FeedbackConflictError`; при прочих ошибках — тоже бросает нормализованную ошибку, чтобы UI мог отреагировать. Возвращаемый тип — `Promise<Feedback>` (без `null`). Проверить всех потребителей метода (виджет, при необходимости — панель/история) и обновить их.

### 3.2. Политика восстановления

- `STALE_VERSION`: `GET /feedback/{id}` → взять свежий `version` → повторить `PUT` ровно один раз с **draft пользователя** (не перезаписывать draft данными сервера). Успех → закрыть меню + snackbar «Сохранено». Повторный `409` → сообщение «Обращение изменилось, проверьте данные» + кнопка «Повторить».
- `FEEDBACK_NOT_EDITABLE`: `GET /feedback/{id}` → обновить `activeFeedback` → перейти в режим `UNDER_REVIEW` (если статус это позволяет) с пояснением; текст draft перенести в поле уточнения. Если обращение `RESOLVED`/`REJECTED` — предложить создать новое обращение.
- `ACTIVE_FEEDBACK_EXISTS`: существующая логика `handleConflict` (без изменений, но привести к новому типу ошибки).
- `INVALID_STATUS_TRANSITION`: перезагрузить и показать сообщение.
- Сеть/`5xx`/`timeout`: сообщение «Не удалось сохранить, попробуйте ещё раз» + «Повторить», меню остаётся открытым, draft сохраняется.

### 3.3. Снижение вероятности stale-версии

- `openMenu()` дополнительно вызывает `loadActive()` (актуализация версии при каждом открытии).
- Перед `PUT`, если `active.version == null`, сначала выполнить `GET /feedback/{id}` (не отправлять запрос без версии).
- После успешного `updateFeedback` синхронизировать `version`/`status` из обновлённого объекта (и, опционально, из перезагруженного `myFeedbacks`).
- Ограничить retry одним повтором, чтобы не было циклов.

### 3.4. Тексты (русские, по коду)

- `STALE_VERSION`: «Обращение изменилось в другой сессии. Мы обновили данные — проверьте и сохраните ещё раз» (при успешном авторетрае — просто «Сохранено»).
- `FEEDBACK_NOT_EDITABLE`: «Обращение уже на рассмотрении. Содержание изменить нельзя, но можно добавить уточнение».
- `FEEDBACK_CLOSED` / `RESOLVED` / `REJECTED`: «Обращение закрыто — можно создать новое».
- Прочие: «Не удалось сохранить изменения. Попробуйте ещё раз».

## 4. Шаги реализации

1. **Типы ошибок**
   - [`feedback.types.ts`](../src/app/entities/feedback/models/feedback.types.ts:135): `FeedbackErrorCode`, поля `code`/`currentVersion` в `FeedbackConflictError`.
   - Добавить хелпер построения ошибки из `HttpApiError` (рядом с `isConflictError` в сторе или в отдельном `feedback.errors.ts`).

2. **Store**
   - [`feedback.store.ts`](../src/app/entities/feedback/models/feedback.store.ts:219): `updateFeedback` бросает типизированную ошибку; сохранить установку `errorState` для общего баннера; добавить `getById(id)` (обёртка над [`FeedbackApiService.getById`](../src/app/entities/feedback/api/feedback.service.ts:149)).
   - Убедиться, что `createFeedback`/`updateStatus` дают согласованный `code` в `FeedbackConflictError`.
   - Обновить потребителей изменённой сигнатуры `updateFeedback`.

3. **Виджет: логика**
   - [`feedback-widget.component.ts`](../src/app/entities/feedback/components/feedback-widget.component.ts:272): вынести сборку payload в приватный метод; реализовать `submitUpdate()` с обработкой кодов и одним авторетраем по `STALE_VERSION`; обновить `handleConflict` под коды; добавить состояние `retrying`/`saving` и метод `retrySubmit()`.
   - `openMenu()`: вызывать `loadActive()` для актуализации версии.
   - Не вызывать `applyDraft(fresh)` перед retry; после успеха — `activeFeedback.set(updated)` + `applyDraft(updated)` + `closeMenu()`.

4. **Виджет: шаблон и стили**
   - [`feedback-widget.component.html`](../src/app/entities/feedback/components/feedback-widget.component.html:61): показывать сообщение об ошибке для всех сценариев; добавить кнопку «Повторить» в блок действий ([строка 154](../src/app/entities/feedback/components/feedback-widget.component.html:154)); индикация «Сохраняем…»/«Обновляем данные…».
   - [`feedback-widget.component.scss`](../src/app/entities/feedback/components/feedback-widget.component.scss): стили для блока ошибки/кнопки повтора (переиспользовать существующий `__conflict`).

5. **Snackbar**
   - Добавить уведомление об успехе/ошибке через `MatSnackBar` (проверить, есть ли общий сервис уведомлений в проекте, и переиспользовать его; иначе — локальный вызов).

6. **Mock-интерцептор (для воспроизведения в dev)**
   - [`feedback.mock.interceptor.ts:278`](../src/app/entities/feedback/api/mock/feedback.mock.interceptor.ts:278): проверять `body.version`; при несовпадении возвращать `409 { error: 'STALE_VERSION', message, currentVersion }`; при отсутствии версии — `400`/`409` по согласованной политике.
   - Привести `FEEDBACK_NOT_EDITABLE` к общему формату (`status` → `currentStatus` или оставить, но описать в контракте).

7. **Документация**
   - [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:760): добавить `STALE_VERSION` в список кодов и описать `currentVersion` в теле `409`; указать, что `version` обязателен для `PUT`.
   - [`BACKEND-TICKETS.feedback.md`](../docs/API/BACKEND-TICKETS.feedback.md:246): дополнить формат конфликта `STALE_VERSION` и требования к оптимистической блокировке.
   - [`FEEDBACK-POLICY.md`](../docs/PRODUCT/FEEDBACK-POLICY.md:176) и [`FEEDBACK.md`](../docs/FEATURES/FEEDBACK.md:107): описать UX при `STALE_VERSION` (авторетрай, сохранение draft) и при `FEEDBACK_NOT_EDITABLE`.

8. **Тесты**
   - [`feedback-widget.component.spec.ts`](../src/app/entities/feedback/components/feedback-widget.component.spec.ts:340):
     - `STALE_VERSION` → вызван `getById`, затем повторный `updateFeedback` с новой версией и исходным draft, меню закрыто;
     - повторный `STALE_VERSION` → меню открыто, показано сообщение, кнопка «Повторить» работает;
     - `FEEDBACK_NOT_EDITABLE` → режим уточнения и пояснение;
     - сеть/`500` → сообщение, draft сохранён, меню открыто;
     - `openMenu()` вызывает актуализацию активного обращения;
     - отсутствие `version` → сначала `GET`, потом `PUT`.
   - Добавить/обновить тесты store на новый контракт `updateFeedback` (бросает `FeedbackConflictError` с `code`).
   - При наличии тестов mock-интерцептора — кейс на `STALE_VERSION`.

9. **Проверка**
   - `npm run lint`, `npm run test` (или используемая в проекте команда), ручная проверка в mock-режиме: открыть меню в двух вкладках, сохранить в одной, затем в другой — должен сработать авторетрай без потери текста.

## 5. Критерии приёмки

- [ ] Нажатие «Сохранить» всегда даёт видимую реакцию: закрытие меню с подтверждением либо сообщение об ошибке.
- [ ] При `409 STALE_VERSION` выполняется ровно один авторетрай с актуальной версией; введённый текст не теряется.
- [ ] При повторном `STALE_VERSION` меню остаётся открытым, показано русское сообщение и кнопка «Повторить».
- [ ] При `409 FEEDBACK_NOT_EDITABLE` виджет переходит в режим уточнения с пояснением; содержимое полей read-only.
- [ ] Ошибки сети/`5xx` не закрывают меню и не теряют draft.
- [ ] Версия актуализируется при открытии меню; `PUT` без версии не отправляется.
- [ ] Коды конфликтов и `currentVersion` описаны в контракте и воспроизводятся в mock-режиме.
- [ ] Unit-тесты на все перечисленные сценарии проходят; линт чистый.

## 6. Риски и открытые вопросы

- Изменение сигнатуры `updateFeedback` (`Feedback | null` → `Feedback` + throw) затрагивает других потребителей — нужен аудит вызовов.
- Backend может не отдавать `version` в list/active DTO — тогда авторетрай без `GET` невозможен; нужно подтвердить контракт (поле `version` в `FeedbackResponse`).
- Возможен ли `409` с `STALE_VERSION` при `PATCH` (смена статуса) — если да, аналогичную обработку стоит предусмотреть в панели автора (отдельная задача).
- Авторетрай не должен затирать изменения, сделанные другим пользователем (автором контента): при повторном конфликте показываем предупреждение, а не перезаписываем.
