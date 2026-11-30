# PDF-формат экспорта

> **Статус:** готово · **Связанные документы:** [EXPORT-IMPORT.md](../FEATURES/EXPORT-IMPORT.md) · [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md) · [INDEX.md](../INDEX.md)

Документ описывает браузерный экспорт узла иерархии (курс, программа, урок, сценарий или карточка) в PDF: структуру файла, двухпроходную вёрстку оглавления, модель якорей, геометрию кликабельных областей, рендеринг карточек и ограничения jsPDF. Серверный генератор [`scripts/export-course-pdf.mjs`](../../scripts/export-course-pdf.mjs) — отдельная реализация на pdfkit; сравнение приведено в [разделе 9](#9-сравнение-с-scriptsexport-course-pdfmjs).

## 1. Назначение и точки входа

PDF-экспорт формирует один файл для выбранного узла иерархии: титульная страница с оглавлением, затем по одной карточке на страницу. Область содержимого задаётся `ExportScope`; поддерживаются два режима — без ответов и с ответами.

| Точка входа                                                                                     | Что делает                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UI: **Экспорт → PDF без подсказок**                                                             | Действие `pdf-without-hints` в `ExportImportPanel`; вызывает `export(kind, id, 'pdf', { includeHints: false, scope })`                                                               |
| UI: **Экспорт → PDF с ответами**                                                                | Действие `pdf-with-hints`; вызывает `export(kind, id, 'pdf', { includeHints: true, scope })`                                                                                         |
| [`ExportService.exportCoursePdf()`](../../src/app/shared/export/services/export.service.ts:164) | Удобная обёртка для course-корня: `export('course', courseId, 'pdf', { includeHints: withHints })`                                                                                   |
| [`ExportService.export()`](../../src/app/shared/export/services/export.service.ts:108)          | Единая точка входа для всех kind: собирает поддерево, разрешает `scope`, запускает [`runExportPipeline()`](../../src/app/shared/export/core/export-pipeline.ts:54), скачивает `Blob` |
| [`ExportScope`](../../src/app/shared/export/types/export.types.ts:32)                           | `{ kind, id, title, ancestors? }` — корневой узел и названия предков; передаётся в `options.scope`                                                                                   |
| [`ExportOptions`](../../src/app/shared/export/types/export.types.ts:49)                         | Содержит `includeHints?: boolean` и `scope?: ExportScope`                                                                                                                            |

**Область содержимого (`ExportScope`):**

| Корень     | Что попадает в PDF                                                 |
| ---------- | ------------------------------------------------------------------ |
| `course`   | всё дерево курса (Course → Programs → Lessons → Scenarios → Cards) |
| `program`  | программа + её уроки, сценарии и карточки                          |
| `lesson`   | урок + его сценарии и карточки                                     |
| `scenario` | сценарий + его карточки                                            |
| `card`     | ровно одна карточка                                                |

Поток UI-событий описан в [EXPORT-IMPORT.md](../FEATURES/EXPORT-IMPORT.md); контракт `ExportScope` и его протягивание через пайплайн — в [ARCHITECTURE.export.md](../ARCHITECTURE/ARCHITECTURE.export.md#exportservice). Здесь фиксируется формат результата.

## 2. Пайплайн `extract → normalize → enrich → serialize`

Пайплайн доменно-агностичен: `ExportService` передаёт `entityKind`, `entityId`, формат, опции (включая `scope`) и полный набор сущностей, а формат PDF подключается через [`PdfFormatAdapter`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:235).

```mermaid
flowchart LR
  UI["UI: Экспорт → PDF"] --> SVC["ExportService.export()"]
  SVC --> SCOPES["scope = options.scope ?? deriveScope()"]
  SCOPES --> EX["extract: collectDependencyClosure"]
  EX --> NM["normalize"]
  NM --> EN["enrich: PdfFormatAdapter.enrich()"]
  EN --> FONT["fetch assets/fonts/DejaVuSansCondensed.ttf → base64"]
  FONT --> SER["serialize: buildPdfGenerationRequest() → generatePdf()"]
  SER --> BLOB["Blob + fileName"]
```

| Шаг             | Код                                                                                                                          | Результат                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `extract`       | `EntityAdapter.collectDependencyClosure()` в [`runExportPipeline()`](../../src/app/shared/export/core/export-pipeline.ts:54) | `context.entities`: `courses`, `lessons`, `scenarios`, `cards`                                                |
| `normalize`     | Встроен в `collectDependencyClosure()`; прогресс `normalizing`                                                               | Нормализованные сущности                                                                                      |
| `enrich`        | [`PdfFormatAdapter.enrich()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:245)                                    | `course?`, `root`, `rootKind`, `documentTitle`, `scope`, `stages`, `lessons`, `scenarios`, `cards`, `options` |
| Загрузка шрифта | [`export-pipeline.ts`](../../src/app/shared/export/core/export-pipeline.ts:92)                                               | `fontData` в base64 из `assets/fonts/DejaVuSansCondensed.ttf`                                                 |
| `serialize`     | [`PdfFormatAdapter.serialize()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:300)                                 | `ExportResult { format: 'pdf', blob, fileName }`                                                              |

`enrich()` root-agnostic: курс опционален. Заголовок документа берётся из `scope.title` (fallback — `root.title`, `course.title`, `'Экспорт'`), а `buildPdfGenerationRequest()` собирает универсальную модель оглавления через `buildPdfTocSections(cardEntries, lessons, scenarios, scope)` и имя файла `${sanitizePdfFileName(documentTitle)}.pdf`.

Для course-корня `enrich()` разбирает `course.authoring.idea` через [`parseIdeaStages()`](../../src/app/shared/export/formats/pdf/pdf-enricher.ts:40) и при отсутствии этапов генерирует их из структуры курса; для не-course корней этапы строятся из доступных уроков либо остаются пустыми. Фактическое оглавление PDF строится не из `stages`, а из универсальной модели секций: параметр `stages` в [`generatePdf()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:516) принимается, но [`renderTitlePage()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:736) его не использует. Это осознанное решение — оглавление всегда соответствует реальному порядку карточек.

Шрифт `DejaVuSansCondensed` загружается в `runExportPipeline()` и передаётся как `generationOptions.fontData`. Без него [`serialize()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:300) выбрасывает ошибку `fontData is required for PDF generation`; ошибка загрузки шрифта формулируется как «Не удалось загрузить шрифт для PDF-экспорта».

## 3. Структура PDF

```mermaid
flowchart TD
  P1["Страница 1..N: титул + оглавление; — i — на последней странице"] --> C1["Страница N+1: карточка 1, футер — 1 —"]
  C1 --> C2["Страница N+2: карточка 2, футер — 2 —"]
  C2 --> CN["... карточка i, футер — i —"]
```

| Элемент                 | Поведение                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| Титульная страница      | Название корневого узла (18 pt), подзаголовок «Оглавление» (10 pt)                                 |
| Оглавление              | `PdfTocLesson → PdfTocScenario → PdfTocCard`; при переполнении переносится на следующую страницу   |
| Страницы карточек       | Ровно одна карточка на страницу; страница карточки = `tocPages + i + 1`                            |
| Футер титула/оглавления | `— i —` по центру внизу последней страницы оглавления (рисуется один раз после рендера оглавления) |
| Футер карточки          | `— <номер> —` по центру, где номер — порядковый номер карточки, начиная с 1                        |

Заголовок документа и имя файла берутся из `scope.title` (fallback — `root.title`, `course.title`, `'Экспорт'`); имя файла — `${sanitizePdfFileName(title)}.pdf`. Поэтому титул одинаково корректен для course, program, lesson, scenario и card-корней.

### Состав оглавления

Оглавление строится функцией [`buildPdfTocSections()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:357) в универсальную модель `PdfTocLesson → PdfTocScenario → PdfTocCard`; [`renderTitlePage()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:736) только отрисовывает её:

| Уровень  | Стиль                      | Содержимое                     | Куда ведёт клик          |
| -------- | -------------------------- | ------------------------------ | ------------------------ |
| Урок     | 12 pt, `#333`              | Название урока                 | Первая карточка урока    |
| Сценарий | 9 pt, `#555`, отступ 10 pt | `• <сценарий> → с. <страница>` | Первая карточка сценария |
| Карточка | 7 pt, `#888`, отступ 30 pt | `‣ <вопрос> → с. <страница>`   | Сама карточка            |

Сценарии внутри урока сортируются по `scenario.order`. Строки урока и сценария дополнительно регистрируют якоря `lesson:<id>` и `scenario:<id>`. Якорь `lesson:*` используется кликабельным названием урока на странице карточки; `scenario:*` — fallback для закладок.

Для scenario/card-корней отсутствующие уровни синтезируются из `scope` (при необходимости — с синтетическими ключами `lesson:__<slug>` / `scenario:__<slug>`), поэтому оглавление всегда содержит хотя бы одну строку.

Карточки без `lessonId`/`scenarioId` не отбрасываются: они группируются в синтетические секции (`Без урока` / `Без сценария` либо названия из `scope.ancestors`).

При переполнении вызывается `doc.addPage()` и `y` сбрасывается в `MARGIN`. Условие переноса: `y + height > PAGE_HEIGHT - MARGIN - 20` (см. [раздел 5](#5-геометрия)).

## 4. Модель якорей и навигация

### Ключи и резолв

[`PdfAnchorKey`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:48) в коде — это `string`; ниже зафиксированы runtime-форматы ключей. Значение — [`PdfAnchor`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:51) `{ page, top }`, карта — [`PdfAnchorMap`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:59).

| Ключ                    | Кто создаёт                                                                                                                                                                       | `page` / `top`                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `toc`                   | [`generatePdf()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:516)                                                                                                 | Страница 1, `top = MARGIN`                  |
| `card:<cardId>`         | [`generatePdf()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:516)                                                                                                 | `tocPages + i + 1`, `top = MARGIN`          |
| `lesson:<lessonId>`     | [`buildPdfTocSections()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:357) / [`renderTitlePage()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:736) | Страница и `y` строки урока в оглавлении    |
| `scenario:<scenarioId>` | [`buildPdfTocSections()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:357) / [`renderTitlePage()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:736) | Страница и `y` строки сценария в оглавлении |

Для уровней без реального ID [`buildPdfTocSections()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:357) создаёт синтетические ключи `lesson:__<slug>` и `scenario:__<slug>`.

[`CardEntry`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:66) содержит `cardId` — стабильный ключ якоря и дедупликации. Поле `cardPage` удалено: страница вычисляется из `tocPages + i + 1`. Если у карточки нет `id`, [`buildPdfGenerationRequest()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:85) использует детерминированный fallback `card-${i}`.

Резолв `lessonId`/`scenarioId` для карточки:

1. Берётся `card.lessonId` / `card.scenarioId`.
2. Если поля нет — используется карта `title → id`, построенная по `lessons` и `scenarios`.
3. Если не найдено и это — fallback — берутся названия из `scope.ancestors` (`scenario`/`lesson`) либо `Без сценария`/`Без урока`; карточка при этом не отбрасывается.
4. Для сценариев при совпадении названий побеждает первый — поведение детерминировано; точный `id` всегда доступен в `card.scenarioId`.

### Порядок добавления аннотаций

1. `renderTitlePage()` рисует строки и складывает [`TocLink`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:85) с полями `key`, `x`, `y`, `width`, `height`, `tocPage`. Аннотации на этом шаге не добавляются.
2. `generatePdf()` рендерит все страницы карточек.
3. Только после этого перебираются `tocLinks`: для каждой строки вызывается `doc.setPage(link.tocPage)`, затем [`doc.link()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:408) с `{ pageNumber, top, magFactor: 'XYZ' }`.

`doc.link()` добавляет аннотацию на **текущую** страницу. Без `setPage(link.tocPage)` все ссылки оказались бы на первой странице, даже если строка оглавления нарисована на второй или третьей. `magFactor: 'XYZ'` фиксирует масштаб и позицию цели.

```mermaid
flowchart TD
  START["generatePdf()"] --> M1["Проход 1: measureDoc"]
  M1 --> M2["renderTitlePage(measureDoc, ..., [])"]
  M2 --> M3{"tocPages стабилизировались? не более 3 попыток"}
  M3 -- "нет" --> M1
  M3 -- "да" --> A["anchors: toc + card:<id>"]
  A --> R["Проход 2: реальный doc"]
  R --> T["renderTitlePage → tocLinks"]
  T --> C["для каждой карточки: addPage + renderCard"]
  C --> L["для каждого link: setPage(tocPage); doc.link(..., { pageNumber, top, magFactor: 'XYZ' })"]
  L --> O["buildOutline: заголовок scope → доступные уровни (урок → сценарий → карточка)"]
  O --> B["doc.output('blob')"]
```

### Закладки

[`buildOutline()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:658) строит иерархию закладок из универсальной модели секций через `doc.outline.add(...)` и включает [`createNamedDestinations`](../../src/app/shared/export/formats/pdf/jspdf.types.ts:36). Корневая закладка называется заголовком документа (`scope.title`), а уровни — это подмножество `Course → Program → Lesson → Scenario → Card`, доступное в модели секций. Плагин `outline` опционален: вызовы выполняются только при его наличии и обёрнуты в `try/catch`, чтобы отсутствие плагина не ломало генерацию. Закладка урока/сценария ведёт на страницу первой карточки; якоря `lesson:*` / `scenario:*` используются как fallback.

## 5. Геометрия

Константы определены в [`pdf-enricher.ts`](../../src/app/shared/export/formats/pdf/pdf-enricher.ts:17):

| Константа               | Значение                                | Назначение                     |
| ----------------------- | --------------------------------------- | ------------------------------ |
| `PDF_MARGIN` (`MARGIN`) | `40` pt                                 | Поля страницы                  |
| `PAGE_WIDTH`            | `595.28` pt                             | Ширина A4                      |
| `PAGE_HEIGHT`           | `841.89` pt                             | Высота A4                      |
| `CONTENT_WIDTH`         | `PAGE_WIDTH - MARGIN * 2` = `515.28` pt | Ширина контента                |
| `FONT_NAME`             | `DejaVuSansCondensed`                   | Имя зарегистрированного шрифта |

### Прямоугольник кликабельной строки

Строка оглавления измеряется в [`measureTocRow()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:228) и рисуется в [`drawTocRow()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:249):

```text
lineH  = fontSize × 1.3
height = lines.length × lineH
width  = max(getTextWidth(line) для каждой строки)
top    = baselineY − fontSize × 0.85
rect   = { x, y: top, width, height }
```

`0.85 × fontSize` — приблизительная высота подъёма глифов над базовой линией. `1.3 × fontSize` — межстрочный интервал, использованный при измерении и отрисовке. Значения берутся из тех же метрик шрифта, что и текст, поэтому кликабельная область совпадает с глифами при любом размере шрифта и числе строк.

### Перенос и футер

| Проверка                    | Формула                                             |
| --------------------------- | --------------------------------------------------- |
| Перенос строки оглавления   | `y + height > PAGE_HEIGHT - MARGIN - 20`            |
| Футер карточки: разделитель | `y = PAGE_HEIGHT - MARGIN - 14`                     |
| Футер карточки: номер       | `footerY = currentY + 8`, `— <pageNum> —` по центру |
| Футер оглавления            | `— i —` на `PAGE_HEIGHT - MARGIN - 5`               |

Магические смещения вроде `+12` или `−18` для кликабельной области не применяются: они не связаны с метриками шрифта и приводят к «плавающим» ссылкам при смене `fontSize` или количества строк. Единственные фиксированные отступы — декоративные (разделители, интервалы между блоками), они не участвуют в расчёте `rect`.

## 6. Карточки

[`renderCard()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:762) рисует шапку со ссылкой `← Оглавление`, название урока (кликабельно, если есть якорь `lesson:*`), разделитель, контент по `card.kind` и футер.

| `card.kind`                   | Рендерер                                                                                  | Вывод                                                   | `showHints`                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| `select`                      | [`renderSelectCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:116)     | Вопрос, «Ответы:», `optionsLearning`                    | Да: `✓` у правильного варианта и `✓ Правильный ответ: …` |
| `code-select`                 | [`renderCodeSelectCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:131) | `caption`, блок кода, варианты с языком                 | Да                                                       |
| `memory`                      | [`renderMemoryCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:204)     | Вопрос, «Пары:», пары `known ↔ learning`                | Нет                                                      |
| `symbol`                      | [`renderSymbolCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:238)     | Вопрос, «Символы:», `symbols`                           | Да                                                       |
| `sound`, `timed`, `reading`   | [`renderOptionCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:280)     | Вопрос, «Ответы:», `optionsLearning` или `optionsKnown` | Да                                                       |
| `keyboard`                    | [`renderKeyboardCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:327)   | Вопрос, «Допустимые ответы:»                            | Нет                                                      |
| `draw`                        | [`renderDrawCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:353)       | Вопрос, подсказка, значение                             | Нет                                                      |
| `tone`                        | [`renderToneCard()`](../../src/app/shared/export/formats/pdf/card-renderers.ts:373)       | Вопрос, слог, `toneOptions`                             | Да                                                       |
| `flip`, `cloze`, `code-trace` | [`describeCardForPdf()`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:162)  | Текстовое описание (может занимать несколько строк)     | Нет                                                      |
| неизвестный `kind`            | ветка `default`                                                                           | `[Неизвестный тип карточки: <kind>]`                    | Нет                                                      |

### Детерминированное перемешивание

Варианты ответов перемешиваются функцией `shuffle()` из [`card-renderers.ts`](../../src/app/shared/export/formats/pdf/card-renderers.ts:19) на базе `shuffleArray` и `hashSeed` из [`card-shuffle.util.ts`](../../src/app/entities/card/utils/card-shuffle.util.ts). Seed — `${card.id}-pdf`, поэтому один и тот же курс даёт одинаковый порядок вариантов при каждом экспорте. Правильный индекс пересчитывается после перемешивания через `indexOf` исходного правильного значения.

## 7. Режим «с ответами»

```mermaid
flowchart LR
  O["ExportOptions.includeHints"] --> E["enrich() → enriched.options"]
  E --> B["buildPdfGenerationRequest()"]
  B --> S["PdfGenerationOptions.showHints"]
  S --> G["generatePdf(..., options)"]
  G --> R["renderCard(..., showHints)"]
  R --> K["renderSelectCard / renderCodeSelectCard / renderSymbolCard / renderOptionCard / renderToneCard"]
  K --> H["✓ у правильного варианта + ✓ Правильный ответ: …"]
```

| Шаг | Код                                                                                                | Значение                                         |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1   | [`ExportOptions.includeHints`](../../src/app/shared/export/types/export.types.ts:16)               | `true` / `false` из UI                           |
| 2   | [`PdfFormatAdapter.enrich()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:176)          | Кладёт `options` в enriched-данные               |
| 3   | [`buildPdfGenerationRequest()`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:48)         | `showHints: Boolean(exportOptions.includeHints)` |
| 4   | [`PdfGenerationOptions.showHints`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:117) | Передаётся в `generatePdf()`                     |
| 5   | [`renderCard(..., showHints)`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:762)     | Прокидывается в рендереры                        |
| 6   | Рендереры                                                                                          | Рисуют `✓` и строку `✓ Правильный ответ: …`      |

При `showHints = false` префикс варианта — два пробела, строка правильного ответа не выводится. Для типов без вариантов (`memory`, `keyboard`, `draw`, `flip`, `cloze`, `code-trace`) режим не меняет вывод.

## 8. Ограничения и особенности

| Ограничение                    | Детали                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Нет named destinations в jsPDF | Публичный `link()` jsPDF 4.2.1 поддерживает только `url` или `pageNumber + top + magFactor`. Ветка `options.name` — мёртвый код: `this.annotations._nameMap` не существует. Поэтому per-card named destinations невозможны; используются destination `page + top` и outline-закладки. Для `/Dest (card:<uuid>)` нужна пост-обработка `pdf-lib`, которой в проекте нет. |
| Одна карточка = одна страница  | Контент карточки не переносится: длинный вопрос или много вариантов могут выйти за нижнюю границу. Это осознанное упрощение, совпадающее с серверным скриптом.                                                                                                                                                                                                         |
| Дубликаты заголовков           | Оглавление дедуплицирует карточки по `cardId`, а не по заголовку. Две карточки с одинаковым вопросом остаются двумя строками и ведут на разные страницы.                                                                                                                                                                                                               |
| Шрифт                          | Используется `DejaVuSansCondensed.ttf` из `public/assets/fonts/`. Он регистрируется в VFS и как `FONT_NAME`; без него экспорт завершается ошибкой.                                                                                                                                                                                                                     |
| Оглавление и `stages`          | `stages` из `authoring.idea` парсится в `enrich()`, но не влияет на фактическое оглавление — оно строится из универсальной модели секций (`buildPdfTocSections()`).                                                                                                                                                                                                    |
| Закладки                       | Плагин `outline` может отсутствовать; вызовы защищены проверкой и `try/catch`.                                                                                                                                                                                                                                                                                         |
| Стабилизация `tocPages`        | Измерение повторяется не более 3 раз: длина номеров страниц в оглавлении может изменить число страниц.                                                                                                                                                                                                                                                                 |
| `PdfAnchorKey`                 | В коде это `string`, а не union-тип. Форматы `toc`, `card:<uuid>`, `lesson:<id>`, `scenario:<id>`, а также синтетические `lesson:__<slug>` / `scenario:__<slug>` — runtime-конвенция.                                                                                                                                                                                  |
| `criteria`-сценарии            | Нет статических `cardIds`: в PDF попадает заголовок сценария и строка оглавления, но страниц карточек нет. Экспорт завершается успешно и не выбрасывает исключение.                                                                                                                                                                                                    |
| JSON и `ExportScope`           | `ExportScope` использует только PDF. JSON-экспорт остаётся course-scoped и не менялся.                                                                                                                                                                                                                                                                                 |
| `export()` без `scope`         | Прямой вызов `ExportService.export()` без `scope` получает минимальную корневую область, выведенную из загруженных сущностей; названия предков отдельно не запрашиваются.                                                                                                                                                                                              |
| Карточки без привязки          | Карточки без `lessonId`/`scenarioId` не отбрасываются — группируются в синтетические секции (`Без урока` / `Без сценария` или названия из `scope.ancestors`).                                                                                                                                                                                                          |

## 9. Сравнение с `scripts/export-course-pdf.mjs`

[`scripts/export-course-pdf.mjs`](../../scripts/export-course-pdf.mjs) — отдельный Node-генератор на pdfkit. Общего кода с браузерным экспортом нет.

| Аспект                  | Браузерный экспорт (jsPDF)                                              | [`scripts/export-course-pdf.mjs`](../../scripts/export-course-pdf.mjs) (pdfkit)          |
| ----------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Среда                   | Браузер, `shared/export/formats/pdf/`                                   | Node.js, `scripts/`                                                                      |
| Библиотека              | `jspdf` 4.2.1                                                           | `pdfkit`                                                                                 |
| Шрифт                   | `public/assets/fonts/DejaVuSansCondensed.ttf` → base64                  | Поиск системного шрифта с кириллицей (`registerCyrillicFont`)                            |
| Источник оглавления     | Структура выбранного узла: урок → сценарий → карточка                   | `authoring.idea`: этапы и вопросы, сопоставление с уроками по индексу                    |
| Навигация               | `doc.link(x, y, w, h, { pageNumber, top, magFactor: 'XYZ' })` + outline | `addNamedDestination('toc')`, `addNamedDestination('card-N')`, `annotate(..., { Dest })` |
| Именованные назначения  | Нет (ограничение jsPDF)                                                 | Да: `toc`, `card-N`                                                                      |
| Нумерация               | Титул/оглавление `— i —`; карточки `tocPages + i + 1`                   | Титул `— i —`; карточки `1..N`                                                           |
| Режим ответов           | `includeHints` → `showHints`                                            | Флаг `--hints`                                                                           |
| Перемешивание вариантов | Детерминированное, `${card.id}-pdf`                                     | Нет, исходный порядок                                                                    |
| Имя файла               | `<title>.pdf` (заголовок корневого узла, санитизируется)                | `public/data/export/<course-id>[.hints].pdf`                                             |
| Запуск                  | UI / `ExportService`                                                    | `node scripts/export-course-pdf.mjs [--hints] <course-id>`                               |

## 10. Ручная проверка

- [ ] **Оглавление на 2+ страницах.** Взять курс с большим числом карточек; убедиться, что строки оглавления переносятся, а футер `— i —` есть на последней странице оглавления.
- [ ] **Клик по центру строки.** Клик по тексту урока/сценария/карточки открывает соответствующую страницу.
- [ ] **Клик по краям строки.** Клик у левого и правого края текста (в пределах рассчитанной ширины) также срабатывает; клик ниже/выше текста не срабатывает.
- [ ] **`← Оглавление`.** Со страницы карточки ссылка возвращает на страницу 1 (титул/оглавление).
- [ ] **Панель закладок.** В PDF-просмотрщике видна иерархия `Курс → Урок → Сценарий → Карточка`; переход по закладке открывает нужную страницу.
- [ ] **Две карточки с одинаковым вопросом.** Обе строки присутствуют в оглавлении и ведут на разные страницы.
- [ ] **Экспорт без ответов.** Нет `✓` и строки `✓ Правильный ответ: …`.
- [ ] **Экспорт с ответами.** У правильного варианта есть `✓`, под вариантами — `✓ Правильный ответ: …`.
- [ ] **Детерминированность.** Повторный экспорт того же курса даёт одинаковый порядок вариантов.

## 11. Исходники и тесты

| Файл                                                                                    | Что смотреть                                                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`pdf-serializers.ts`](../../src/app/shared/export/formats/pdf/pdf-serializers.ts:308)  | `generatePdf`, `renderTitlePage`, `renderCard`, `renderFooter`, типы якорей и `TocLink`    |
| [`pdf-adapter.ts`](../../src/app/shared/export/formats/pdf/pdf-adapter.ts:48)           | `PdfFormatAdapter.enrich/serialize`, `buildPdfGenerationRequest`                           |
| [`pdf-enricher.ts`](../../src/app/shared/export/formats/pdf/pdf-enricher.ts:17)         | `PDF_MARGIN`, `PAGE_WIDTH`, `PAGE_HEIGHT`, `CONTENT_WIDTH`, `FONT_NAME`, `parseIdeaStages` |
| [`card-renderers.ts`](../../src/app/shared/export/formats/pdf/card-renderers.ts:116)    | Рендереры по `card.kind`, `showHints`, перемешивание                                       |
| [`jspdf.types.ts`](../../src/app/shared/export/formats/pdf/jspdf.types.ts:25)           | Типы jsPDF, `jsPDFOutline`, `createNamedDestinations`                                      |
| [`pdf-adapter.spec.ts`](../../src/app/shared/export/formats/pdf/pdf-adapter.spec.ts:40) | Тесты `cardId`, fallback `card-0`, `includeHints → showHints`                              |
| [`export-pipeline.ts`](../../src/app/shared/export/core/export-pipeline.ts:53)          | Загрузка шрифта и передача `generationOptions`                                             |
| [`export.service.ts`](../../src/app/shared/export/services/export.service.ts:157)       | `exportCoursePdf()`                                                                        |
| [`export.types.ts`](../../src/app/shared/export/types/export.types.ts:16)               | `ExportOptions.includeHints`                                                               |
| [`export-course-pdf.mjs`](../../scripts/export-course-pdf.mjs:139)                      | Серверный аналог на pdfkit                                                                 |
