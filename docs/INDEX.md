# Документация LinguaCode

Оглавление документов репозитория.

## Обзор проекта

| Документ                  | Описание                             |
| ------------------------- | ------------------------------------ |
| [README.md](../README.md) | Обзор, стек, запуск, структура папок |
| [TASKS.md](../TASKS.md)   | Чеклист MVP и бэклога (G0–G17…)      |

## Продукт и домен

| Документ                                           | Описание                                                        |
| -------------------------------------------------- | --------------------------------------------------------------- |
| [BUSINESS.md](./PRODUCT/BUSINESS.md)               | Бизнес-идеи, миссия, ценность для пользователя                  |
| [DOMAIN.md](./PRODUCT/DOMAIN.md)                   | Доменная модель: сущности, типы, иерархия контента              |
| [FEEDBACK-POLICY.md](./PRODUCT/FEEDBACK-POLICY.md) | Политика Feedback: роли, зоны ответственности, статусы, правила |
| [LANGUAGE-PAIR.md](./FEATURES/LANGUAGE-PAIR.md)    | Пара языков known → learning, G7–G8, Learning Home              |
| [COURSE-CPP.md](./DATA/COURSE-CPP.md)              | Курс C++ Complete Course: структура, сценарии, карточки         |
| [FILE-FORMATS.md](./DATA/FILE-FORMATS.md)          | Форматы seed-файлов и CourseBundle v4 (ID-less)                 |

## Техническая документация

| Документ                                                                              | Описание                                                                           |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [ARCHITECTURE.md](./PRODUCT/ARCHITECTURE.md)                                          | Обзор: слои, layout, роутинг, signals, API, офлайн-кэширование                     |
| [ARCHITECTURE.core.md](./ARCHITECTURE/ARCHITECTURE.core.md)                           | Бывший `core`: карта переноса в entities/shared/widgets                            |
| [ARCHITECTURE.shared.md](./ARCHITECTURE/ARCHITECTURE.shared.md)                       | CardHost, pickers, lexeme, pagination                                              |
| [ARCHITECTURE.content-hierarchy.md](./ARCHITECTURE/ARCHITECTURE.content-hierarchy.md) | Каскад «пара → курс → программа → урок → сценарий»: данные из таблиц, виджет, mock |
| [ARCHITECTURE.card-select.md](./ARCHITECTURE/ARCHITECTURE.card-select.md)             | Практика `/cards/select`                                                           |
| [ARCHITECTURE.home.md](./ARCHITECTURE/ARCHITECTURE.home.md)                           | Dashboard `/home`                                                                  |
| [ARCHITECTURE.journey.md](./ARCHITECTURE/ARCHITECTURE.journey.md)                     | Путь обучения (`journey map`)                                                      |
| [ARCHITECTURE.content-explorer.md](./ARCHITECTURE/ARCHITECTURE.content-explorer.md)   | Проводник контента `/tools/content` (дерево иерархии)                              |
| [ARCHITECTURE.card-editor.md](./ARCHITECTURE/ARCHITECTURE.card-editor.md)             | Редактор `/tools/cards`                                                            |
| [ARCHITECTURE.scenario-builder.md](./ARCHITECTURE/ARCHITECTURE.scenario-builder.md)   | Сценарии: диалог и store в Проводнике контента                                     |
| [ARCHITECTURE.course.md](./ARCHITECTURE/ARCHITECTURE.course.md)                       | Курсы, программы и каталог                                                         |
| [ARCHITECTURE.program.md](./ARCHITECTURE/ARCHITECTURE.program.md)                     | Учебные треки (`Program`)                                                          |
| [ARCHITECTURE.lesson.md](./ARCHITECTURE/ARCHITECTURE.lesson.md)                       | Уроки (`Lesson`)                                                                   |
| [ARCHITECTURE.export.md](./ARCHITECTURE/ARCHITECTURE.export.md)                       | Подсистема экспорта/импорта: pipeline, CourseBundle v1–v4, node-scoped экспорт     |
| [ARCHITECTURE.learning-results.md](./ARCHITECTURE/ARCHITECTURE.learning-results.md)   | Прогресс и `LearningResult`                                                        |
| [ARCHITECTURE.user.md](./ARCHITECTURE/ARCHITECTURE.user.md)                           | Профиль пользователя и настройки                                                   |
| [ARCHITECTURE.roles-zones.md](./ARCHITECTURE/ARCHITECTURE.roles-zones.md)             | Роли и зоны доступа: ROLE_USER, ROLE_AUTHOR, ROLE_ADMIN                            |
| [ARCHITECTURE.roles-ui.md](./ARCHITECTURE/ARCHITECTURE.roles-ui.md)                   | UI по ролям: меню, виджеты, guards, шаблоны                                        |
| [ARCHITECTURE.subscription.md](./ARCHITECTURE/ARCHITECTURE.subscription.md)           | Подписки, тарифы, уровни доступа, монетизация                                      |

## Карточки

| Документ                                            | Описание                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- |
| [CARD-CATALOG.md](./COMMON/CARD-CATALOG.md)         | Индекс карточек, поиск, пагинация, API                          |
| [CARD-FIELD-GUIDE.md](./COMMON/CARD-FIELD-GUIDE.md) | Сравнительная таблица полей `Card` и компонентов форм редактора |
| [card-select.md](./CARDS/card-select.md)            | `select` — выбор одного ответа                                  |
| [card-code-select.md](./CARDS/card-code-select.md)  | `code-select` — выбор фрагмента кода                            |
| [card-memory.md](./CARDS/card-memory.md)            | `memory` — сопоставление пар                                    |
| [card-symbol.md](./CARDS/card-symbol.md)            | `symbol` — символы                                              |
| [card-sound.md](./CARDS/card-sound.md)              | `sound` — аудио                                                 |
| [card-timed.md](./CARDS/card-timed.md)              | `timed` — ограничение по времени                                |
| [card-keyboard.md](./CARDS/card-keyboard.md)        | `keyboard` — ввод с клавиатуры                                  |
| [card-draw.md](./CARDS/card-draw.md)                | `draw` — рисование иероглифов                                   |
| [card-tone.md](./CARDS/card-tone.md)                | `tone` — тоны                                                   |
| [card-reading.md](./CARDS/card-reading.md)          | `reading` — чтение                                              |
| [card-flip.md](./CARDS/card-flip.md)                | `flip` — переворот                                              |
| [card-cloze.md](./CARDS/card-cloze.md)              | `cloze` — пропуск в тексте                                      |
| [card-code-trace.md](./CARDS/card-code-trace.md)    | `code-trace` — трассировка кода                                 |

## Фичи

| Документ                                              | Описание                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| [CARD-SELECT.md](./FEATURES/CARD-SELECT.md)           | Выбор карточек и тренировка `/cards/select`: session flow, learning zone        |
| [FEEDBACK.md](./FEATURES/FEEDBACK.md)                 | Обратная связь: виджет, история, панели автора/админа                           |
| [CARD-CATALOG.md](./COMMON/CARD-CATALOG.md)           | Каталог карточек в редакторе: индекс, поиск, пагинация                          |
| [EDITOR-UX.md](./FEATURES/EDITOR-UX.md)               | UX редактора карточек (G12)                                                     |
| [CONTENT-EXPLORER.md](./FEATURES/CONTENT-EXPLORER.md) | Проводник контента `/tools/content`: дерево иерархии, CRUD, экспорт             |
| [SCENARIO-BUILDER.md](./FEATURES/SCENARIO-BUILDER.md) | Сценарии: `ScenarioCardSource`, диалог, Проводник контента                      |
| [COURSE-BUILDER.md](./FEATURES/COURSE-BUILDER.md)     | Конструктор курсов: dialog CRUD, вкладки формы, экспорт                         |
| [PROGRAM-BUILDER.md](./FEATURES/PROGRAM-BUILDER.md)   | Конструктор программ: dialog CRUD для треков внутри курсов                      |
| [LESSON-BUILDER.md](./FEATURES/LESSON-BUILDER.md)     | Конструктор уроков: dialog CRUD для уроков внутри программ                      |
| [COURSE-CATALOG.md](./FEATURES/COURSE-CATALOG.md)     | Каталог курсов `/courses`: обзор, прогресс, пагинация, вкладки                  |
| [COURSE-BUNDLE.md](./FEATURES/COURSE-BUNDLE.md)       | Перенос пользовательского курса в общий каталог                                 |
| [HOME.md](./FEATURES/HOME.md)                         | Главная `/home`: Learning Dashboard, roadmap, прогресс                          |
| [JOURNEY.md](./FEATURES/JOURNEY.md)                   | Карта обучения `/journey`: интерактивная карта контента, аналитика              |
| [EXPORT-IMPORT.md](./FEATURES/EXPORT-IMPORT.md)       | GUI: экспорт, импорт, экспорт-закладки, preview + confirm; JSON v4 по умолчанию |

## Форматы и данные

| Документ                                             | Описание                                                                     |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| [COURSE-BUNDLE-V4.md](./FORMATS/COURSE-BUNDLE-V4.md) | Полный контракт CourseBundle v4 (ID-less): типы, `ref`, импорт, валидация    |
| [PDF-FORMAT.md](./FORMATS/PDF-FORMAT.md)             | PDF-экспорт курса: структура, оглавление, якоря, закладки, ограничения jsPDF |
| [FILE-FORMATS.md](./DATA/FILE-FORMATS.md)            | Форматы seed-файлов и CourseBundle v4                                        |
| [COURSE-CPP.md](./DATA/COURSE-CPP.md)                | Курс C++ Complete Course                                                     |

## Паттерны и архитектура

| Документ                                                    | Описание                                              |
| ----------------------------------------------------------- | ----------------------------------------------------- |
| [PATTERN-DIRTY-STATE.md](./PATTERNS/PATTERN-DIRTY-STATE.md) | Паттерн отслеживания несохранённых изменений в формах |
| [MODAL-DIALOG.md](./PATTERNS/MODAL-DIALOG.md)               | Архитектура модальных диалогов                        |

## Дизайны оболочек (Layouts)

| Документ                                        | Описание                                                        |
| ----------------------------------------------- | --------------------------------------------------------------- |
| [desktop-layout.md](./DESIGN/desktop-layout.md) | Классический десктопный макет: header + sidebar + main + footer |
| [tablet-layout.md](./DESIGN/tablet-layout.md)   | Двухпанельный (Rail) макет: primary rail + context panel        |
| [mobile-layout.md](./DESIGN/mobile-layout.md)   | Адаптивные состояния обоих layout-ов (< 768px)                  |

## Дизайн словаря Hanzi (wireframes)

| Документ                                                                | Описание                                                             |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [hanzi-dictionary-screens.md](./DESIGN/hanzi-dictionary-screens.md)     | Карта экранов, Pleco-каркас, вкладки статьи, адаптивность, состояния |
| [hanzi-dictionary-search.md](./DESIGN/hanzi-dictionary-search.md)       | Поиск `/dictionary`: ввод, фильтры, группы «Слова» и «Иероглифы»     |
| [hanzi-dictionary-entry.md](./DESIGN/hanzi-dictionary-entry.md)         | Статья иероглифа `/dictionary/entry/:glyph`: карточки, порядок черт  |
| [hanzi-dictionary-lexeme.md](./DESIGN/hanzi-dictionary-lexeme.md)       | Статья лексемы `/dictionary/lexeme/:id`: значения, состав, аудио     |
| [hanzi-dictionary-phrase.md](./DESIGN/hanzi-dictionary-phrase.md)       | Разбор фразы `/dictionary/phrase`: токенизация и переходы            |
| [hanzi-dictionary-radicals.md](./DESIGN/hanzi-dictionary-radicals.md)   | Radical input: 214 радикалов и иероглифы с выбранным радикалом       |
| [hanzi-dictionary-tech-debt.md](./DESIGN/hanzi-dictionary-tech-debt.md) | Техдолг после сверки с Pleco: что берём, что откладываем, приоритеты |

## Дизайн словаря IPA (wireframes)

| Документ                                                                        | Описание                                                                |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [ipa-dictionary-screens.md](./DESIGN/ipa-dictionary-screens.md)                 | Карта экранов `/dictionary/ipa`, каркас, вкладки, роли, адаптивность    |
| [ipa-dictionary-legend.md](./DESIGN/ipa-dictionary-legend.md)                   | Легенда: термины, поясняющий слой, простые объяснения и синонимы поиска |
| [ipa-dictionary-vowel-pivot.md](./DESIGN/ipa-dictionary-vowel-pivot.md)         | Гласные, настенная таблица `/vowel/pivot`                               |
| [ipa-dictionary-vowel-grid.md](./DESIGN/ipa-dictionary-vowel-grid.md)           | Гласные, сетка `/vowel/grid`                                            |
| [ipa-dictionary-consonant-pivot.md](./DESIGN/ipa-dictionary-consonant-pivot.md) | Согласные, настенная таблица `/consonant/pivot`                         |
| [ipa-dictionary-consonant-grid.md](./DESIGN/ipa-dictionary-consonant-grid.md)   | Согласные, сетка `/consonant/grid`                                      |
| [ipa-dictionary-other-symbols.md](./DESIGN/ipa-dictionary-other-symbols.md)     | Прочие знаки `/consonant/other-symbols`                                 |
| [ipa-dictionary-nonpulmonic.md](./DESIGN/ipa-dictionary-nonpulmonic.md)         | Непульмонические согласные `/consonant/nonpulmonic`                     |
| [ipa-dictionary-suprasegmental.md](./DESIGN/ipa-dictionary-suprasegmental.md)   | Тоны и супрасегменталы `/suprasegmental`                                |
| [ipa-dictionary-phonemes.md](./DESIGN/ipa-dictionary-phonemes.md)               | Все фонемы `/phoneme`                                                   |
| [ipa-dictionary-inventory.md](./DESIGN/ipa-dictionary-inventory.md)             | Инвентарь глифов `/inventory`                                           |
| [ipa-dictionary-segment.md](./DESIGN/ipa-dictionary-segment.md)                 | Сегментация IPA `/segment`                                              |
| [ipa-dictionary-check.md](./DESIGN/ipa-dictionary-check.md)                     | Сверка фонем `/check` для авторов и админов                             |
| [ipa-dictionary-check-summary.md](./DESIGN/ipa-dictionary-check-summary.md)     | Сводка сверки `/check/summary`                                          |
| [ipa-dictionary-orphans.md](./DESIGN/ipa-dictionary-orphans.md)                 | Символы вне инвентаря `/check/orphans`                                  |
| [ipa-dictionary-coverage.md](./DESIGN/ipa-dictionary-coverage.md)               | Покрытие инвентаря `/check/coverage`                                    |

## Контент и локализация

| Документ                                             | Описание                                       |
| ---------------------------------------------------- | ---------------------------------------------- |
| [CJK-CONTENT.md](./CONTENT/CJK-CONTENT.md)           | Иероглифы, пиньинь, жуинь, Палладия, тоны (G9) |
| [PHONETIC-CONTENT.md](./CONTENT/PHONETIC-CONTENT.md) | IPA и фонетическая транскрипция (G10)          |

## API и интеграции

| Документ                                                         | Описание                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------------- |
| [API-CONTRACT.md](./API/API-CONTRACT.md)                         | HTTP API: эндпоинты, обёртки, ошибки                       |
| [BACKEND-TICKETS.cards.md](./API/BACKEND-TICKETS.cards.md)       | Тикеты бэкенду по карточкам                                |
| [BACKEND-TICKETS.feedback.md](./API/BACKEND-TICKETS.feedback.md) | ТЗ бэкенду по Feedback: контракты, миграции, проверки прав |
| [SWAGGER-MIGRATION.md](./DECISIONS/SWAGGER-MIGRATION.md)         | Решение о миграции на Swagger/OpenAPI и генерацию клиента  |

## Процесс разработки

| Документ                               | Описание                                    |
| -------------------------------------- | ------------------------------------------- |
| [GIT-RULES.md](./PROCESS/GIT-RULES.md) | Ветки, коммиты, merge                       |
| [MOCK-DATA.md](./PROCESS/MOCK-DATA.md) | Seed + overlay, mock-интерсепторы, загрузка |

## Системные отчёты и changelog

| Документ                                                              | Описание                              |
| --------------------------------------------------------------------- | ------------------------------------- |
| [RULES-CHANGELOG.md](./CHANGELOG/RULES-CHANGELOG.md)                  | История изменений правил проекта      |
| [CPP-IMPORT-REPORT.md](./SYSTEM/CPP-IMPORT-REPORT.md)                 | Отчёт по импорту C++-курса            |
| [CPP-QUESTIONS-IMPROVEMENT.md](./SYSTEM/CPP-QUESTIONS-IMPROVEMENT.md) | Предложения по улучшению C++-вопросов |

## Формат

- Кодировка: **UTF-8** (без BOM).
- Язык: **русский** (идентификаторы кода — как в исходниках).

## Быстрая навигация по темам

- **Объект изучения vs карточка (компоненты, затенение известного)** — [BUSINESS.md § Объект и карточка](./PRODUCT/BUSINESS.md#объект-изучения-и-карточка)
- **Иерархия Card → Scenario → Lesson → Program → Course** — [DOMAIN.md § Иерархия](./PRODUCT/DOMAIN.md#иерархия-контента) · [BUSINESS.md § Иерархия](./PRODUCT/BUSINESS.md#иерархия-учебного-контента)
- **«Курс» vs программа (`Course`) vs трек (`Program`)** — [DOMAIN.md § Термины](./PRODUCT/DOMAIN.md#термины-не-путать-курс-course-и-program) · [LANGUAGE-PAIR.md](./FEATURES/LANGUAGE-PAIR.md)
- **Dashboard `/home` и практика `/cards/select`** — [DOMAIN.md § Learning Home](./PRODUCT/DOMAIN.md#learning-home-g13)
- **Модели TypeScript** — [DOMAIN.md § Модели](./PRODUCT/DOMAIN.md#модели)
- **Уровень подготовки в профиле** — [DOMAIN.md § UserPreferences](./PRODUCT/DOMAIN.md#сущности) · `learning-proficiency.types.ts`
- **Цвета тонов (Dummit 2008)** — [CONTENT/CJK-CONTENT.md § Цветовая маркировка](./CONTENT/CJK-CONTENT.md#цветовая-маркировка-тонов)
- **Структура `src/app`** — [ARCHITECTURE.md § Слои приложения](./PRODUCT/ARCHITECTURE.md#слои-приложения-fsd)
- **Роли и доступ** — [ARCHITECTURE.roles-zones.md](./ARCHITECTURE/ARCHITECTURE.roles-zones.md) · [ARCHITECTURE.roles-ui.md](./ARCHITECTURE/ARCHITECTURE.roles-ui.md)
