# Classic Layout — Классический макет

> **Статус:** реализован
> **Компонент:** `src/app/widgets/main-layout/layouts/desktop-layout.component.ts`
> **Связанные документы:** [`two-panel-layout.md`](./two-panel-layout.md), [`mobile-layout.md`](./mobile-layout.md)

## Обзор

Классический макет — традиционная трёхколоночная оболочка с шапкой, боковой панелью навигации, основным контентом и подвалом. Используется как `LayoutType = 'classic'`.

```
┌───────────────────────────────────────────────────────────┐
│                      app-main-header                      │
│  [Лого]  [Меню: Карточки] [Инструменты] [Помощь] [Профиль]│
├─────────────┬─────────────────────────────────────────────┤
│  Sidebar    │                  Main Content               │
│  Nav        │         <router-outlet />                   │
│             │                                             │
│  • Карта    │                                             │
│  • Практика │                                             │
│  • Обучение │                                             │
│  • Курсы    │                                             │
│             │                                             │
│─────────────│                                             │
│  • Профиль  │                                             │
│[◀ collapse]│                                             │
├─────────────┴─────────────────────────────────────────────┤
│                      app-main-footer                      │
└───────────────────────────────────────────────────────────┘
```

## Зоны

| Зона        | Компонент                        | Описание                                                                                   |
| ----------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| **Header**  | `MainHeaderComponent`            | Верхняя панель: логотип, 4 меню (`MenuCards`, `MenuTools`, `MenuHelp`, `MenuUser`)         |
| **Sidebar** | `SidebarNavigationLeftComponent` | Левая навигация: группы `learning`, `tools`, `admin`, `account` из `sidebar-nav-config.ts` |
| **Main**    | `router-outlet`                  | Основной контент страницы                                                                  |
| **Footer**  | `MainFooterComponent`            | Нижняя панель                                                                              |

## Grid-структура

```scss
.shell {
  display: grid;
  grid-template-areas:
    'header header'
    'nav    main'
    'footer footer';
  grid-template-columns: var(--nav-width) 1fr;
  grid-template-rows: auto 1fr auto;
  height: 100vh;
}
```

## Параметры

| Параметр        | Значение по умолчанию | Диапазон          | Хранение                          |
| --------------- | --------------------- | ----------------- | --------------------------------- |
| `--nav-width`   | `224px` (14rem)       | `160px` — `600px` | `localStorage: sidebar_width`     |
| collapsed       | `false`               | —                 | `localStorage: sidebar_collapsed` |
| collapsed width | `48px` (3rem)         | —                 | —                                 |

## Resize-handle

- Точечная ручка между sidebar и main content.
- Ширина зоны клика: `6px`.
- События: `mousedown` → `mousemove`/`mouseup` вне Angular zone.
- Визуализация: три точки (`::before`, `::after`, `span`), opacity 0 → 1 при hover/resize.

## Навигация (sidebar-nav-config.ts)

```
learning (все пользователи)
├── Карта          → /journey
├── Практика       → /cards/select
├── Обучение       → /home
└── Каталог курсов → /courses

tools (ROLE_AUTHOR, ROLE_ADMIN)
├── Проводник контента → /tools/content
├── Языковые пары      → /tools/language-pairs
└── Карточки           → /tools/cards

admin (ROLE_ADMIN)
└── Админ → /admin

account (все)
└── Профиль → /user
```

Группа `account` отделена от основного списка и прижата к низу sidebar
(над кнопкой collapse): верхний блок `navigation--main` скроллится, нижний
`navigation--bottom` закреплён у нижней границы панели.

## Адаптивность

| Breakpoint          | Поведение                                             |
| ------------------- | ----------------------------------------------------- |
| `≥ 768px` (desktop) | Sidebar слева, resize-handle активен                  |
| `< 768px` (mobile)  | Sidebar сверху (grid: 1 колонка), resize-handle скрыт |

```scss
@media (max-width: 768px) {
  .shell {
    grid-template-areas:
      'header'
      'nav'
      'main'
      'footer';
    grid-template-columns: 1fr;
  }
}
```

## Переключение layout

- `LayoutService.currentLayout` → `'classic'` | `'rail'`
- `LayoutService.switchLayout(layout)` — переключение + сохранение в `localStorage: app_layout`
- `MainLayoutComponent` рендерит `DesktopLayoutComponent` или `TabletLayoutComponent` через `@if`
- Default layout: `'rail'`

## Связанные файлы

| Файл                                                                   | Назначение          |
| ---------------------------------------------------------------------- | ------------------- |
| `widgets/main-layout/layouts/desktop-layout.component.ts`              | Shell-компонент     |
| `widgets/main-layout/layouts/desktop-layout.component.html`            | Template            |
| `widgets/main-layout/layouts/desktop-layout.component.scss`            | Grid, resize-handle |
| `widgets/main-header/main-header.component.ts`                         | Шапка               |
| `widgets/sidebar-navigation-left/sidebar-navigation-left.component.ts` | Навигация           |
| `widgets/sidebar-navigation-left/sidebar-nav-config.ts`                | Конфиг навигации    |
| `widgets/main-footer/main-footer.component.ts`                         | Подвал              |
| `shared/layout/layout.service.ts`                                      | Переключение layout |
