# Two-Panel Layout (Rail) — Двухпанельный макет

> **Статус:** реализован, default layout
> **Компонент:** `src/app/widgets/main-layout/layouts/tablet-layout.component.ts`
> **Связанные документы:** [`desktop-layout.md`](./desktop-layout.md), [`mobile-layout.md`](./mobile-layout.md)

## Обзор

Rail-макет — контент-ориентированная оболочка без шапки и подвала. Три области: **primary rail** → **context panel** → **main content**.

```
┌───────────────────────────────────────────────────────────────────┐
│ Rail (Primary Nav)  │ Context Panel  │        Main Content        │
│                     │                │                            │
│  [LinguaCode]       │  Обучение      │  <router-outlet />         │
│  ────────────────── │  ──────────    │                            │
│  🏫 Обучение   ◀   │  • Карта       │                            │
│  ✏️ Создание        │  • Практика    │                            │
│  🛠 Админ           │  • Обучение    │                            │
│                     │  • Курсы       │                            │
│  ────────────────── │                │                            │
│  ⚙ Настройка        │                │                            │
│  ❓ Помощь          │                │                            │
│  ─────────────────  │                │                            │
│  [👤 Профиль]       │                │                            │
│  [◀ collapse]      │  [◀ collapse] │                            │
└─────────────────────┴────────────────┴────────────────────────────┘
```

## Зоны

| Зона              | Компонент                                    | Описание                                                         |
| ----------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| **Rail**          | `TabletLayoutComponent` (встроенный `<nav>`) | Primary rail: логотип, продуктовые режимы, профиль, collapse     |
| **Context Panel** | `TabletLayoutComponent` (встроенный `<nav>`) | Контекстная панель: заголовок режима, пункты навигации, collapse |
| **Main**          | `<router-outlet>`                            | Основной контент страницы                                        |

## Grid-структура

```scss
.tablet-layout {
  display: grid;
  grid-template-columns: var(--rail-width, 216px) var(--panel-width, 240px) 1fr;
  grid-template-areas: 'rail panel main';
  height: 100dvh;
  overflow: hidden;
}
```

## Параметры rail

| Параметр          | Значение               | Диапазон | Хранение                              |
| ----------------- | ---------------------- | -------- | ------------------------------------- |
| `--rail-width`    | `216px` (развёрнут)    | —        | `localStorage: layout_rail_collapsed` |
| collapsed         | `false`                | —        | `localStorage: layout_rail_collapsed` |
| collapsed width   | `72px` (только иконки) | —        | —                                     |
| keyboard shortcut | `[`                    | —        | —                                     |

## Параметры context panel

| Параметр          | Значение               | Диапазон          | Хранение                               |
| ----------------- | ---------------------- | ----------------- | -------------------------------------- |
| `--panel-width`   | `240px` (15rem)        | `208px` — `352px` | `localStorage: layout_panel_width`     |
| collapsed         | `false`                | —                 | `localStorage: layout_panel_collapsed` |
| collapsed width   | `72px` (только иконки) | —                 | —                                      |
| keyboard shortcut | `]`                    | —                 | —                                      |

## Режимы навигации (MODES)

Определены в `entities/layout/models/modes.ts`. Источник истины для IA.

### Структура режима

```typescript
type ModeDefinition = {
  code: 'learning' | 'authoring' | 'admin' | 'settings' | 'help';
  label: string;
  panelTitle: string;
  defaultRoute: string;
  redirectRoute: string;
  icon: string; // Material Symbol
  items: NavItem[];
  roles: string[]; // пустой = всем
  routePrefixes: string[];
  group: 'top' | 'bottom';
  alwaysAvailable?: boolean;
};
```

### Режимы

#### 1. Обучение (learning) — всегда доступен, top group

| Пункт          | Маршрут         | Иконка      |
| -------------- | --------------- | ----------- |
| Карта          | `/journey`      | `map`       |
| Практика       | `/cards/select` | `style`     |
| Обучение       | `/home`         | `school`    |
| Каталог курсов | `/courses`      | `menu_book` |

#### 2. Создание (authoring) — ROLE_AUTHOR, ROLE_ADMIN, top group

| Пункт              | Маршрут                 | Иконка         |
| ------------------ | ----------------------- | -------------- |
| Проводник контента | `/tools/content`        | `account_tree` |
| Языковые пары      | `/tools/language-pairs` | `swap_horiz`   |
| Карточки           | `/tools/cards`          | `style`        |
| Обратная связь     | `/help/feedback`        | `feedback`     |

> `/help/feedback` для `ROLE_AUTHOR`/`ROLE_ADMIN` классифицируется как
> «Создание» (префикс есть в `authoring.routePrefixes`), поэтому пункт
> остаётся активным во второй панели. Для обычного пользователя режим
> «Создание» недоступен — страница остаётся в «Помощи».

#### 3. Админ (admin) — ROLE_ADMIN, top group

| Пункт             | Маршрут  | Иконка        | Статус  |
| ----------------- | -------- | ------------- | ------- |
| Справочник языков | `/admin` | `translate`   | exists  |
| Пользователи      | `/admin` | `group`       | backlog |
| Логи              | `/admin` | `description` | backlog |
| Метрики           | `/admin` | `monitoring`  | backlog |

#### 4. Настройка (settings) — всегда доступен, bottom group

| Пункт         | Маршрут | Иконка      |
| ------------- | ------- | ----------- |
| Профиль       | `/user` | `person`    |
| Оформление    | `/user` | `palette`   |
| Языковые пары | `/user` | `translate` |
| Безопасность  | `/user` | `lock`      | backlog |

#### 5. Помощь (help) — всегда доступен, bottom group

| Пункт                  | Маршрут           | Иконка      | Статус  |
| ---------------------- | ----------------- | ----------- | ------- |
| Справка                | `/help`           | `menu_book` | exists  |
| Сценарии использования | `/help/scenarios` | `route`     | exists  |
| Горячие клавиши        | `/help`           | `keyboard`  | backlog |
| Обратная связь         | `/help/feedback`  | `feedback`  | exists  |

## Collapse-состояния

```
Rail:
  expanded  (216px) → иконки + текстовые лейблы
  collapsed (72px)  → только иконки + tooltip

Context Panel:
  expanded  (240px) → заголовок + иконки + текстовые лейблы
  collapsed (72px)  → только иконки + tooltip
```

Переключение:

- Кнопка collapse внизу rail / контекстной панели
- Горячие клавиши: `[` — rail, `]` — panel
- Состояние сохраняется в localStorage

## Focus Mode

Полностью скрывает rail и panel, разворачивая main content на всю ширину:

```scss
&--focus-mode {
  --rail-width: 0px;
  --panel-width: 0px;
  .rail,
  .context-panel {
    display: none;
  }
  .main-content {
    width: 100%;
  }
}
```

## Profile / Auth

| Состояние      | Поведение                                                   |
| -------------- | ----------------------------------------------------------- |
| Авторизован    | Аватар (иконка `person`) + имя → `matMenu`: Профиль / Выйти |
| Не авторизован | Иконка `login` + текст «Войти» → `routerLink="/login"`      |

## Responsive-поведение

| Breakpoint                | Rail             | Context Panel | Main             |
| ------------------------- | ---------------- | ------------- | ---------------- |
| `≥ 1200px` (desktop)      | 216px / 72px     | 240px / 72px  | 1fr              |
| `768px – 1199px` (tablet) | 72px (collapsed) | **скрыт**     | 1fr              |
| `< 768px` (mobile)        | **скрыт**        | **скрыт**     | 1fr (full width) |

```scss
/* Tablet: 768px – 1199px */
@media (max-width: 74.99rem) {
  .tablet-layout {
    grid-template-columns: 4.5rem 1fr;
    .context-panel {
      display: none;
    }
  }
}

/* Mobile: < 768px */
@media (max-width: 47.99rem) {
  .tablet-layout {
    grid-template-columns: 1fr;
    grid-template-areas: 'main' 'main';
    .rail,
    .context-panel {
      display: none;
    }
  }
}
```

## Responsive-логика (LayoutStore)

```typescript
const BREAKPOINTS = { mobile: 768, desktop: 1200 };

isMobile = signal<boolean>(innerWidth < 768);
isTablet = computed(!isMobile && !isBelow(1200));
isDesktop = computed(!isMobile && !isTablet);
```

Resize-листенер через `requestAnimationFrame` для throttling.

## Keyboard shortcuts

| Клавиша  | Действие                | Условие             |
| -------- | ----------------------- | ------------------- |
| `[`      | Toggle rail collapse    | Не в input/textarea |
| `]`      | Toggle panel collapse   | Не в input/textarea |
| `Escape` | (зависит от компонента) | —                   |

Проверка `isInInput()` — `INPUT`, `TEXTAREA`, `SELECT`, `contentEditable`.

## A11y

- Skip-link: `Перейти к основному контенту`
- Rail: `<nav aria-label="Режимы приложения">`
- Panel: `<nav aria-label="Раздел: {label}">`
- Main: `<main id="main-content" tabindex="-1">`
- Активные элементы: `[aria-current="page"]`
- Collapsed элементы: `matTooltip` с лейблом
- Collapse-кнопки: `aria-expanded`

## Связанные файлы

| Файл                                                       | Назначение                            |
| ---------------------------------------------------------- | ------------------------------------- |
| `widgets/main-layout/layouts/tablet-layout.component.ts`   | Shell-компонент                       |
| `widgets/main-layout/layouts/tablet-layout.component.html` | Template                              |
| `widgets/main-layout/layouts/tablet-layout.component.scss` | Grid, стили зон                       |
| `entities/layout/services/layout.store.ts`                 | Состояние rail/panel/modes            |
| `entities/layout/models/layout.types.ts`                   | Типы: ModeDefinition, NavItem         |
| `entities/layout/models/modes.ts`                          | Определения режимов (MODES, MODE_MAP) |
| `shared/layout/layout.service.ts`                          | Переключение classic/rail             |
