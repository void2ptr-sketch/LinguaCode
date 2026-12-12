# Архитектура: результаты обучения (`learning-results`)

Сохранение ответов и отображение статистики. Маршрут `/home/progress`.

## Назначение

Фиксация `LearningResult` при каждом ответе; агрегация прогресса по сценарию, уроку, программе.

## Структура

```text
entities/learning/model/
├── learning-result.types.ts    # типы результатов обучения
├── learning-results.store.ts   # стор результатов (signal-based)
├── learning-results.persistence.ts  # персистентность в localStorage
├── journey.types.ts            # типы джорнея
├── learning-proficiency.types.ts  # типы профайшенса
├── learning-session.types.ts   # типы сессии обучения
└── index.ts                    # barrel-экспорт

entities/learning/services/
├── learning-result-recorder.service.ts  # локальная запись + синхронизация в БД
├── learning-dashboard.service.ts
└── index.ts

entities/learning/lib/
├── learning-proficiency.utils.ts  # утилиты профайшенса
├── learning-resume.utils.ts       # утилиты продолжения обучения
├── learning-session.utils.ts      # утилиты сессии
└── index.ts                       # barrel-экспорт
```

> **Примечание:** Страница прогресса находится в `pages/home/` (вкладка `/home/progress`) или в `pages/journey/journey-page/`, а не в отдельной папке `learning-results`.

## Модель

```typescript
type LearningResult = {
  id: string;
  userId: string;
  cardId: string;
  scenarioId?: string;
  correct: boolean;
  answeredAt: string; // ISO 8601
  languagePair?: LanguagePair;
  direction?: CardDirection;
  programId?: string; // опционально для агрегации прогресса по треку
  lessonId?: string; // опционально для агрегации прогресса по уроку
  courseId?: string; // опционально для агрегации прогресса по каталогу
  clientResultId?: string; // ключ идемпотентности для POST /learning/results
  languagePairId?: string; // числовой ID пары из ответа backend
  createdAt?: string; // серверное время создания
  timeSpentMs?: number; // время на ответ
  attemptNumber?: number; // номер попытки
  hintUsed?: boolean; // использована подсказка
  optionIndex?: number; // выбранный вариант
};
```

## Диаграмма

```mermaid
flowchart LR
  CardSelectPage -->|checkAnswer| Recorder[LearningResultRecorderService]
  Recorder --> LearningResultsStore
  Recorder -.fire-and-forget.-> LearningApiService
  LearningApiService -->|POST /learning/results| Backend[(Backend)]
  LearningResultsStore --> LocalStorage
  HomeLearningTab --> LearningResultsStore
  LearningProgress --> LearningResultsStore
  LearningResultsStore --> results
  LearningResultsStore --> userResults
  LearningResultsStore --> pairResults
  LearningResultsStore --> accuracyPercent
  LearningResultsStore --> scenarioProgress
  LearningResultsStore --> courseProgress
  LearningResultsStore --> isLessonCompleted
  LearningResultsStore --> isCourseCompleted
```

## Запись результата

- `LearningResultRecorderService.record()` сначала пишет в `LearningResultsStore`
  (localStorage) — это источник истины и офлайн-fallback.
- Затем без ожидания вызывает `LearningApiService.record()`, передавая
  `clientResultId = result.id` для идемпотентности.
- Ошибка backend логируется через `AppLoggerService.warn` и не пробрасывается в UI.
- `LearningApiService` (orval-обёртка) маппит строковые ID в `cardId`/`scenarioId`
  при числовом формате и в `cardRef`/`scenarioRef` для slug, плюс `direction`
  (`known-to-learning → KNOWN_TO_LEARNING`).

## API store (ключевые методы)

| Метод                 | Назначение                                |
| --------------------- | ----------------------------------------- |
| `addResult`           | Запись ответа (вызывается из recorder)    |
| `resultsForScenario`  | История по сценарию                       |
| `scenarioSetProgress` | completed/total по списку scenarioIds     |
| `lessonProgress`      | прогресс урока (lessonId + stats)         |
| `courseProgress`      | % по программе                            |
| `isLessonCompleted`   | все сценарии урока пройдены               |
| `isCourseCompleted`   | все сценарии курса пройдены               |
| `completedCourseIds`  | IDs завершённых курсов                    |
| `hasResultsForCard`   | есть ли результаты по карточке            |
| `clear`               | очистка результатов текущего пользователя |

## Computed-сигналы

| Сигнал             | Тип данных                            |
| ------------------ | ------------------------------------- |
| `results`          | `readonly LearningResult[]`           |
| `userResults`      | результаты текущего пользователя      |
| `pairResults`      | результаты для активной языковой пары |
| `totalCount`       | общее количество ответов              |
| `correctCount`     | количество правильных ответов         |
| `accuracyPercent`  | процент точности (0–100)              |
| `recentResults`    | последние 10 результатов (сортировка) |
| `scenarioProgress` | агрегация по scenarioId               |

## Статистика текущей сессии

Сессионная статистика живёт в `CardSelectStore` и не смешивается с историей:

| Сигнал                   | Назначение                                          |
| ------------------------ | --------------------------------------------------- |
| `sessionStartedAt`       | ISO-время старта сессии                             |
| `sessionAnswers`         | `cardId → correct` (повторный ответ перезаписывает) |
| `sessionAnsweredCount`   | число отвеченных карточек                           |
| `sessionCorrectCount`    | число верных ответов                                |
| `sessionAccuracyPercent` | точность сессии, %                                  |

`CompletionSummaryService` использует эти сигналы для блока «сценарий» и
историю `LearningResultsStore` — для агрегатов урока/программы/курса.

## Связанные документы

- [DOMAIN.md](../PRODUCT/DOMAIN.md#модели) · [ARCHITECTURE.home.md](./ARCHITECTURE.home.md)
