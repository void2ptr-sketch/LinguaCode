# Frontend plan: переход загрузки иероглифов на backend API

Область: `entities/chinese` — загрузка штриховых моделей иероглифов.
Связанные документы: [PLAN-BACKEND.hanzi-unified.md](PLAN-BACKEND.hanzi-unified.md) · [PLAN-BACKEND.hanzi-storage.md](PLAN-BACKEND.hanzi-storage.md) · [API-CONTRACT.md](../docs/API/API-CONTRACT.md:1) · [card-draw.md](../docs/CARDS/card-draw.md:1).

> **Статус:** этапы **0–2 реализованы**, этап 3 выполнен частично (PWA `dataGroups`, golden-фикстуры); прогрев по `glyph/manifest` не подключён. Флаг `useHanziApi` по умолчанию `false` — статика остаётся рабочим источником.
> Контракт синхронизирован с [`PLAN-BACKEND.hanzi-unified.md`](PLAN-BACKEND.hanzi-unified.md:1): namespace `/hanzi/glyph/**`, объектный `glyphs[]`, `?v={checksum}`.
> Реализация: `entities/chinese/api/` (`HanziApiService`, `toHanziCharacterJson`), ветвление и батч в [`HanziDataService`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:1).

---

## 0. Цель и границы

**Цель.** Перевести [`HanziDataService`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:33) с чтения статических файлов на backend API, не меняя публичный контракт сервиса для потребителей ([`DrawCanvasDataLoaderService`](../src/app/entities/card/ui/cards/draw-canvas/draw-canvas-data-loader.service.ts:17), проверка черт, радикалы).

**В границах:**

- новый API-клиент `HanziApiService` в `entities/chinese/api/` с базой `/api/v1/hanzi/glyph`;
- адаптер DTO бэкенда → [`HanziCharacterJson`](../src/app/entities/chinese/model/hanzi-character.types.ts:18);
- ветвление по feature-флагу `useHanziApi` в `HanziDataService`;
- батч-загрузка через `POST /hanzi/glyph/batch`;
- manifest через `GET /hanzi/glyph/manifest` с объектным `glyphs[]`;
- immutable-кэш через `?v={checksum}`;
- PWA-кэш, тесты, документация.

**Вне границ:**

- изменение canvas-логики, анимаций, проверки черт;
- удаление статики (остаётся fallback до отдельного решения);
- админский UI редактирования глифов;
- лексические карточки (`/hanzi/entry/**`, `readingKey`, `audio[]`) — отдельный план; draw-карточки их не используют.

---

## 1. Текущее состояние

| Элемент | Факт |
| --- | --- |
| Базовые пути | [`HANZI_ASSETS_BASE_PATH`](../src/app/entities/chinese/model/hanzi-character.types.ts:116) = `/assets/hanzi`, [`HANZI_RADICAL_ASSETS_BASE_PATH`](../src/app/entities/chinese/model/hanzi-character.types.ts:124) = `/assets/hanzi/radical` |
| URL-строитель | [`assetUrls()`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:58) — два URL на глиф |
| Загрузка | [`fetchCharacter()`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:167) — последовательно по двум URL, `404 → missing`, иначе `error` |
| Батч | [`loadCharacters()`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:139) — `Promise.all` одиночных `loadCharacter` |
| Кэш | `Map` + `inflight` + `HanziLoadState` в сервисе |
| PWA | [`ngsw-config.json`](../ngsw-config.json:32) — `assetGroup hanzi-stroke-data` (`/assets/hanzi/**/*.json`, lazy) |
| Тесты | [`hanzi-data.service.spec.ts`](../src/app/entities/chinese/lib/services/hanzi-data.service.spec.ts:1), golden-тесты через `fetch('/assets/hanzi/...')` в [`fetchGoldenHanziJson()`](../src/app/entities/chinese/lib/quiz/hanzi-golden-test.utils.ts:102) |

Ключевой инвариант: `HanziDataService` остаётся **фасадом кэша/состояний**; меняется только транспорт внутри.

---

## 2. Целевая архитектура

```mermaid
flowchart TB
  DC["DrawCanvasDataLoaderService"] --> HDS["HanziDataService<br/>cache + inflight + states"]
  HDS -->|useHanziApi = true| HAS["HanziApiService<br/>/api/v1/hanzi/glyph"]
  HDS -->|useHanziApi = false| ST["static /assets/hanzi"]
  HAS --> AD["hanzi-glyph-dto.adapter"]
  AD --> HDS
  HAS --> ORV["Orval client<br/>tag hanzi"]
```

Слои (FSD):

```
src/app/entities/chinese/
  api/
    hanzi-api.service.ts          # транспорт: GET glyph, POST glyph/batch, GET glyph/manifest
    hanzi-api.service.spec.ts
    hanzi-glyph-dto.adapter.ts    # HanziGlyphDto -> HanziCharacterJson
    index.ts
  model/
    hanzi-character.types.ts      # + HanziGlyphDto/HanziGlyphBatchResponse/HanziGlyphManifestDto, HANZI_GLYPH_API_PATH
  lib/services/
    hanzi-data.service.ts         # фасад: ветвление по флагу
```

Транспорт: предпочтительно сгенерированный Orval-клиент (`src/app/shared/api/generated/hanzi.ts`, тег `hanzi`) после появления контракта в OpenAPI. До генерации допустима ручная реализация на `HttpClient` + [`buildApiUrl()`](../src/app/shared/api/api-url.ts:11).

---

## 3. Контракт фронта с бэком

Источник истины — [`PLAN-BACKEND.hanzi-unified.md §4`](PLAN-BACKEND.hanzi-unified.md:1016). Фронт ожидает обёртку `ApiResponse<T> = { data: T }`.

### 3.1. Адаптер

```ts
// hanzi-glyph-dto.adapter.ts
export const toHanziCharacterJson = (dto: HanziGlyphDto): HanziCharacterJson => ({
  strokes: dto.strokes,
  medians: dto.medians,
  radStrokes: dto.radStrokes ?? undefined,
});
```

Требование: `HanziGlyphDto.strokes/medians/radStrokes` совпадают по смыслу с [`HanziCharacterJson`](../src/app/entities/chinese/model/hanzi-character.types.ts:18), поэтому [`buildHanziCharacterModel`](../src/app/entities/chinese/model/hanzi-character.model.ts:1) не меняется.

### 3.2. Транспорт

| Метод | Путь | Примечание |
| --- | --- | --- |
| `getGlyph(glyph, checksum?)` | `GET /hanzi/glyph/{glyph}` | `404` → `null`; при наличии `checksum` — `?v={checksum}` для immutable-кэша |
| `getGlyphs(glyphs)` | `POST /hanzi/glyph/batch` | чанки по 100, дедуп; ответ `{items, order, missing}` |
| `getManifest(params)` | `GET /hanzi/glyph/manifest?page=&pageSize=&sort=` | объектный `glyphs[]`, пагинация 1-based, `pageSize ≤ 300` |

Правила:

- `HanziApiService` **не кэширует** — кэш остаётся в `HanziDataService` (единственный источник правды по состояниям).
- `HanziApiService` не бросает исключения наружу на `404`; на `5xx`/network — пробрасывает, `HanziDataService` переводит в `error`.
- Таймаут запроса — через `timeout` оператора (`10s`), чтобы не висеть на медленном бэке.
- Поддерживать `If-None-Match` → `304` без тела; `ETag` для glyph — `checksum`.

### 3.3. DTO

`HanziGlyphDto` (один глиф):

```json
{
  "data": {
    "glyph": "文",
    "kind": "character",
    "strokes": ["M 420 777 Q 448 753 ... Z"],
    "medians": [[[390, 828], [485, 774]]],
    "radStrokes": null,
    "strokeCount": 4,
    "checksum": "9f2c...",
    "datasetVersion": "2026.12.1",
    "source": "MMAH",
    "updatedAt": "2026-12-04T15:44:00Z"
  }
}
```

`HanziGlyphBatchResponse` (объектный `items`, не массив):

```json
{
  "data": {
    "items": {
      "行": {
        "glyph": "行",
        "strokeCount": 6,
        "checksum": "9f2c...",
        "strokes": [],
        "medians": [],
        "radStrokes": []
      }
    },
    "order": ["行"],
    "missing": ["重"]
  }
}
```

`HanziGlyphManifestDto`:

```json
{
  "data": {
    "datasetVersion": "2026.12.1",
    "generatedAt": "2026-12-05T05:00:00Z",
    "count": 20992,
    "glyphs": [
      { "glyph": "行", "strokeCount": 6, "checksum": "9f2c..." }
    ],
    "page": 1,
    "pageSize": 300,
    "total": 20992,
    "checksum": "9f2c..."
  }
}
```

Правила батча:

- вход дедуплицируется, тримится, нормализуется в NFC;
- пустые строки отбрасываются; если после фильтра 0 глифов → `400 HANZI_EMPTY_REQUEST`;
- больше 100 → `400 HANZI_BATCH_TOO_LARGE`;
- отсутствующие глифы не роняют запрос: `missing[]`, ключ может отсутствовать в `items`;
- порядок результата — `order[]`, не полагаться на порядок ключей объекта.

### 3.4. Границы с lexicon

Draw-карточки используют только `/hanzi/glyph/**`. Лексические данные (`/hanzi/entry/**`, `readings[].readingKey`, `audio[]`, `senses[]`) в этот план не входят и не должны запрашиваться `HanziDataService`. Для будущих лексических карточек будет отдельный план/сервис.

---

## 4. Этапы миграции

### Этап 0. Подготовка (без изменения поведения)

1. Добавить `useHanziApi: boolean` в [`Environment`](../src/environments/environment.types.ts:1), выставить `false` в [`environment.ts`](../src/environments/environment.ts:1) и [`environment.production.ts`](../src/environments/environment.production.ts:3).
2. Добавить `HANZI_GLYPH_API_PATH = '/hanzi/glyph'` в модель, пометить `HANZI_ASSETS_BASE_PATH`/`HANZI_RADICAL_ASSETS_BASE_PATH` как fallback (`@deprecated` не ставить — статика ещё нужна).
3. Создать `HanziApiService` и адаптер + спеки (пока не подключены к `HanziDataService`).

**Критерий:** существующие тесты зелёные, поведение не изменилось.

### Этап 1. Одиночная загрузка через API

1. В [`fetchCharacter()`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:167) ветвление:
   - `useHanziApi === true` → `hanziApi.getGlyph(key, checksum?)`; `404 → missing`, ошибка → `error`;
   - `false` → текущий цикл по двум статическим URL.
2. Убрать radical-fallback в API-ветке (его делает сервер).
3. `assetUrls()` сохранить для статической ветки; добавить `apiGlyphUrl()` (внутренний, для логов).

**Критерий:** при включённом флаге в dev карточки draw/radicals работают; `404` даёт `missing`; сетевые ошибки — `error`; кэш и дедуп in-flight сохранены.

### Этап 2. Батч-загрузка

1. Переписать [`loadCharacters()`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:139):
   - фильтр/дедуп уже есть; добавить чанкование по 100;
   - `useHanziApi` → один `POST /hanzi/glyph/batch` на чанк;
   - `items[glyph]` отсутствует или глиф в `missing[]` → `state='missing'` в кэше;
   - порядок результата брать из `order[]`;
   - `false` → текущее поведение.
2. Сохранить `inflight`-дедупликацию: батч не должен дублировать одиночные запросы, находящиеся в полёте (объединять промисы по ключу глифа).

**Критерий:** для 3 глифов уходит 1 HTTP-запрос; повторный вызов не делает запросов; отсутствующие глифы не роняют результат.

### Этап 3. PWA и оффлайн

1. В [`ngsw-config.json`](../ngsw-config.json:41) добавить `dataGroups`:

```json
{
  "name": "hanzi-api",
  "urls": ["/api/v1/hanzi/**"],
  "cacheConfig": {
    "strategy": "freshness",
    "maxSize": 5000,
    "maxAge": "30d",
    "timeout": "5s"
  }
}
```

2. `assetGroup hanzi-stroke-data` **не удалять** — он остаётся fallback-ом и кэшем golden-тестов.
3. Прогрев по `GET /hanzi/glyph/manifest` при первом заходе в zh-курс (только при `useHanziApi`), с ограничением `pageSize ≤ 300`; `checksum` из `glyphs[]` использовать в `?v=` для immutable-кэша.
4. Manifest не блокирует старт приложения: ошибка/таймаут прогрева — только `warn`.

**Критерий:** оффлайн повторный заход открывает ранее загруженные иероглифы; manifest не блокирует старт приложения.

### Этап 4. Чистка и документация

1. Удалить неиспользуемую radical-ветку из `HanziDataService` **только после** стабилизации API-режима (отдельный PR, после N релизов).
2. Обновить [`docs/CARDS/card-draw.md`](../docs/CARDS/card-draw.md:103) — источник данных.
3. Добавить раздел «Иероглифы (`/hanzi/glyph`)» в [`API-CONTRACT.md`](../docs/API/API-CONTRACT.md:18) по образцу языковых пар.
4. Golden-тесты: ввести `HANZI_FIXTURES_BASE_PATH` (по умолчанию `/assets/hanzi`) в [`fetchGoldenHanziJson()`](../src/app/entities/chinese/lib/quiz/hanzi-golden-test.utils.ts:102), чтобы тесты не зависели от бэкенда.

**Критерий:** в коде не осталось мёртвых путей; документация соответствует поведению.

---

## 5. Карта изменений по файлам

| Файл | Изменение |
| --- | --- |
| [`src/environments/environment.types.ts`](../src/environments/environment.types.ts:1) | `+ useHanziApi: boolean` |
| [`src/environments/environment.ts`](../src/environments/environment.ts:1), [`environment.production.ts`](../src/environments/environment.production.ts:3) | `useHanziApi: false` → `true` по фазе |
| `src/app/entities/chinese/api/hanzi-api.service.ts` | новый: `getGlyph`, `getGlyphs`, `getManifest` |
| `src/app/entities/chinese/api/hanzi-glyph-dto.adapter.ts` | новый: DTO → `HanziCharacterJson` |
| `src/app/entities/chinese/api/index.ts` | экспорт |
| [`src/app/entities/chinese/model/hanzi-character.types.ts`](../src/app/entities/chinese/model/hanzi-character.types.ts:18) | `+ HanziGlyphDto`, `+ HanziGlyphBatchResponse`, `+ HanziGlyphManifestDto`, `+ HANZI_GLYPH_API_PATH` |
| [`src/app/entities/chinese/lib/services/hanzi-data.service.ts`](../src/app/entities/chinese/lib/services/hanzi-data.service.ts:167) | ветвление по флагу, batch, `order[]`, сохранение кэша/inflight |
| [`src/app/entities/chinese/lib/services/hanzi-data.service.spec.ts`](../src/app/entities/chinese/lib/services/hanzi-data.service.spec.ts:1) | тесты обоих режимов |
| [`ngsw-config.json`](../ngsw-config.json:41) | `dataGroups hanzi-api` |
| [`src/app/entities/chinese/lib/quiz/hanzi-golden-test.utils.ts`](../src/app/entities/chinese/lib/quiz/hanzi-golden-test.utils.ts:102) | параметризация base path |
| [`docs/API/API-CONTRACT.md`](../docs/API/API-CONTRACT.md:18), [`docs/CARDS/card-draw.md`](../docs/CARDS/card-draw.md:103) | документация |

---

## 6. Обработка ошибок и состояний

| Ситуация | API-режим | Статический режим (текущий) |
| --- | --- | --- |
| `200` с данными | `ready`, модель в кэш | `ready` |
| `404 HANZI_GLYPH_NOT_FOUND` | `missing`, отрицательный кэш в `HanziDataService` | `missing` после двух URL |
| `5xx` / сеть / таймаут | `error`, повторный вызов разрешён | `error` |
| `400 HANZI_INVALID_GLYPH` | `missing` + `logger.warn` (глиф не должен попадать в запрос) | — |
| `400 HANZI_BATCH_TOO_LARGE` / `HANZI_EMPTY_REQUEST` | `error` + `logger.warn` (баг клиента) | — |
| `429` | `error`, backoff на следующем вызове | — |
| `503 HANZI_DISABLED` | `error`; при включённом static-fallback — однократный переход на статику | — |

Правила:

- `missing` кэшируется навсегда в рамках сессии (как сейчас).
- `error` не кэшируется — повторный вызов пробует снова.
- Логирование через [`AppLoggerService`](../src/app/shared/logger/app-logger.service.ts:1), без спама: `warn` один раз на ключ.
- `304 Not Modified` не считается ошибкой и не сбрасывает кэш.

---

## 7. Тестирование

| Тест | Покрытие |
| --- | --- |
| `hanzi-api.service.spec.ts` | URL `/hanzi/glyph/...`, NFC/encode, `?v={checksum}`, batch-чанки, объектный `items` + `order[]` + `missing[]`, `404 → null`, `5xx → throw`, `304` |
| `hanzi-data.service.spec.ts` | флаг `false` — прежнее поведение (2 URL, radical fallback); флаг `true` — 1 запрос, `404 → missing`, кэш, дедуп in-flight |
| batch-тесты | 3 глифа → 1 POST; дубликаты схлопываются; >100 → чанки; порядок из `order[]` |
| manifest-тесты | объектный `glyphs[]`, `pageSize ≤ 300`, `checksum` используется в `?v=` |
| golden-тесты | работают с локальными фикстурами без сети |
| component-тесты | [`draw-canvas.component.spec.ts`](../src/app/entities/card/ui/cards/draw-canvas/draw-canvas.component.spec.ts:1) — без изменений, `HanziDataService` мокается |

Команды: `npm test`, `npm run lint`, `npm run build` (см. [`package.json`](../package.json:1)).

---

## 8. Rollout и rollback

| Шаг | Действие |
| --- | --- |
| 1 | `useHanziApi=false` в prod, `true` в dev — проверка на реальном бэке B0 |
| 2 | Канареечный релиз: `true` для внутренних пользователей / `?hanziApi=1` (если нужен override через localStorage — только для отладки) |
| 3 | Полное включение после суток без роста `error`-состояний |
| 4 | Удаление статики — отдельным релизом после B4 бэкенда |

**Rollback:** флаг в `false` + передеплой конфигурации; статика остаётся на месте, поэтому откат мгновенный и без миграции данных.

**Backend kill switch:** `hanzi.glyph.enabled=false` → `503 HANZI_DISABLED`; фронт при `useHanziApi=true` логирует `warn` и может однократно использовать статику.

**Метрики для решения:** доля `missing` по глифам курсов, доля `error`, p95 времени загрузки батча, число запросов на карточку, доля `304`.

---

## 9. Риски

| Риск | Митигация |
| --- | --- |
| Бэкенд отдаёт DTO, отличный от `HanziCharacterJson` | адаптер + контрактные тесты на реальном ответе B0 |
| `radStrokes` теряется при сериализации (`null` vs `undefined`) | адаптер нормализует в `undefined` |
| Рост latency из-за N+1 на карточках-словах | батч (этап 2) + Caffeine на бэке |
| Оффлайн-регрессия | `dataGroups` + сохранение `assetGroup` до этапа 4 |
| Дублирование запросов при переключении карточек | существующий `inflight` + объединение батча с одиночными промисами |
| Смена namespace `/hanzi/glyph/**` | зафиксирован в `HANZI_GLYPH_API_PATH`; старые пути не используются |
| `glyphs[]` стал объектным | типизировать `HanziGlyphManifestDto`, не парсить как `string[]` |
| `503 HANZI_DISABLED` | `error` + опциональный static-fallback |
| Лицензия Arphic | атрибуция остаётся на бэке; фронт ничего не удаляет |

---

## 10. Чеклист приёмки

- [x] `useHanziApi` добавлен в `Environment` и оба окружения; по умолчанию `false`.
- [x] `HANZI_GLYPH_API_PATH = '/hanzi/glyph'` добавлен; старые пути не используются.
- [x] `HanziApiService` реализует `getGlyph`/`getGlyphs`/`getManifest`, URL через `buildApiUrl`.
- [x] `getGlyph` поддерживает `?v={checksum}`; `304` трактуется как «нет изменений» (`null`), условный `If-None-Match` делегирован HTTP-кэшу браузера/PWA (ручной заголовок — R4-2 бэкенда).
- [x] `getGlyphs` ходит в `POST /hanzi/glyph/batch`, читает объектный `items`, `order[]`, `missing[]`.
- [x] `getManifest` ходит в `GET /hanzi/glyph/manifest`, типизирован `HanziGlyphManifestDto` с объектным `glyphs[]`.
- [x] Адаптер DTO → `HanziCharacterJson` покрыт тестами, `buildHanziCharacterModel` не изменён.
- [x] `HanziDataService` при `true` делает 1 запрос на глиф и 1 POST на батч, radical-fallback не выполняется.
- [x] `404 → missing`, `5xx → error`, `missing` кэшируется, `error` — нет.
- [x] In-flight дедупликация работает и для батча.
- [x] PWA `dataGroups.hanzi-api` добавлен; `assetGroup hanzi-stroke-data` сохранён как fallback. Ручная проверка оффлайна — за пределами автотестов.
- [ ] Прогрев по `glyph/manifest` не подключён (метод `getManifest` готов, авто-вызов при заходе в zh-курс — следующий шаг).
- [x] Golden-тесты не зависят от бэкенда (`HANZI_GOLDEN_FIXTURES_BASE_PATH`).
- [x] Документация обновлена: API-CONTRACT, card-draw.
- [x] Флаг выключен в prod; rollback — переключение `useHanziApi=false`.
- [x] Лексические `/hanzi/entry/**` и `readingKey` в `HanziDataService` не используются.
