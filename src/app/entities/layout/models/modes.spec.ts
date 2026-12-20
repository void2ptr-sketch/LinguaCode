import { MODES } from './modes';

/** Находит режим по коду. */
function modeByCode(code: string) {
  return MODES.find((mode) => mode.code === code);
}

describe('MODES', () => {
  it('should expose feedback in the authoring panel after cards', () => {
    const authoring = modeByCode('authoring');

    expect(authoring).toBeDefined();
    const ids = authoring!.items.map((item) => item.id);

    expect(ids).toEqual(['content-explorer', 'language-pairs', 'cards', 'feedback']);
    expect(authoring!.items.at(-1)).toMatchObject({
      id: 'feedback',
      label: 'Обратная связь',
      route: '/help/feedback',
      icon: 'feedback',
    });
  });

  it('should classify /help/feedback as authoring for authors and admins', () => {
    const authoring = modeByCode('authoring');
    const help = modeByCode('help');

    expect(authoring).toBeDefined();
    expect(help).toBeDefined();

    // Оба режима содержат префикс, поэтому порядок в MODES определяет,
    // какой режим победит при определении из URL.
    expect(authoring!.routePrefixes).toContain('/help/feedback');
    expect(help!.routePrefixes).toContain('/help');

    const authoringIndex = MODES.findIndex((mode) => mode.code === 'authoring');
    const helpIndex = MODES.findIndex((mode) => mode.code === 'help');
    expect(authoringIndex).toBeLessThan(helpIndex);
  });

  it('should keep feedback in the help panel for regular users', () => {
    const help = modeByCode('help');

    expect(help).toBeDefined();
    expect(help!.items).toContainEqual(
      expect.objectContaining({
        id: 'feedback',
        route: '/help/feedback',
      }),
    );
  });

  it('should include IPA in dictionaries panel when useIpaDictionary is true', () => {
    const dictionaries = modeByCode('dictionaries');
    expect(dictionaries).toBeDefined();
    const ids = dictionaries!.items.map((item) => item.id);
    expect(ids).toContain('ipa');
  });

  it('should have all expected modes', () => {
    const codes = MODES.map((m) => m.code);
    expect(codes).toEqual(['learning', 'dictionaries', 'authoring', 'admin', 'settings', 'help']);
  });
});
