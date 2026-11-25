# CourseBundle v5 — Educational Sharing Format

## Статус

> **Статус:** реализовано (G179)

## Обзор

**CourseBundle v5** — новый формат экспорта/импорта контента, использующий **Educational Sharing API** вместо локального pipeline.

### Ключевые отличия от v4

| Аспект             | v4 (CourseBundle)                                             | v5 (Educational Sharing)                                                                    |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Формат**         | Flat (courses[], programs[], lessons[])                       | Nested (course → programs → lessons → scenarios → cards)                                    |
| **Идентификаторы** | Numeric ID                                                    | `ref` (строковые ссылки, например `p0/l2/s1/c3`)                                            |
| **Обработка**      | Локальный pipeline (extract → normalize → enrich → serialize) | Серверный (backend собирает иерархию)                                                       |
| **Импорт**         | Один endpoint `/content/import` для всех                      | Персональный endpoint для каждого типа (`/courses/{id}/import`, `/programs/{id}/import`...) |
| **Предки**         | Фронтенд загружает ancestors вручную                          | Backend разрешает иерархию по `ref`                                                         |
| **Зависимости**    | `fetchAllEntities()` — dependency closure                     | Один запрос на entity — backend сам собирает                                                |

## API Endpoints

### Экспорт

| Действие          | Endpoint                                      | Ответ                     |
| ----------------- | --------------------------------------------- | ------------------------- |
| Экспорт курса     | `GET /api/v1/courses/{id}/export?format=v5`   | `ObjectResponse { data }` |
| Экспорт программы | `GET /api/v1/programs/{id}/export?format=v5`  | `ObjectResponse { data }` |
| Экспорт урока     | `GET /api/v1/lessons/{id}/export?format=v5`   | `ObjectResponse { data }` |
| Экспорт сценария  | `GET /api/v1/scenarios/{id}/export?format=v5` | `ObjectResponse { data }` |
| Экспорт карточки  | `GET /api/v1/cards/{id}/export?format=v5`     | `ObjectResponse { data }` |

### Импорт

| Действие         | Endpoint                             | Ответ                          |
| ---------------- | ------------------------------------ | ------------------------------ |
| Импорт курса     | `POST /api/v1/courses/{id}/import`   | `ContentSharingImportResponse` |
| Импорт программы | `POST /api/v1/programs/{id}/import`  | `ContentSharingImportResponse` |
| Импорт урока     | `POST /api/v1/lessons/{id}/import`   | `ContentSharingImportResponse` |
| Импорт сценария  | `POST /api/v1/scenarios/{id}/import` | `ContentSharingImportResponse` |
| Импорт карточки  | `POST /api/v1/cards/{id}/import`     | `ContentSharingImportResponse` |

## Формат v5 JSON

### Структура

```json
{
  "formatVersion": 5,
  "exportedAt": "2026-11-25T00:00:00.000Z",
  "scope": {
    "kind": "course",
    "ref": "c0",
    "title": "Название курса",
    "path": [{ "kind": "course", "ref": "c0", "title": "Курс" }],
    "ancestors": []
  },
  "root": {
    "kind": "course",
    "ref": "c0",
    "title": "Название курса"
  },
  "course": {
    "ref": "c0",
    "title": "Название курса",
    "description": "Описание",
    "languagePair": { "known": "ru", "learning": "zh" },
    "published": true,
    "programs": [
      {
        "ref": "p0",
        "title": "Программа 1",
        "lessons": [
          {
            "ref": "p0/l0",
            "title": "Урок 1",
            "scenarios": [
              {
                "ref": "p0/l0/s0",
                "title": "Сценарий 1",
                "cardSource": { "mode": "fixed" },
                "cards": [
                  {
                    "ref": "p0/l0/s0/c0",
                    "kind": "select",
                    "title": "Карточка 1",
                    "meta": { "pinyin": null, "tones": null }
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  "stats": {
    "programs": 1,
    "lessons": 1,
    "scenarios": 1,
    "cards": 1
  }
}
```

### Поля

#### Root

- `kind` — kind корневого узла (`course` | `program` | `lesson` | `scenario` | `card`)
- `ref` — file-local ref (например `c0`, `p0/l2/s1`)
- `title` — отображаемое название
- `detached` — true если корень detached (card в criteria-сценарии)

#### Scope

- `kind`, `ref`, `title` — корневой узел
- `path` — полный путь от курса до корня
- `ancestors` — path без последнего элемента
- `cardAttachment` — режим прикрепления карточки (`detached` | `cardSource`)

#### Course

- `ref` — file-local ref
- `languagePair` — `{ known, learning }` языковая пара
- `programs` — вложенные программы
- `author` — `{ login }` автор
- `authoring` — метаданные авторства
- `practiceSettings` — настройки практики

#### Program / Lesson / Scenario / Card

- `ref` — file-local ref в формате `p0/l0/s0/c0`
- Все доменные поля (title, description, published, slug, naturalKey, etc.)
- `prerequisiteRefs` — ссылки на prerequisite (для program/lesson)
- `cardSource` — источник карточек сценария (`{ mode }`)
- `cards` — вложенные карточки (для scenario)

## Обработка ошибок

| HTTP Status | Значение                                 | Сообщение пользователю                             |
| ----------- | ---------------------------------------- | -------------------------------------------------- |
| 400         | UNSUPPORTED_FORMAT_VERSION / BAD_REQUEST | «Неподдерживаемый формат или некорректный запрос.» |
| 401         | AUTH_REQUIRED                            | «Требуется авторизация.»                           |
| 403         | ACCESS_DENIED                            | «Недостаточно прав.»                               |
| 404         | NOT_FOUND                                | «Узел не найден.»                                  |
| 413         | PAYLOAD_TOO_LARGE                        | «Пакет слишком большой.»                           |
| 422         | VALIDATION_FAILED                        | «Пакет не прошёл валидацию.»                       |

## Warnings

### Локальные (frontend)

- `DETACHED_ROOT` — корень помечен detached, импорт будет пропущен
- `LANGUAGE_PAIR_INVALID` — языковая пара не задана или known === learning
- `EMPTY_COURSE` — курс не содержит программ
- `MISSING_TITLE` — узел не имеет названия

### Backend (ContentSharingImportWarning)

- `code` — машиночитаемый код
- `message` — человекочитаемое сообщение
- `path` — JSON-путь к проблемному полю
- `nodeId` — ID связанного узла

## Реализация

### Сервисы

- `V5SharingService` — обёртка над `EducationalSharingService`
- `parseV5Bundle()` — парсинг ответа API в `CourseBundleV5`
- `serializeV5Bundle()` — сериализация `CourseBundleV5` в Blob
- `generateV5Warnings()` — генерация предупреждений v5-пакета

### Интеграция

- `ExportService.export()` — ветка `bundleVersion === 'v5'`
- `ImportService.preview()` — обнаружение `formatVersion === 5`
- `ImportService.confirmImport()` — подтверждение v5-импорта

## Backward compatibility

- v4-экспорт/импорт продолжают работать
- Формат определяется автоматически: `formatVersion: 5` = v5, иначе legacy/v4
- Переключение на v5 через `bundleVersion: 'v5'`
