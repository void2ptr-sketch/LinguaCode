# Hanzi Dictionary — карта экранов и общие правила макета

> **Статус:** макет (wireframe) в Pleco-парадигме, реализация не начата.
> **План:** [`PLAN-FRONTEND.hanzi-dictionary.md`](../../plans/PLAN-FRONTEND.hanzi-dictionary.md:1)
> **Контракт:** [`API-CONTRACT.md`](../API/API-CONTRACT.md:54)
> **Техдолг:** [`hanzi-dictionary-tech-debt.md`](./hanzi-dictionary-tech-debt.md:1)
> **Экраны:** [`search`](./hanzi-dictionary-search.md) · [`entry`](./hanzi-dictionary-entry.md) · [`lexeme`](./hanzi-dictionary-lexeme.md) · [`phrase`](./hanzi-dictionary-phrase.md) · [`radicals`](./hanzi-dictionary-radicals.md)

## 1. Назначение и границы макета

Макет описывает read-only словарь Hanzi в логике Pleco: **search-first**, компактные результаты, объединённый экран «поиск + статья» на планшете и десктопе, вкладки статьи и система ввода. При этом данные берутся только из текущего backend-контракта, а всё недоступное выносится в [`техдолг`](./hanzi-dictionary-tech-debt.md:1).

В границах макета:

- пять маршрутов `/dictionary/**`;
- Pleco-каркас: toolbar, список результатов, статья с вкладками;
- вкладки `DICT`, `STROKE`, `CHARS`, `SENTS`; `WORDS` скрыта до появления API;
- popup definition по иероглифу;
- система ввода: системная клавиатура, пиньинь-клавиатура, radical input;
- адаптивность mobile / tablet / desktop;
- состояния загрузки, пустой выдачи, ошибки, отсутствия записи и несобранного датасета;
- связь с реальными полями DTO.

Вне границ MVP (техдолг):

- handwriting, OCR, голосовой ввод;
- wildcard и mixed pinyin/character поиск;
- `WORDS` / коллокации;
- dictionary groups и пользовательские словари;
- flashcards, reader, OCR-модули;
- Cantonese/Jyutping.

## 2. Информационная архитектура

```mermaid
flowchart TD
  Search[/dictionary search + results] --> Detail[/dictionary/entry/:glyph or lexeme/:id]
  Detail --> Tabs[DICT / STROKE / CHARS / SENTS]
  Search --> Phrase[/dictionary/phrase]
  Search --> Radicals[/dictionary/radicals]
  Radicals --> Search
  Tabs -->|component chip| Detail
  Phrase -->|matched token| Detail
  History[local history] --> Search
  History --> Detail
```

| Маршрут | Экран | Назначение | Основной источник |
| --- | --- | --- | --- |
| `/dictionary` | Поиск + список | Ввод hanzi / пиньиня / определения, фильтры, результаты | `GET /hanzi/search`, `GET /hanzi/lexeme` |
| `/dictionary/entry/:glyph` | Статья иероглифа | Вкладки `DICT` / `STROKE` / `CHARS` / `SENTS` | `GET /hanzi/entry/{glyph}` |
| `/dictionary/lexeme/:id` | Статья слова | Те же вкладки для лексемы | `GET /hanzi/lexeme/{id}` |
| `/dictionary/phrase?text=` | Разбор фразы | Токенизация произвольного текста | `POST /hanzi/tokenize` |
| `/dictionary/radicals` | Радикалы | Каталог 214 радикалов → иероглифы по чертам | `GET /hanzi/radicals`, `GET /hanzi/search?radical=` |

На `≥ 768px` поиск и статья живут в одном master-detail экране. На mobile это два отдельных маршрута.

## 3. Общий каркас страницы

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [☰]  [ 人 / ren / человек ............................ ]  [C] [Фильтры]   │  toolbar
├──────────────────────────────────┬───────────────────────────────────────┤
│ РЕЗУЛЬТАТЫ (35%)                 │ СТАТЬЯ (65%)                          │
│ ┌──────────────────────────────┐ │  人  rén  [▶]  #52  HSK1              │
│ │ 人  rén            #52 HSK1  │ │  ─────────────────────────────────    │
│ │ человек; люди                │ │  [DICT] [STROKE] [CHARS] [SENTS]      │
│ └──────────────────────────────┘ │                                       │
│ ┌──────────────────────────────┐ │  DICT                                 │
│ │ 人民 rén mín       #310 HSK3 │ │  1. сущ. человек; люди                │
│ │ народ                        │ │  2. мест. кто-то                      │
│ └──────────────────────────────┘ │                                       │
│                                  │  CHARS                                │
│ [←] страница 1 из 2 [→]          │  [人 radical] [一 semantic]           │
└──────────────────────────────────┴───────────────────────────────────────┘
```

Правила каркаса:

- toolbar не уезжает при скролле; поиск доступен с любой статьи;
- слева — результаты, справа — статья; на mobile они разнесены по маршрутам;
- вкладки статьи меняют только правую часть, список остаётся;
- активная вкладка хранится в URL (`tab`);
- пустые вкладки и карточки не рендерятся;
- тяжёлые вкладки (`STROKE`, `SENTS`) грузятся лениво.

## 4. Вкладки статьи

| Вкладка | Что показывает | Данные | Когда скрыта |
| --- | --- | --- | --- |
| `DICT` | Значения, части речи, лицензии, история | `senses[]`, `source/license` | никогда, если статья найдена |
| `STROKE` | Порядок черт и метаданные глифа | `glyph/{glyph}`, `strokes/medians`, `graphicsAvailable` | `graphicsAvailable = false` |
| `CHARS` | Состав, варианты, связи | `components[]`, `variants[]`, `relations[]` | нет данных |
| `SENTS` | Примеры употребления | `senses[].examples[]` | нет примеров |
| `WORDS` | Коллокации и слова с глифом | API нет | всегда (техдолг BD-01) |

`CHARS` — честно неполная вкладка: в Pleco она включает «иероглифы, содержащие глиф», у нас только состав, варианты и связи.

### 4.1. Карточки внутри `DICT`

`DICT` сохраняет динамический движок: карточка рендерится только при наличии данных.

| Карточка | Условие | Источник |
| --- | --- | --- |
| Шапка | субъект найден | `HanziEntry` / `HanziLexeme` |
| Значения | `senses.length > 0` | `senses[]`, порядок по `senseOrder` |
| Уровни | `levels.length > 0` | `levels[]` |
| Аудио | `audio.length > 0` | `audio[]` |
| Источники и лицензии | есть `source` / `license` | entry, readings, components, senses, examples, audio, levels |
| История | есть локальная запись | `localStorage` |

Карточки «Примеры», «Состав», «Иероглиф», «Варианты», «Связи» переезжают в соответствующие вкладки и не дублируются в `DICT`.

### 4.2. Контекстные сдвиги

| Контекст входа | Что поднимается |
| --- | --- |
| `search-glyph` | `DICT` по умолчанию |
| `search-pinyin` | `DICT`, чтения выделены |
| `search-definition` | `DICT`, значения первыми |
| `radical` | `CHARS` или `STROKE` первыми |
| `component-link` | `CHARS` первым |
| `phrase-token` | `DICT`, затем `SENTS` |
| `history` | `DICT` + карточка истории |

## 5. Адаптивность

| Диапазон | Компоновка |
| --- | --- |
| Mobile `< 768px` | Отдельные маршруты поиска и статьи; toolbar sticky; вкладки горизонтально скроллятся; фильтры в bottom sheet; тапы ≥ 48×48 px |
| Tablet `768–1199px` | Master-detail: список 35–40 %, статья 60–65 %; вкладки в одну строку |
| Desktop `≥ 1200px` | Master-detail: список 30–35 %, статья 65–70 %; строка значений ≤ 70 символов |

Pleco-паттерн merged interface применяется на tablet и desktop; на mobile — раздельные экраны, как в Pleco на телефоне.

## 6. Состояния экранов

| Состояние | Поиск | Статья | Фраза | Радикалы |
| --- | --- | --- | --- | --- |
| `idle` | история, подсказки, радикалы | — | поле ввода и примеры | — |
| `loading` | skeleton-строки | skeleton шапки и вкладки | индикатор разбора | skeleton-сетка |
| `ready` | компактные результаты | шапка + вкладки | токены и детали | сетка 214 радикалов |
| `empty` | «Не найдено» + 3 шага | — | «Не удалось разобрать» | — |
| `not-found` | — | «записи нет» | — | — |
| `error` | повтор запроса | повтор, список сохраняется | повтор | повтор |
| `dataset-not-ready` | версия датасета | версия датасета | версия датасета | версия датасета |
| `offline` | кэш PWA или сообщение | кэш или сообщение | сообщение | кэш или сообщение |

Ошибка статьи не затирает список результатов; ошибка вкладки не скрывает шапку и другие вкладки.

## 7. URL-состояние

| Параметр | Экран | Значения | Назначение |
| --- | --- | --- | --- |
| `q` | поиск | строка | поисковый запрос |
| `mode` | поиск | `auto`, `hanzi`, `pinyin`, `definition` | режим ввода |
| `scheme` | поиск, статья | `pinyin`, `zhuyin`, `palladius` | система чтения |
| `system` | поиск | `HSK`, `TOCFL`, ... | система уровней |
| `version` | поиск | версия | версия уровней |
| `level` | поиск | уровень | фильтр |
| `radical` | поиск, радикалы | номер | фильтр по радикалу |
| `page` | поиск | 0-based | пагинация |
| `pageSize` | поиск | число | размер страницы |
| `sort` | поиск | `frequency`, `score` | сортировка |
| `tab` | статья | `dict`, `stroke`, `chars`, `sents` | активная вкладка |
| `text` | фраза | ≤ 2000 графем | текст разбора |
| `origin` | статья | `search-pinyin`, `component-link`, ... | контекстный сдвиг |

Правила:

- back/forward восстанавливает `q`, фильтры, `tab` и страницу;
- `q` и `text` кодируются через `encodeURIComponent`;
- пустой `q` не трактуется как «показать всё» до подтверждения контракта.

## 8. Данные и API

| Экран | Запросы | Форма ответа | Нормализация |
| --- | --- | --- | --- |
| Поиск | `hanziSearch`, `hanziLexemeSearch` | плоский `{items,page,pageSize,total,sort}`; `{data,total}` | `{items,total}` |
| Статья глифа | `hanziEntryGet`, `hanziEntryComponents`, `hanziEntryVariants`, `hanziEntryRelations`, `hanziEntryAudio` | `{data}`, `{items}` | массив или `null` |
| Popup definition | `hanziEntryBatch` | `{data:{items,order,missing}}` | по глифу |
| Статья слова | `hanziLexemeGet` | `{data}` | объект или `null` |
| Фраза | `hanziTokenize` | `{tokens}` | массив токенов |
| Радикалы | `hanziRadicalsList`, `hanziReferenceSystems` | `{data,total}`, `{systems}` | массив |
| Лицензии | `hanziEntryLicenseList`, `hanziGlyphLicenseList` | `{data,total}` | массив |

Ошибки:

- `404` (`HANZI_ENTRY_NOT_FOUND`, `HANZI_LEXEME_NOT_FOUND`) → «записи нет»;
- `400 HANZI_INVALID_GLYPH` → «некорректный иероглиф» + возврат к поиску;
- `400 HANZI_EMPTY_REQUEST` / `HANZI_BATCH_TOO_LARGE` → только лог;
- `503` токенизатора → «разбор временно недоступен»;
- `5xx` / сеть → ошибка с повтором;
- `HANZI_DATASET_NOT_READY` → «словарь ещё не собран» + версия датасета.

## 9. Навигация между экранами

- Строка результата → статья в правой панели (desktop/tablet) или отдельный маршрут (mobile).
- Чип состава → статья иероглифа.
- Токен фразы с `lexemeId` → статья лексемы.
- Токен-одиночный иероглиф → статья иероглифа.
- Токен без совпадения → `/dictionary?q={token}`.
- Радикал → `/dictionary?radical={number}`.
- Popup definition → временный overlay, без ухода со статьи.
- Из редактора карточек → `/dictionary?q={лексема}` обычной ссылкой.

## 10. Система ввода

| Способ | Статус | Где |
| --- | --- | --- |
| Системная клавиатура | Есть | toolbar |
| Пиньинь-клавиатура | Есть | раскрываемая панель под toolbar |
| Radical input | Есть частично | `/dictionary/radicals` |
| Handwriting | Техдолг FD-01 | кнопка не показывается |
| OCR / камера | Техдолг FD-02 | кнопка не показывается |
| Голосовой поиск | Техдолг FD-03 | кнопка не показывается |

Недостающие способы ввода не занимают место в toolbar и не имитируются.

## 11. Доступность и ввод

- toolbar и вкладки доступны с клавиатуры; фокус видим;
- `Enter` открывает первый результат, `ArrowDown/Up` двигают фокус, `Esc` закрывает панели;
- вкладки — `mat-tab-nav-bar` с `aria-selected`;
- popup definition закрывается `Esc`, фокус возвращается на иероглиф;
- тапы ≥ 48×48 px; на desktop hover не является единственным способом действия;
- аудио и анимация не запускаются автоматически;
- тоны — через `app-tone-colored-text` с учётом `UserPreferences.cjkLearning`.

## 12. Термины

| Термин | Значение |
| --- | --- |
| Hanzi / глиф | Один иероглиф |
| Lexeme / лексема | Слово или фраза с `id`, пиньинем и значениями |
| Reading | Чтение: pinyin / zhuyin / palladius |
| Sense | Значение с частью речи и примерами |
| Component | Составная часть глифа: radical / phonetic / semantic |
| Radical | Один из 214 радикалов Канси |
| Popup definition | Мини-статья по тапу на иероглиф |

## 13. Связанные документы

- [Поиск `/dictionary`](./hanzi-dictionary-search.md)
- [Статья иероглифа `/dictionary/entry/:glyph`](./hanzi-dictionary-entry.md)
- [Статья лексемы `/dictionary/lexeme/:id`](./hanzi-dictionary-lexeme.md)
- [Разбор фразы `/dictionary/phrase`](./hanzi-dictionary-phrase.md)
- [Каталог радикалов `/dictionary/radicals`](./hanzi-dictionary-radicals.md)
- [Техдолг после сверки с Pleco](./hanzi-dictionary-tech-debt.md)
- [План словаря](../../plans/PLAN-FRONTEND.hanzi-dictionary.md:1)
