# Mobile Layout — Мобильный макет

> **Статус:** спецификация согласована; реализация — адаптив (partial)
> **Источник:** [`plans/PLAN-DESIGN-LAYOUT.md`](../../plans/PLAN-DESIGN-LAYOUT.md) § 5
> **Связанные документы:** [`classic-layout.md`](./classic-layout.md), [`two-panel-layout.md`](./two-panel-layout.md)

## Обзор

Мобильный макет — **отдельный компонент** `MobileLayoutComponent`, который рендерится при ширине `< 768px` вместо `ClassicLayoutComponent` и `RailLayoutComponent`.

Каркас отличается от desktop: rail и контекстная панель заменяются **верхней полосой режимов** и **нижней контекстной навигацией**.

```
Desktop (Rail):                     Mobile:
┌────────┬───────┬────────┐         ┌──────────────────────┐
│  Rail  │ Panel │  Main  │         │  Top bar: [L][O][C]  │
│        │       │        │         ├──────────────────────┤
└────────┴───────┴────────┘         │    Main Content      │
                 ←              ←   │  <router-outlet />   │
                                    ├──────────────────────┤
                 ←              ←   │ Bottom nav: [K][G]   │
                 ←              ←   └──────────────────────┘
```

## Breakpoints и архитектура

| Диапазон | Название | Каркас | Компонент |
|----------|----------|--------|-----------|
| `< 48rem` (до 768 px) | Mobile | Top bar + bottom nav + sheet | `MobileLayoutComponent` (отдельный) |
| `48rem – 74.99rem` (768–1199 px) | Tablet | Свёрнутый icon-rail + drawer | `RailLayoutComponent` (responsive) |
| `≥ 75rem` (от 1200 px) | Desktop | Rail + panel + main | `RailLayoutComponent` / `ClassicLayoutComponent` |

## Переключение layout-ов

`MainLayoutComponent` выбирает компонент по layout-сервису и ширине экрана:

```typescript
template: `
  @if (layoutService.isClassic() && !layoutStore.isMobile()) {
    <app-classic-layout />
  } @else if (layoutService.isRail() && !layoutStore.isMobile()) {
    <app-rail-layout />
  } @else {
    <app-mobile-layout />
  }
`
```

- `LayoutService.currentLayout` — `'classic'` | `'rail'` (localStorage)
- `LayoutStore.isMobile` — `signal<boolean>(innerWidth < 768)`
- Mobile layout рендерится всегда при `isMobile()`, независимо от выбранного layout
- `LayoutStore` хранит состояние rail/panel, но mobile layout использует свой store

## Текущее состояние реализации

### Classic → Mobile

```
Desktop (≥ 768px):              Mobile (< 768px):
┌──────────────────────────┐    ┌──────────────────────┐
│      app-main-header     │    │  app-main-header     │
├──────────┬───────────────┤    ├──────────────────────┤
│ Sidebar  │  Main Content │    │  app-sidebar-nav     │
│          │               │    ├──────────────────────┤
│          │               │    │  Main Content        │
│          │               │    │  <router-outlet />   │
├──────────┴───────────────┤    ├──────────────────────┤
│      app-main-footer     │    │  app-main-footer     │
└──────────────────────────┘    └──────────────────────┘
```

### Rail → Mobile (текущая реализация)

```
Desktop (≥ 1200px):         Tablet (768–1199px):     Mobile (< 768px):
┌────────┬───────┬────────┐ ┌─────┬────────────────┐ ┌──────────────────────┐
│  Rail  │ Panel │  Main  │ │ Rail│    Main        │ │  Main Content        │
│ 216px  │ 240px │  1fr   │ │ 72px│      1fr       │ │  <router-outlet />   │
│        │       │        │ │     │                │ │                      │
└────────┴───────┴────────┘ └─────┴────────────────┘ └──────────────────────┘
```

## Спецификация мобильного макета (из плана)

### Верхняя полоса режимов

```
┌──────────────────────────────────────────────┐
│ Logo   Обучение  Создание  Админ  …   ru→zh  │  высота 56 px
│ [L]      [O]      [C]       [A]        👤    │
└──────────────────────────────────────────────┘
```

| Параметр | Значение |
|----------|----------|
| Высота | `3.5rem` (56 px) + `env(safe-area-inset-top)` |
| Логотип слева | Знак `32px`; слово «LinguaCode» скрывается при `< 30rem` |
| Центр | Горизонтально прокручиваемая лента режимов |
| Справа | Chip активной пары (`ru → zh`) + аватар профиля |

**Лента режимов:**

| Параметр | Значение |
|----------|----------|
| Иконка | `20px` |
| Подпись | `0.6875rem` |
| Высота пункта | `2.75rem` |
| Активный режим | Pill с `--mat-sys-primary-container` |
| Авто-скролл | Активный режим прокручивается в видимую область |
| Визуальный эффект | Мягкое затухание по краям ленты |

### Нижняя контекстная навигация

```
┌──────────────────────────────────────────────┐
│   [K]       [G]         [B]         [T]      │
│  Карта    Практика    Обучение    Каталог    │  высота 64 px
└──────────────────────────────────────────────┘
```

| Параметр | Значение |
|----------|----------|
| Высота | `4rem` (64 px) + `env(safe-area-inset-bottom)` |
| Пункты | Иконка `24px` + подпись `0.6875rem` |
| Состав | Совпадает с контекстной панелью desktop |
| 1–4 пункта | Все видны |
| 5+ пунктов | 4 пункта + «Ещё» |
| Активный пункт | Pill `primary-container`, иконка filled, `aria-current="page"` |

### Состояния нижней панели

| Состояние | Триггер | Визуально | Поведение |
|-----------|---------|-----------|-----------|
| Default | 1–4 пункта | Все видны | Активный подсвечен |
| Overflow | 5+ пунктов | 4 + «Ещё» | «Ещё» → sheet |
| Active in overflow | Активный не входит в видимые | «Ещё» с точкой-индикатором | В шапке sheet — активный пункт |
| Sheet open | Тап по «Ещё» или chip | Sheet + scrim | Фокус-трап, `Esc`, свайп вниз |
| Keyboard open | Фокус в поле ввода | Панель скрыта | Возвращается после blur |
| Short viewport | Высота `< 30rem` | Панель 56 px | Скрывается при скролле вниз, появляется при скролле вверх |
| Focus mode | Полноэкранная практика | Панель скрыта | Возвращается при выходе |
| Role change | Роль изменилась | Пункты обновились | Если активный пункт исчез → редирект на дефолт |
| No items | — | — | Режим без пунктов не создаётся |

**Правила компоновки:**

- 1–2 пункта: выравнивание по левому краю, gap `0.5rem`, не растягивать на всю ширину.
- 3–4 пункта: равномерное распределение, `flex: 1`, min-width `4rem`.
- 5 пунктов: 4 + «Ещё».
- Контент получает `padding-bottom` = высота панели + safe area.
- Панель фиксирована; скроллится только контент.
- При открытом sheet нижняя панель не интерактивна.

### Нижний sheet «Контекст»

- Открывается по «Ещё» или chip пары.
- Шапка: название режима, переключатель пары, кнопка закрытия.
- Список: все пункты режима (включая overflow).
- Футер: профиль, роль, «Настройки», «Выйти».
- `role="dialog"`, `aria-modal="true"`, фокус-трап, закрытие по `Esc`, клику по scrim, свайпу вниз.
- После закрытия фокус возвращается на «Ещё» или chip.

### Tablet (768–1199 px)

| Параметр | Значение |
|----------|----------|
| Rail | Всегда свёрнут до иконок `72px` |
| Context Panel | Скрыта, открывается как overlay-drawer |
| Drawer | Scrim `32%`, `Esc`, клик по scrim, выбор пункта |
| Ширина drawer | `15rem` (max `20rem`) |
| Переключатель пары | В drawer |
| Профиль | В rail |
| Контент | Полная ширина, пока drawer закрыт |

## Состояния данных в шапке панели

| Состояние | Отображение |
|-----------|-------------|
| Загрузка пар | Skeleton `2.5rem`, `aria-busy="true"` |
| Одна пара | Текст «Курс: ru → zh» без интерактива |
| Несколько пар | Компактный `mat-select` |
| Нет пар | «Пара не выбрана» + кнопка «Выбрать» |
| Ошибка | «Не удалось загрузить пары» + «Повторить», `role="alert"` |

## Состояния элементов

| Элемент | Default | Hover | Focus-visible | Active |
|---------|---------|-------|---------------|--------|
| Пункт rail | Прозрачный | `surface-container-high` | Контур `primary` | `primary-container` + полоса |
| Пункт панели | Прозрачный | `surface-container-high` | Контур `primary` | `primary-container` + полоса |
| Кнопка сворачивания | `on-surface-variant` | `on-surface` | Контур `primary` | `surface-container-highest` |
| Аватар профиля | Прозрачный | `surface-container-high` | Контур `primary` | Меню открыто |

## Анимации

| Действие | Длительность | Кривая |
|----------|-------------|--------|
| Pressed | `80ms` | `ease-out` |
| Hover / focus | `120ms` | `ease-out` |
| Сворачивание rail/panel | `200ms` | `cubic-bezier(0.2, 0, 0, 1)` |
| Открытие sheet | `250ms` | `cubic-bezier(0.2, 0, 0, 1)` |
| Auto-hide панели | `150ms` | — |
| Смена страницы | без анимации layout | Fade `120ms` допустим |

## A11y на мобильных

| Требование | Значение |
|------------|----------|
| Touch-target | Минимум `44 × 44` |
| `aria-current` | На активном пункте |
| `aria-expanded` | На «Ещё» |
| `aria-label` | На панели: «Навигация раздела» |
| Keyboard | `Tab` по видимым пунктам; скрытые — после открытия sheet |
| Фокус | Возврат на «Ещё» / chip после закрытия sheet |
| Live-регионы | Смена active state через `aria-current`, без лишних live |
| Safe area | `env(safe-area-inset-top/bottom)` |
| Масштаб 200% | Нет горизонтального скролла shell (кроме ленты режимов) |

## Резюме по брейкпоинтам

| Layout | ≥ 1200px | 768–1199px | < 768px |
|--------|----------|------------|---------|
| **Classic** | Sidebar + Main | Sidebar + Main | `MobileLayoutComponent` (top bar + bottom nav) |
| **Rail** | Rail + Panel + Main | Rail (collapsed) + drawer | `MobileLayoutComponent` (top bar + bottom nav) |

> Mobile layout — **отдельный компонент**, не адаптив в desktop layout-ах.

## Связанные файлы

| Файл | Назначение |
|------|-----------|
| `widgets/main-layout/layouts/classic-layout.component.scss` | Mobile breakpoint для classic |
| `widgets/main-layout/layouts/rail-layout.component.scss` | Tablet + mobile breakpoints для rail |
| `entities/layout/services/layout.store.ts` | `isMobile`/`isTablet`/`isDesktop` signals |
| `shared/layout/layout.service.ts` | Переключение между layout-ами |
| `plans/PLAN-DESIGN-LAYOUT.md` | Полная спецификация (разделы 5.1–5.5) |

## Нерасширенная функциональность (backlog)

Следующие элементы из плана `PLAN-DESIGN-LAYOUT.md` ещё не реализованы:

- [ ] Верхняя полоса режимов (горизонтальная лента)
- [ ] Нижняя контекстная навигация
- [ ] Нижний sheet «Контекст»
- [ ] Tablet overlay-drawer для контекстной панели
- [ ] Chip языковой пары в верхней полосе
- [ ] Safe area insets (`env(safe-area-inset-*)`)
- [ ] Auto-hide нижней панели при скролле
- [ ] Keyboard hide (скрытие панели при открытии клавиатуры)
- [ ] Overflow-логика «4 + Ещё»
- [ ] Состояние short viewport (`< 30rem`)
