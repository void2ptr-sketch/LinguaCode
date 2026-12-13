/**
 * Типы для определений режимов навигации.
 *
 * @remarks
 * Режимы — это верхнеуровневые разделы приложения (Обучение, Создание, Админ и т.д.).
 * Каждый режим содержит набор пунктов навигации с маршрутами и иконками.
 */

/** Уникальный код режима. */
export type ModeCode = 'learning' | 'dictionaries' | 'authoring' | 'admin' | 'settings' | 'help';

/** Иконка Material Symbols для пункта режима. */
export type ModeIcon = string;

/** Пункт навигации внутри режима. */
export type NavItem = {
  /** Уникальный идентификатор пункта. */
  id: string;
  /** Отображаемое название. */
  label: string;
  /** Маршрут для навигации. */
  route: string;
  /** Material Symbol иконка. */
  icon: ModeIcon;
  /** Статус: 'exists' — реализован, 'backlog' — запланирован. */
  status?: 'exists' | 'backlog';
};

/** Определение режима. */
export type ModeDefinition = {
  /** Уникальный код режима. */
  code: ModeCode;
  /** Отображаемое название режима. */
  label: string;
  /** Заголовок для контекстной панели. */
  panelTitle: string;
  /** Маршрут по умолчанию (если активен, но не выбран конкретный пункт). */
  defaultRoute: string;
  /** Маршрут по умолчанию для redirect. */
  redirectRoute: string;
  /** Иконка режима в primary rail. */
  icon: ModeIcon;
  /** Пункты навигации режима. */
  items: NavItem[];
  /** Роли, которым доступен режим. */
  roles: string[];
  /** Префиксы маршрутов для определения режима из URL. */
  routePrefixes: string[];
  /** Флаг: всегда ли доступен (не зависит от роли). */
  alwaysAvailable?: boolean;
  /** Группа в rail: 'top' — продуктовые, 'bottom' — настройка/помощь. */
  group: 'top' | 'bottom';
};
