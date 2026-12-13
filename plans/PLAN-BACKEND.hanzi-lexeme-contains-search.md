# План бэкенда: подстрочный поиск лексем с частотной сортировкой

> **Статус: draft.** Контракт и индексы не реализованы.
> Связанные документы: [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:1) ·
> [`hanzi-dictionary-tech-debt.md`](../docs/DESIGN/hanzi-dictionary-tech-debt.md:82) (BD-04, BD-07) ·
> [`hanzi-dictionary-search.md`](../docs/DESIGN/hanzi-dictionary-search.md:1) ·
> фронтенд-план [`PLAN-FRONTEND.hanzi-lexeme-contains-search.md`](./PLAN-FRONTEND.hanzi-lexeme-contains-search.md:1).

## 0. Проблема и цель

Сейчас `GET /api/v1/hanzi/lexeme?text=撒` по контракту ищет **точный текст или фрагмент пиньиня**
([`hanzi-lexicon-api.service.ts:80`](../src/app/entities/chinese/api/hanzi-lexicon-api.service.ts:80)).
Поэтому по `撒` возвращается сама лексема `撒`, но не `撒谎`, `撒娇`, `撒旦` и другие слова,
содержащие этот иероглиф. Пользователь ожидает Pleco-подобную выдачу: все слова с `撒`,
отсортированные по частоте использования.

**Цель.** Научить бэкенд подстрочному поиску лексем с детерминированной сортировкой по
`frequencyRank`, пагинацией и общим `total`, не ломая текущих потребителей `exact`-поиска.

**Почему это задача бэкенда.** Лексемы хранятся только на сервере (`hanzi_*`), клиентского
индекса CC-CEDICT/Unihan в проекте нет — см. [`PLAN-FRONTEND.hanzi-dictionary.md:87`](./PLAN-FRONTEND.hanzi-dictionary.md:87).
Фронт не может перечислить все слова с `撒` без серверного поиска.

## 0.1. Правила проекта (обязательны при реализации)

> Единый источник правил — [`.continue/rules/`](../.continue/rules/CONTINUE.md:1)
> (см. [`CONTINUE.md`](../.continue/rules/CONTINUE.md:1)). При расхождении приоритет у него,
> а не у [`KODA.md`](../KODA.md:1) / [`.cursorrules`](../.cursorrules:1).

| Область | Правило | Источник |
| --- | --- | --- |
| Репозитории | Фронт — `/home/alex/workspace/Angular.LinguaCode`, бэк — `/home/alex/workspace/java.LinguaCode`. Бэк доступен **read-only**; изменения — только по явному запросу пользователя | `01.meta.01.agent-behavior.rule.md` |
| Контракт | [`docs/API/API-CONTRACT.md`](../docs/API/API-CONTRACT.md:1) — единственный источник истины. Изменение эндпоинта синхронно обновляет: контракт → API-сервис → порт → mock-интерцептор → conformance-тест | `05.business.05`, `05.business.06` |
| Не выдумывать | Если контракт не реализован — фиксировать как gap, а не придумывать форму ответа | `05.business.06.backend-coordination.rule.md` |
| OpenAPI | Спека обновляется **до** регенерации Orval во фронтенде; сгенерированные файлы вручную не правятся | `05.business.05.env-api-contract.rule.md` |
| Миграции | Индексы (`pg_trgm`, btree по `frequency_rank`) добавляются миграцией в том же PR, с rollback | `05.business.02.data-content.rule.md` |
| Безопасность | Не коммитить `.env`/секреты; экранировать `%`, `_`, `\` в `LIKE`; валидировать `match/sort/page/pageSize` | `05.business.01.security.rule.md` |
| Git | Ветка `NUMBER_description`, коммиты `[NUMBER_description] …`, merge `--no-ff`, ветки не удалять | `01.meta.03.git-workflow.rule.md` |
| Документация | Обновлять `API-CONTRACT.md`, `docs/DESIGN/hanzi-dictionary-search.md`, `docs/DESIGN/hanzi-dictionary-tech-debt.md`, `docs/INDEX.md`, `TASKS.md`; статусные маркеры | `01.meta.06.docs-conventions.rule.md` |
| Проверки | Сборка + unit/integration-тесты по правилам java-репозитория; `EXPLAIN ANALYZE` для нового запроса | `01.meta.05.verification-checklist.rule.md` |

## 1. Целевой контракт

### 1.1. `GET /api/v1/hanzi/lexeme`

| Параметр | Тип | Обязательный | Значение по умолчанию | Описание |
| --- | --- | --- | --- | --- |
| `text` | string | да | — | Запрос: иероглиф(ы), пиньинь. NFC + `trim`; `1..64` символа |
| `match` | enum | нет | `exact` | `exact` · `prefix` · `contains` |
| `sort` | enum | нет | `frequency` | `frequency` · `relevance` · `text` |
| `page` | int | нет | `0` | 0-based |
| `pageSize` | int | нет | `50` | `1..100` |

Правила:

- `match=exact` — **текущее поведение**, обратная совместимость сохраняется;
- `match=contains` — подстрока: `撒` → `撒`, `撒谎`, `撒娇`, `撒旦`; для латиницы — поиск по
  пиньиню без тонов (`sāhuǎng` и `sahuang` эквивалентны);
- `sort=frequency` — `frequency_rank ASC NULLS LAST`, затем `text ASC` (стабильный порядок);
- `sort=relevance` — по позиции вхождения/длине совпадения, затем `frequency_rank ASC`;
- `sort=text` — лексикографически по `text`;
- пустой/пробельный `text` → `{ data: [], total: 0 }` (как сейчас, без 400);
- для латиницы минимальная длина — 2 символа, для hanzi — 1 (валидация на сервере, 400 при нарушении).

### 1.2. Форма ответа

```json
{
  "data": [
    { "id": "...", "text": "撒谎", "pinyin": "sā huǎng", "glossLearning": "врать", "frequencyRank": 3120 },
    { "id": "...", "text": "撒娇", "pinyin": "sā jiāo", "glossLearning": "капризничать", "frequencyRank": 5400 }
  ],
  "total": 42,
  "page": 0,
  "pageSize": 50,
  "sort": "frequency"
}
```

- `data`/`total` — существующие поля, сохраняются;
- `page`/`pageSize`/`sort` — **аддитивные** поля; старые клиенты их просто игнорируют;
- `frequencyRank` должен присутствовать в `HanziLexeme` (в текущем DTO он есть —
  [`hanziLexeme.ts:15`](../src/app/shared/api/generated/models/hanziLexeme.ts:15)).

### 1.3. Ошибки

| Код | Когда |
| --- | --- |
| `400 INVALID_MATCH_MODE` | `match` вне enum |
| `400 INVALID_SORT` | `sort` вне whitelist |
| `400 INVALID_PAGE` | `page < 0` или `pageSize` вне `1..100` |
| `400 QUERY_TOO_LONG` | `text` длиннее 64 символов |

## 2. Данные и индексы

1. **Проверить заполнение `frequency_rank`.** Если у части лексем он `NULL`, слова уйдут в конец
   выдачи — согласовать с контент-командой. Пока правило `NULLS LAST` фиксируем в контракте.
2. **Индексы** (при PostgreSQL; при другой СУБД — зафиксировать альтернативу в плане миграции):
   - `pg_trgm` + GIN по `lower(text)` — для `contains`/`prefix`;
   - GIN по `pinyin_normalized` (если колонка есть/будет добавлена) — для поиска по пиньиню без тонов;
   - btree `(frequency_rank ASC NULLS LAST, text ASC)` — под сортировку и keyset-пагинацию.
3. **Экранирование** `%`, `_`, `\` в пользовательском вводе для `LIKE`/`ILIKE`.
4. При росте датасета — материализованное представление или `tsvector`-индекс; в MVP достаточно
   `pg_trgm` + `count(*)`.

## 3. Реализация

1. **Controller** `HanziLexemeController` — добавить `match`, `sort`, `page`, `pageSize` с
   `@Parameter`-аннотациями OpenAPI и примерами (`text=撒`, `match=contains`).
2. **Service** — валидация и whitelist `match`/`sort`; нормализация ввода (NFC, `trim`, lower-case
   для латиницы); вычисление `offset`; вызов репозитория и `count`.
3. **Repository** — один метод поиска страницы + `count` по тем же условиям. Для `contains` —
   `ILIKE '%' || :escaped || '%'`; для `prefix` — `ILIKE :escaped || '%'`; для `exact` — `=`.
4. **DTO** — расширить `HanziLexemeSearchParams`/ответ; поля аддитивные.
5. **OpenAPI** — обновить спецификацию; после мержа во фронтенде регенерировать Orval
   (в этом репозитории — `orval.config.ts`).

## 4. Тесты

- unit/service:
  - `match=contains`, `text=撒` → `撒谎`, `撒娇`, `撒旦`, `撒`;
  - `match=exact`, `text=撒` → только `撒` (обратная совместимость);
  - сортировка `frequency` при разных `frequencyRank`, `NULLS LAST`, tie-break по `text`;
  - `page=0/pageSize=2` и `page=1` → корректные срезы и `total`;
  - пустой `text` → пустой результат без ошибки;
  - спецсимволы `%`, `_` не расширяют выдачу;
  - латиница: `sāhuǎng` и `sahuang` дают одинаковый результат;
  - `400` на невалидные `match`, `sort`, `pageSize`.
- integration: `200` + схема ответа с `page/pageSize/sort`; `400`-коды.
- performance: `EXPLAIN ANALYZE` подтверждает использование trigram/btree-индекса.

## 5. Документы и приёмка

- [ ] `GET /hanzi/lexeme` принимает `match/sort/page/pageSize`, ответ содержит `total/page/pageSize/sort`.
- [ ] `match=exact` не меняет текущее поведение.
- [ ] `text=撒&match=contains&sort=frequency` возвращает все слова с `撒` по возрастанию `frequencyRank`.
- [ ] `pageSize` ограничен 100, `total` корректен на всех страницах.
- [ ] Пустой `text` → пустая выдача; невалидные параметры → `400`.
- [ ] Индексы созданы миграцией; запрос не делает seq scan на полном объёме.
- [ ] `API-CONTRACT.md` обновлён; в `hanzi-dictionary-tech-debt.md` BD-04/BD-07 отмечены как частично закрытые.
- [ ] OpenAPI-спека обновлена, фронтенд может регенерировать клиент.

## 6. Вне границ

- полнотекстовый поиск по определениям (`glossKnown`/`glossLearning`) — отдельный тикет;
- омофоны/`reading=` — BD-05;
- wildcard `?`/`*`, mixed pinyin+hanzi — BD-07/FD-04/FD-05;
- изменения UI — в фронтенд-плане.

## 7. Диаграмма

```mermaid
flowchart LR
  Client["GET /hanzi/lexeme?text=撒&match=contains&sort=frequency&page=0&pageSize=50"] --> Ctrl[Controller + validation]
  Ctrl --> Svc[Service: normalize + whitelist]
  Svc --> Repo[Repository: ILIKE + ORDER BY frequency_rank]
  Repo --> DB[(hanzi_lexeme + trigram GIN + btree)]
  Repo --> Resp["{ data, total, page, pageSize, sort }"]
```
