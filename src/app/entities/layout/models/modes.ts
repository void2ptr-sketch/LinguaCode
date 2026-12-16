/**
 * Определения всех режимов навигации приложения.
 *
 * @remarks
 * Источник истины для IA (раздел 3 PLAN-DESIGN-LAYOUT.md).
 * Режимы отсортированы в порядке отображения в primary rail.
 */

import { environment } from '../../../../environments/environment';
import type { ModeDefinition } from './layout.types';

export const MODES: readonly ModeDefinition[] = [
  // ── Обучение (всегда доступен) ──────────────────────────────────
  {
    code: 'learning',
    label: 'Обучение',
    panelTitle: 'Обучение',
    defaultRoute: '/home',
    redirectRoute: '/home',
    icon: 'school',
    roles: [],
    routePrefixes: ['/home', '/journey', '/cards', '/courses'],
    items: [
      { id: 'journey', label: 'Карта', route: '/journey', icon: 'map' },
      { id: 'practice', label: 'Практика', route: '/cards/select', icon: 'style' },
      { id: 'learning-home', label: 'Обучение', route: '/home', icon: 'school' },
      { id: 'courses-catalog', label: 'Каталог курсов', route: '/courses', icon: 'menu_book' },
    ],
    group: 'top',
    alwaysAvailable: true,
  },

  // ── Словари (всегда доступен) ───────────────────────────────────
  {
    code: 'dictionaries',
    label: 'Словари',
    panelTitle: 'Словари',
    defaultRoute: '/dictionary',
    redirectRoute: '/dictionary',
    icon: 'translate',
    roles: [],
    routePrefixes: ['/dictionary'],
    items: [
      { id: 'chinese', label: 'Китайский', route: '/dictionary', icon: 'translate' },
      // IPA-словарь включается только при активном флаге окружения,
      // иначе маршруты `/dictionary/ipa` не матчатся (см. app.routes.ts).
      ...(environment.useIpaDictionary
        ? [{ id: 'ipa', label: 'IPA', route: '/dictionary/ipa', icon: 'record_voice_over' }]
        : []),
    ],
    group: 'top',
    alwaysAvailable: true,
  },

  // ── Создание (ROLE_AUTHOR, ROLE_ADMIN) ──────────────────────────
  {
    code: 'authoring',
    label: 'Создание',
    panelTitle: 'Создание контента',
    defaultRoute: '/tools/content',
    redirectRoute: '/tools/content',
    icon: 'edit_note',
    roles: ['ROLE_AUTHOR', 'ROLE_ADMIN'],
    // `/help/feedback` намеренно классифицируется как «Создание» для
    // автора/админа: это их рабочая очередь разбора обращений. Для
    // обычного пользователя режим «Создание» недоступен, поэтому там
    // страница остаётся в «Помощи».
    routePrefixes: ['/tools/content', '/tools/cards', '/tools/language-pairs', '/help/feedback'],
    items: [
      {
        id: 'content-explorer',
        label: 'Проводник контента',
        route: '/tools/content',
        icon: 'account_tree',
      },
      {
        id: 'language-pairs',
        label: 'Языковые пары',
        route: '/tools/language-pairs',
        icon: 'swap_horiz',
      },
      { id: 'cards', label: 'Карточки', route: '/tools/cards', icon: 'style' },
      { id: 'feedback', label: 'Обратная связь', route: '/help/feedback', icon: 'feedback' },
    ],
    group: 'top',
  },

  // ── Админ (ROLE_ADMIN) ─────────────────────────────────────────
  {
    code: 'admin',
    label: 'Админ',
    panelTitle: 'Администрирование',
    defaultRoute: '/admin',
    redirectRoute: '/admin',
    icon: 'admin_panel_settings',
    roles: ['ROLE_ADMIN'],
    routePrefixes: ['/admin'],
    items: [
      {
        id: 'languages',
        label: 'Справочник языков',
        route: '/admin',
        icon: 'translate',
        status: 'exists',
      },
      { id: 'users', label: 'Пользователи', route: '/admin', icon: 'group', status: 'backlog' },
      { id: 'logs', label: 'Логи', route: '/admin', icon: 'description', status: 'backlog' },
      { id: 'metrics', label: 'Метрики', route: '/admin', icon: 'monitoring', status: 'backlog' },
    ],
    group: 'top',
  },

  // ── Настройка (всегда доступен, bottom group) ───────────────────
  {
    code: 'settings',
    label: 'Настройка',
    panelTitle: 'Настройки',
    defaultRoute: '/user',
    redirectRoute: '/user',
    icon: 'settings',
    roles: [],
    routePrefixes: ['/user'],
    items: [
      { id: 'profile', label: 'Профиль', route: '/user', icon: 'person' },
      { id: 'appearance', label: 'Оформление', route: '/user', icon: 'palette' },
      { id: 'my-pairs', label: 'Языковые пары', route: '/user', icon: 'translate' },
      { id: 'security', label: 'Безопасность', route: '/user', icon: 'lock', status: 'backlog' },
    ],
    group: 'bottom',
    alwaysAvailable: true,
  },

  // ── Помощь (всегда доступен, bottom group) ──────────────────────
  {
    code: 'help',
    label: 'Помощь',
    panelTitle: 'Помощь',
    defaultRoute: '/help',
    redirectRoute: '/help',
    icon: 'help',
    roles: [],
    routePrefixes: ['/help'],
    items: [
      { id: 'help', label: 'Справка', route: '/help', icon: 'menu_book' },
      { id: 'scenarios', label: 'Сценарии использования', route: '/help/scenarios', icon: 'route' },
      {
        id: 'shortcuts',
        label: 'Горячие клавиши',
        route: '/help',
        icon: 'keyboard',
        status: 'backlog',
      },
      {
        id: 'feedback',
        label: 'Обратная связь',
        route: '/help/feedback',
        icon: 'feedback',
      },
    ],
    group: 'bottom',
    alwaysAvailable: true,
  },
] as const;

/** Мэппинг mode code → definition для быстрого доступа. */
export const MODE_MAP: Readonly<Record<string, ModeDefinition>> = Object.fromEntries(
  MODES.map((m) => [m.code, m]),
);
