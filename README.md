# LinguaCode

**LinguaCode: языки в цифровую эпоху**

Приложение для исследования и изучения языков — от естественных до искусственных. Основная единица обучения — **карточка** (выбор ответа, запоминание, символы, звук, таймер, ввод с клавиатуры, рисование и др.). Карточки объединяются в **сценарии**, сценарии — в **уроки** и **программы**. Пользователь настраивает внешний вид и языковую пару; результаты обучения сохраняются локально.

Документация: [docs/INDEX.md](./docs/INDEX.md) · бизнес-идеи: [BUSINESS.md](./docs/PRODUCT/BUSINESS.md) · домен: [DOMAIN.md](./docs/PRODUCT/DOMAIN.md).

## Статус

**MVP реализован; активный бэклог G9g–G14.** Angular 22, 13 типов карточек, каталог с поиском и фильтрами по иерархии, Проводник контента (`/tools/content`) вместо отдельных страниц конструкторов, программы/уроки (CourseBundle), CJK/IPA-контент, Hanzi Engine для draw-карточек, режим фокуса (fullscreen), авторизация и ролевые зоны (`ROLE_USER` / `ROLE_AUTHOR` / `ROLE_ADMIN`).

Актуальный чеклист: [TASKS.md](./TASKS.md).

## Требования

| Инструмент  | Версия                |
| ----------- | --------------------- |
| Node.js     | 24 LTS (см. `.nvmrc`) |
| npm         | 10+                   |
| Angular CLI | 22+                   |
| Git         | 2.x                   |

## Быстрый старт

```bash
git clone git@github.com:void2ptr-sketch/LinguaCode.git
cd LinguaCode
npm install
npm start
```

Приложение будет доступно по адресу `http://localhost:4200`.

## Скрипты

| Команда                            | Описание                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm start`                        | Dev-сервер с hot reload                                                                             |
| `npm run build`                    | Сборка (development-конфигурация)                                                                   |
| `npm run build:prod`               | Production-сборка                                                                                   |
| `npm test`                         | Unit-тесты (Vitest)                                                                                 |
| `npm run test:coverage`            | Unit-тесты с отчётом покрытия                                                                       |
| `npm run test:ci`                  | Тесты в CI-режиме (без watch)                                                                       |
| `npm run lint`                     | ESLint                                                                                              |
| `npm run format`                   | Prettier (проверка)                                                                                 |
| `npm run format:fix`               | Prettier (запись)                                                                                   |
| `npm run verify`                   | format + lint + audit:fsd + audit:rules + check:imports + audit:barrels + sync:hanzi + build + test |
| `npm run audit:fsd`                | Проверка направлений импортов FSD                                                                   |
| `npm run audit:rules`              | Проверка соблюдения правил проекта                                                                  |
| `npm run check:imports`            | Проверка публичных импортов                                                                         |
| `npm run audit:barrels`            | Аудит barrel-файлов (`index.ts`)                                                                    |
| `npm run sync:hanzi`               | Синхронизация stroke-data для draw-карточек                                                         |
| `npm run export:content-seed`      | Экспорт пользовательского overlay → seed JSON                                                       |
| `npm run import:perl-idea`         | Импорт идеи Perl-интервью из Markdown                                                               |
| `npm run import:course-bundle`     | Импорт CourseBundle JSON в seed                                                                     |
| `npm run export:course-bundle`     | Экспорт курса в CourseBundle JSON                                                                   |
| `npm run generate:radicals-course` | Генерация курса радикалов + экспорт seed                                                            |
| `npm run export:course-pdf`        | Экспорт курса в PDF                                                                                 |
| `npm run generate:api`             | Генерация API-клиента из OpenAPI + патч                                                             |
| `npm run generate:api:local`       | Генерация API-клиента из локального OpenAPI                                                         |
| `npm run generate:api:direct`      | Загрузка OpenAPI с `localhost:8080` и генерация клиента                                             |

## Стек

- **Angular 22** — standalone-компоненты, без NgModule
- **TypeScript** — строгая типизация (`type`, не `interface`)
- **Angular Material** — UI-компоненты
- **SCSS** — стили; layout на CSS Grid (`grid-template-areas`)
- **Signal API** — управление состоянием (RxJS только для HTTP/WebSocket)
- **ESLint + Prettier** — линтинг и форматирование
- **jspdf + pdfkit** — экспорт курсов в PDF (`export:course-pdf`)
- **@angular/localize** — локализация (бэклог)

## Структура проекта (FSD)

```
src/app/
├── app/        # композиция: app.config, app.routes, provide-api, interceptors, sync, theme
├── pages/      # страницы-маршруты (*-page): auth, home, journey, card-select, course-catalog, content-explorer, card-editor, help, user, admin
├── widgets/    # layout и навигация: main-header, menu-*, sidebar-navigation-left, main-layout, main-footer, export-ui
├── features/   # изолированные фичи: card-select, card-editor, content-explorer, course-builder, course-catalog, home, journey, language-registry, learning-results, lesson-builder, program-builder, scenario-builder
├── entities/   # доменные слайсы: auth, card, chinese, content-hierarchy, content-seed, course, journey, language-pair, learning, lesson, phonetic, program, scenario, user
└── shared/     # доменно-агностичный код: api, export, logger, security, storage, sync, theme, types, ui, utils

public/data/                 # seed JSON + content-manifest.json
public/assets/hanzi/         # stroke-data для draw-карточек
src/environments/            # конфигурация окружения (environment.ts, environment.production.ts)
docs/                        # документация (оглавление: docs/INDEX.md)
```

## Архитектура

- **FSD (Feature-Sliced Design)** — 6 слоёв; импорты строго вниз (app → pages → widgets → features → entities → shared). Проверка: `node scripts/audit-fsd.mjs`.
- **Фичи** — изолированные модули в `features/`; фичи не импортируют друг друга; публичный API через `index.ts`.
- **Layout** — shell-приложение в `widgets/` (header, navigation, main-layout, footer).
- **Состояние** — сервисы на signals; загрузка и ошибки API — тоже через signals.
- **Контент** — системный seed (`ContentSeedRepository` + manifest) + пользовательский overlay (`UserContentOverlay` в `localStorage`).
- **Роутинг** — `app/app/app.routes.ts`; страницы в `pages/`, подключаются из меню в **header** и боковой **navigation**.

```
┌──────────────────────────────────────────────────────┐
│ header (menu-cards / tools / help / user)            │
├──────────┬───────────────────────────────────────────┤
│ nav      │ main-layout (router-outlet)               │
│ Карта    │                                           │
│ Практика │                                           │
│ Обучение │                                           │
│ Каталог  │                                           │
├──────────┴───────────────────────────────────────────┤
│ footer                                               │
└──────────────────────────────────────────────────────┘
```

Боковое меню (`sidebar-nav-config.ts`): **Карта** (`/journey`) · **Практика** (`/cards/select`) · **Обучение** (`/home`) · **Каталог курсов** (`/courses`); для авторов — **Проводник контента** (`/tools/content`), **Языковые пары** (`/tools/language-pairs`), **Карточки** (`/tools/cards`); для админа — **Админ** (`/admin`); **Профиль** (`/user`).

Детали: [ARCHITECTURE.md](./docs/PRODUCT/ARCHITECTURE.md) · [DOMAIN.md](./docs/PRODUCT/DOMAIN.md#модели)

## Разработка

### Git workflow

Полные правила: [GIT-RULES.md](./docs/PROCESS/GIT-RULES.md).

1. От актуальной `main` создать ветку `NUMBER_description` (например, `3_init-angular`).
2. Коммиты: `[NUMBER_description] краткое описание` — префикс совпадает с именем ветки.
3. После проверки сборки — merge commit в `main`; ветку не удалять.

### Lint и форматирование

```bash
npm run lint
npm run format
```

### Окружение

Конфигурация — `src/environments/environment.ts`. Файлы `.env`, ключи и пароли в репозиторий не коммитить.

## Roadmap

**MVP** — выполнен (см. [TASKS.md](./TASKS.md) §1–7).

**Текущий фокус**

- G9g — раздельные настройки отображения «задание» / «ответы» в `LexemeDisplay`
- G14h–j — layout практики (sidebar + mobile)
- G6 — локализация UI (`@angular/localize`)

**Бэклог**

- Backend API (production вместо mock interceptors)
- ASR / оценка произношения
- Экранная IPA-клавиатура

## Документация

- [Документация](./docs/INDEX.md) — оглавление
- [Бизнес-идеи](./docs/PRODUCT/BUSINESS.md) — продуктовое видение
- [Домен](./docs/PRODUCT/DOMAIN.md) — сущности, модели и терминология
- [Каталог карточек](./docs/COMMON/CARD-CATALOG.md) — индекс, поиск, пагинация
- [Поля карточек](./docs/COMMON/CARD-FIELD-GUIDE.md) — руководство по полям `Card`
- [Конструктор сценариев](./docs/FEATURES/SCENARIO-BUILDER.md) — масштабирование сценариев
- [Программы/уроки](./docs/FEATURES/COURSE-BUNDLE.md) — формат CourseBundle и импорт
- [Модальные диалоги](./docs/PATTERNS/MODAL-DIALOG.md) — архитектура диалогов редактора
- [Mock-данные](./docs/PROCESS/MOCK-DATA.md) — seed + overlay (localStorage)
- [CJK-контент](./docs/CONTENT/CJK-CONTENT.md) — иероглифы, пиньинь, тоны, полифония
- [IPA](./docs/CONTENT/PHONETIC-CONTENT.md) — фонетическая транскрипция
- [Задачи](./TASKS.md) — чеклист MVP и бэклога
- [Архитектура](./docs/PRODUCT/ARCHITECTURE.md) — технические решения
- [Git rules](./docs/PROCESS/GIT-RULES.md) — ветки, коммиты, merge
