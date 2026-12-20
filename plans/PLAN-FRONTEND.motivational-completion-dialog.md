# План: мотивационное окно завершения (сценарий / урок / программа / курс)

## Цель

По окончании прохождения показывать обучающемуся одно мотивационное модальное окно (`MatDialog`) с:

1. результатами прохождения (отвечено, верно, точность, прогресс по уровням);
2. блоком «На что обратить внимание» (расчёт по `LearningResultsStore` и ответам текущей сессии);
3. мотивацией к дальнейшему изучению и CTA «следующий шаг».

Окно открывается автоматически при завершении сессии и показывает **один** максимальный достигнутый уровень (`course > program > lesson > scenario`) с отдельными блоками результатов по всем завершённым уровням.

## Текущее состояние (точки интеграции)

| Что | Где |
| --- | --- |
| Завершение сессии (`store.completed`) | [`card-select.store.ts`](../src/app/features/card-select/services/card-select.store.ts:84) |
| Запись результата ответа | [`card-select-page.component.ts`](../src/app/pages/card-select/card-select-page/card-select-page.component.ts:428) |
| Инлайн-экран завершения | [`learning-zone.component.html`](../src/app/features/card-select/components/learning-zone/learning-zone.component.html:39) |
| Автопереход на `/journey` при завершении курса | [`card-select-page.component.ts`](../src/app/pages/card-select/card-select-page/card-select-page.component.ts:250) |
| Прогресс/завершение уровней | [`learning-results.store.ts`](../src/app/entities/learning/model/learning-results.store.ts:163) |
| Данные курса/программ/уроков | [`card-select-flow.service.ts`](../src/app/features/card-select/services/card-select-flow.service.ts:376) |
| Паттерн диалогов | [`.continue/rules/04.design.03.dialogs.rule.md`](../.continue/rules/04.design.03.dialogs.rule.md:1) |

## Архитектура решения

```mermaid
flowchart TD
  Store[CardSelectStore.completed] --> Effect[Effect в CardSelectPage]
  Effect --> Builder[CompletionSummaryService.build]
  Store -->|sessionAnswers| Builder
  Flow[CardSelectFlowService] -->|course lessons| Builder
  Results[LearningResultsStore] -->|level progress| Builder
  Builder --> Summary[CompletionSummary]
  Summary --> DialogService[MotivationalCompletionDialogService.open]
  DialogService --> Dialog[MotivationalCompletionDialogComponent]
  Dialog -->|next / restart / journey / catalog / close| Page[CardSelectPage]
```

### Слои и размещение (FSD)

Всё новое — внутри фичи `features/card-select` (фича уже владеет сессией практики), импорты только вниз (`entities`, `shared`).

```text
src/app/features/card-select/
├── types/
│   └── completion-summary.types.ts          # уровни, блоки, attention, next action
├── utils/
│   └── completion-levels.utils.ts           # поиск программы/урока, next-step, свёртка уровней
├── services/
│   └── completion-summary.service.ts        # сборка CompletionSummary из store/flow/results
└── components/
    └── motivational-completion-dialog/
        ├── motivational-completion-dialog.component.ts
        ├── motivational-completion-dialog.component.html
        ├── motivational-completion-dialog.component.scss
        ├── motivational-completion-dialog.component.spec.ts
        ├── motivational-completion-dialog.service.ts
        ├── motivational-completion-dialog.service.spec.ts
        └── index.ts
```

## Модель данных

`completion-summary.types.ts`:

```ts
export type CompletionLevel = 'scenario' | 'lesson' | 'program' | 'course';

export type CompletionLevelBlock = {
  level: CompletionLevel;
  title: string;
  answered: number;
  total: number;
  correct: number;
  accuracyPercent: number;
  progressPercent: number;
};

export type AttentionItem = {
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  targetScenarioId?: string;
};

export type CompletionNextAction =
  | { kind: 'next-scenario'; scenarioId: string; label: string }
  | { kind: 'next-lesson'; lessonId: string; label: string }
  | { kind: 'next-program'; programId: string; label: string }
  | { kind: 'journey'; courseId: string; label: string }
  | { kind: 'catalog'; label: string }
  | { kind: 'restart'; label: string };

export type CompletionSummary = {
  maxLevel: CompletionLevel;
  levelBlocks: readonly CompletionLevelBlock[];
  session: {
    answered: number;
    correct: number;
    accuracyPercent: number;
  };
  attention: readonly AttentionItem[];
  motivation: {
    headline: string;
    body: string;
  };
  nextAction: CompletionNextAction | null;
};
```

-------

## Персистентность результатов (решено: localStorage + БД)

Текущее состояние: `LearningResultsStore.addResult()` пишет **только в localStorage** через [`LearningResultsPersistence`](../src/app/entities/learning/model/learning-results.persistence.ts:17) (ключ `lingua-code.learning-results`). [`LearningApiService.record()`](../src/app/entities/learning/api/learning-api.generated.ts:42) (POST `/api/v1/learning/results`) существует, но **нигде не вызывается**.

**Решение:** вариант B — при каждом ответе сохранять локально (fallback/офлайн) и дублировать запись в БД через `LearningApiService.record()`, не блокируя UI.

> **Статус блокировки:** backend-ограничений для реализации окна больше нет. Сервер принимает старый payload (`cardId/scenarioId/correct`), новые поля аддитивны; блоки уровней считаются локально, `GET /learning/completions` не обязателен. Обновление обёртки `LearningApiService` — **frontend-задача** (см. ниже): без неё окно работает, но в БД уходят только `cardId/scenarioId/correct`, без идемпотентности и иерархии.

### Реализация записи в БД

Новый сервис `entities/learning/services/learning-result-recorder.service.ts`:

```ts
@Injectable({ providedIn: 'root' })
export class LearningResultRecorderService {
  private readonly resultsStore = inject(LearningResultsStore);
  private readonly api = inject(LearningApiService);
  private readonly logger = inject(AppLoggerService);

  record(result: LearningResult): void {
    this.resultsStore.addResult(result); // локально всегда — fallback и офлайн
    void this.api.record(result).catch((error) => {
      this.logger.warn('Learning: failed to sync result to backend', error);
    });
  }
}
```

- экспорт из [`entities/learning/services/index.ts`](../src/app/entities/learning/services/index.ts:1);
- в [`CardSelectPageComponent.checkAnswer()`](../src/app/pages/card-select/card-select-page/card-select-page.component.ts:429) заменить прямой `resultsStore.addResult(...)` на `recorder.record(...)`;
- UI не ждёт ответа сервера; ошибки только логируются.

### Контракт бэкенда (обновлён)

Бэкенд и OpenAPI уже расширены: `LearningResultRequest` содержит `clientResultId`, `cardRef`, `scenarioRef`, `lessonId`, `programId`, `courseId`, `languagePairId`, `direction`, `answeredAt`, `timeSpentMs`, `attemptNumber`, `hintUsed`, `optionIndex`; `LearningResult` возвращает иерархию и `createdAt`; `progress.getByEntity` принимает `entityId: string` и поддерживает `COURSE`; у `GET /learning/results/{userId}` появились фильтры `scenarioId/scenarioRef/lessonId/programId/courseId/from/to`.

Что осталось сделать на фронте:

1. **Обёртка API** [`learning-api.generated.ts`](../src/app/entities/learning/api/learning-api.generated.ts:42) всё ещё отправляет только `cardId/scenarioId/correct`. Обновить тело `record()`:
   - `clientResultId: result.id` — ключ идемпотентности;
   - `cardId`, если ID числовой, иначе `cardRef` (slug);
   - `scenarioId` / `scenarioRef` по тому же правилу;
   - `direction`: `'known-to-learning' → 'KNOWN_TO_LEARNING'`, `'learning-to-known' → 'LEARNING_TO_KNOWN'`;
   - `answeredAt`, `timeSpentMs`, `attemptNumber`, `hintUsed`, `optionIndex`;
   - `lessonId` / `programId` / `courseId` можно не передавать — сервер выводит их из иерархии.
2. **Маппинг ответа** `mapResult()` — добавить `clientResultId`, `lessonId`, `programId`, `courseId`, `languagePairId`, `direction`, `createdAt`, метрики.
3. **Frontend-модель** [`learning-result.types.ts`](../src/app/entities/learning/model/learning-result.types.ts:9) — добавить `clientResultId`, `languagePairId`, `createdAt`, `timeSpentMs`, `attemptNumber`, `hintUsed`, `optionIndex`.
4. **Тесты** [`learning-api.service.spec.ts`](../src/app/entities/learning/api/learning-api.service.spec.ts:28) — обновить ожидаемое тело POST и маппинг новых полей.
5. **Типы прогресса**: сгенерированный [`learningProgress.ts`](../src/app/shared/api/generated/models/learningProgress.ts:13) всё ещё объявляет `entityId?: number`. Если бэкенд возвращает slug, расширить тип до `string`; если всегда числовой ID — оставить.
6. **`openapi-patched.json`** не содержит новых полей (orval использует живой backend или `openapi.json`) — обновить при следующей синхронизации, чтобы не было расхождений.

> Полный backend-план и DoD: [`PLAN-BACKEND.learning-results-hierarchy.md`](PLAN-BACKEND.learning-results-hierarchy.md).

### Dev mock

Mock-интерсептор [`learning-api.mock.interceptor.ts`](../src/app/entities/learning/api/mock/learning-api.mock.interceptor.ts:89) на POST вызывает `handler.record`, который пишет в тот же localStorage. Вместе с локальной записью `LearningResultRecorderService` это даст **дубликат**.

Исправление: на POST в mock-интерсепторе не писать повторно, а возвращать эхо-ответ (`{ data: { ...body, id, userId } }`); источник истины — локальный store. Обновить спек интерсептора.

## Изменения в состоянии сессии

[`card-select.store.ts`](../src/app/features/card-select/services/card-select.store.ts:24):

- добавить `sessionStartedAt = signal<string | null>(null)`;
- добавить `sessionAnswers = signal<ReadonlyMap<string, boolean>>(new Map())` — `cardId → correct`, повторный ответ перезаписывает;
- в `setScenario()` и `reset()` очищать оба сигнала, фиксировать `sessionStartedAt`;
- в `checkAnswer()` записывать `card.id → isCorrect`;
- добавить computed: `sessionAnsweredCount`, `sessionCorrectCount`, `sessionAccuracyPercent`.

Это даёт статистику **текущей сессии**, не смешивая её с историей прошлых прохождений в `LearningResultsStore`.

## Сборка результатов (`CompletionSummaryService`)

`build(): Promise<CompletionSummary | null>` — возвращает `null`, если `store.completed()` ещё `false`.

1. **Определение завершённых уровней**
   - `scenario` — всегда, так как сессия завершена;
   - `lesson` — `lessonId` выбран и `resultsStore.isLessonCompleted(lessonScenarioIds)`;
   - `program` — найти `Program` в `currentCourse.programs`, содержащую выбранный урок; `resultsStore.scenarioSetProgress(programScenarioIds).percent === 100`;
   - `course` — `courseId` выбран и `resultsStore.isCourseCompleted(courseLessons)`.
2. **Максимальный уровень** — `course`, если завершён, иначе `program`, иначе `lesson`, иначе `scenario`.
3. **Блоки уровней** — по каждому завершённому уровню: заголовок, `answered/total`, `correct`, точность и процент прогресса. Точность сценария — из `sessionAnswers`; урок/программа/курс — агрегированная из `resultsStore` по соответствующим `scenarioIds`.
4. **Attention** (правила, порядок приоритета):
   - точность сессии `< 70%` → «Повторите сценарий …»;
   - ошибки сконцентрированы в одном типе карточек (`card.kind`, ≥ 50% ошибок и ≥ 2 ошибок) → «Обратите внимание на карточки типа …»;
   - в завершённом уроке/программе/курсе есть сценарий с точностью `< 70%` → назвать его;
   - до 3 конкретных ошибочных карточек (заголовок/промпт) → «Разберите карточки: …»;
   - если ошибок нет → информационный пункт «Отличный результат, закрепите его следующим шагом».
5. **Мотивация** — заголовок и текст зависят от `maxLevel` (курс → «Курс завершён!», программа → «Программа пройдена», урок → «Урок завершён», сценарий → «Сценарий завершён»).
6. **Next action**:
   - есть следующий сценарий урока → `next-scenario`;
   - иначе следующий урок программы/курса → `next-lesson`;
   - иначе следующая программа курса → `next-program`;
   - курс завершён → `journey` (`/journey?courseId=…`);
   - нет курса (свободная практика) → `catalog` (`/courses`);
   - всегда доступен `restart`.

Для заголовков сценариев вне текущего использовать `ScenarioSearchService.getById` с кэшем; при ошибке — fallback на ID.

## Диалог

Пара «компонент + сервис» по правилу диалогов.

`MotivationalCompletionDialogComponent`:

- standalone, `ChangeDetectionStrategy.OnPush`;
- `MAT_DIALOG_DATA = { summary: CompletionSummary }`, типизированный `MatDialogRef<..., CompletionDialogAction>`;
- импорты Material: `MatDialogModule`, `MatButtonModule`, `MatIconModule`, `MatProgressBarModule`, `MatChipsModule`, `MatCardModule`;
- секции:
  - hero: иконка/бейдж уровня, заголовок, мотивационный подзаголовок;
  - метрики: отвечено / верно / точность + `mat-progress-bar`;
  - блоки завершённых уровней (сетка карточек);
  - «На что обратить внимание» (список с иконками по severity);
  - мотивационный блок и primary CTA;
  - `mat-dialog-actions align="end"`: next / restart / journey / catalog / close.
- SCSS: CSS Grid, токены `var(--mat-sys-*)`, BEM-имена, адаптив `< 600px` в одну колонку;
- a11y: `aria-label` диалога, семантические заголовки, текстовые кнопки, фокус на диалоге.

`MotivationalCompletionDialogService.open(summary): Observable<CompletionDialogAction | undefined>`:

- `dialog.open(..., { width: '100%', maxWidth: '720px', panelClass: 'motivational-completion-dialog-panel', autoFocus: 'dialog' })`;
- `panelClass` в глобальных стилях даёт full-screen на мобильных.

## Интеграция в страницу

[`card-select-page.component.ts`](../src/app/pages/card-select/card-select-page/card-select-page.component.ts:250):

- удалить `returnToJourneyOnCompletion` и `journeyReturnFired` (автопереход заменяется кнопкой);
- добавить `completionDialogFired` — сбрасывается в `loadCards()` и после закрытия окна;
- effect: при `store.completed() === true` и `!completionDialogFired` — один раз собрать summary и открыть диалог (`untracked`, чтобы не зациклить);
- обработка результата:
  - `next` → `goToNextLessonScenario()` либо переход к следующему уроку/программе/`/journey`/`/courses`;
  - `restart` → `loadCards()`;
  - `journey` → `router.navigate(['/journey'], { queryParams: { courseId } })`;
  - `catalog` → `router.navigate(['/courses'])`;
  - `close` → остаёмся на инлайн-экране завершения (он сохраняется как fallback).

Инлайн-блок в [`learning-zone.component.html`](../src/app/features/card-select/components/learning-zone/learning-zone.component.html:39) оставить без изменения — он виден, если пользователь закрыл окно.

## Тесты

- `completion-levels.utils.spec.ts` — поиск программы по уроку, следующий урок/программа, свёртка уровней.
- `completion-summary.service.spec.ts` — максимальный уровень, блоки, правила attention, next action (сценарий/урок/программа/курс/свободная практика).
- `motivational-completion-dialog.component.spec.ts` — рендер заголовка, метрик, блоков, attention, CTA; закрытие с результатом.
- `motivational-completion-dialog.service.spec.ts` — `MatDialog.open` с данными и типизированным результатом.
- `learning-result-recorder.service.spec.ts` — локальная запись выполняется всегда; `LearningApiService.record` вызывается; ошибка API логируется и не пробрасывается.
- Обновить/добавить спек mock-интерсептора: POST не создаёт дубликат в localStorage.
- Обновить [`card-select-page.component.spec.ts`](../src/app/pages/card-select/card-select-page.component.spec.ts:428): завершение открывает диалог, автоперехода нет, действия `next/restart/journey` работают; ответ пишется через `LearningResultRecorderService`.
- Проверить/обновить [`card-select.smoke.spec.ts`](../src/app/app/card-select.smoke.spec.ts).

## Документация

- [`docs/FEATURES/CARD-SELECT.md`](../docs/FEATURES/CARD-SELECT.md:61) — новая секция «Мотивационное окно завершения»: триггеры, уровни, результат, CTA.
- [`docs/ARCHITECTURE/ARCHITECTURE.learning-results.md`](../docs/ARCHITECTURE/ARCHITECTURE.learning-results.md:66) — статистика текущей сессии (`sessionAnswers`), запись в БД через `LearningResultRecorderService`, локальный fallback.
- [`docs/API/API-CONTRACT.md`](../docs/API/API-CONTRACT.md) — зафиксировать, что `POST /learning/results` принимает только `cardId/scenarioId/correct`; при необходимости оформить backend-тикет на `lessonId/courseId/programId`.
- При необходимости — заметка в [`docs/PRODUCT/DOMAIN.md`](../docs/PRODUCT/DOMAIN.md:29) о терминах окна.

## Допущения и риски

1. В текущем flow практики нет отдельного выбора `Program`: программа определяется по выбранному уроку. Для свободной практики (без курса/урока) доступен только уровень «сценарий».
2. В UI вкладка «Программа» сейчас выбирает `Course`, хотя в домене `Program` — учебный трек. В окне используем доменные подписи «Урок / Программа (трек) / Курс»; переименование вкладок — отдельная задача, вне текущего объёма.
3. UI без i18n — все строки на русском (правило [`04.design.04.i18n.rule.md`](../.continue/rules/04.design.04.i18n.rule.md:1)).
4. Длительность сессии не трекается; при необходимости добавить позже через `sessionStartedAt`.
5. `MatDialog` закрывается по Esc/клику вне окна — это трактуется как `close`, инлайн-экран остаётся.
6. **БД:** сервер получает только `cardId/scenarioId/correct`; прогресс по уроку/программе/курсу на сервере пока не агрегируется. Блоки уровней в окне считаются локально.
7. **ID:** строковые слаги фронта против `number` в DTO. Если бэкенд вернёт 400, запись в БД не выполнится, но прохождение и окно продолжат работать на localStorage. Нужна проверка контракта до релиза.
8. **Dev mock:** без правки интерсептора возможна двойная запись в localStorage — исправление включено в план.

## Проверка

```bash
npm run lint
npm test
npm run audit:fsd
npm run audit:barrels
npm run build
npm run format
```
