import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  isChunkLoadError,
  recoverFromChunkLoadError,
  shouldReloadForStaleChunk,
  type ReloadGuardStorage,
} from './chunk-load-recovery';

const createStorage = (initial: Record<string, string> = {}): ReloadGuardStorage => {
  const values = new Map(Object.entries(initial));

  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
};

describe('isChunkLoadError', () => {
  it('should detect a failed dynamic import', () => {
    expect(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: http://localhost:4200/chunk-GZD7A5LK.js',
        ),
      ),
    ).toBe(true);
  });

  it('should detect webpack-style chunk load errors', () => {
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(true);
  });

  it('should detect errors named ChunkLoadError', () => {
    const error = Object.assign(new Error('boom'), { name: 'ChunkLoadError' });

    expect(isChunkLoadError(error)).toBe(true);
  });

  it('should accept a plain error message string', () => {
    expect(isChunkLoadError('Importing a module script failed.')).toBe(true);
  });

  it('should ignore unrelated errors', () => {
    expect(isChunkLoadError(new Error('Network request failed'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
    expect(isChunkLoadError(42)).toBe(false);
  });
});

describe('shouldReloadForStaleChunk', () => {
  it('should allow the first reload and remember it', () => {
    const storage = createStorage();

    expect(shouldReloadForStaleChunk(1_000, storage)).toBe(true);
    expect(storage.setItem).toHaveBeenCalledWith(CHUNK_RELOAD_STORAGE_KEY, '1000');
  });

  it('should block a second reload within the cooldown', () => {
    const storage = createStorage({ [CHUNK_RELOAD_STORAGE_KEY]: '1000' });

    expect(shouldReloadForStaleChunk(1_000 + CHUNK_RELOAD_COOLDOWN_MS - 1, storage)).toBe(false);
  });

  it('should allow a reload after the cooldown expires', () => {
    const storage = createStorage({ [CHUNK_RELOAD_STORAGE_KEY]: '1000' });

    expect(shouldReloadForStaleChunk(1_000 + CHUNK_RELOAD_COOLDOWN_MS, storage)).toBe(true);
  });

  it('should not reload when storage is unavailable', () => {
    expect(shouldReloadForStaleChunk(1_000, null)).toBe(false);
  });

  it('should not reload when storage access throws', () => {
    const storage: ReloadGuardStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: vi.fn(),
    };

    expect(shouldReloadForStaleChunk(1_000, storage)).toBe(false);
  });

  it('should allow reload when stored value is not a finite number', () => {
    const storage = createStorage({ [CHUNK_RELOAD_STORAGE_KEY]: 'not-a-number' });

    expect(shouldReloadForStaleChunk(1_000, storage)).toBe(true);
  });

  it('should allow reload when stored value is zero', () => {
    const storage = createStorage({ [CHUNK_RELOAD_STORAGE_KEY]: '0' });

    expect(shouldReloadForStaleChunk(1_000, storage)).toBe(true);
  });
});

describe('recoverFromChunkLoadError', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('should reload when no recent attempt was made', () => {
    const reload = vi.fn();

    expect(recoverFromChunkLoadError(5_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('should not reload twice within the cooldown', () => {
    const reload = vi.fn();

    expect(recoverFromChunkLoadError(5_000, reload)).toBe(true);
    expect(recoverFromChunkLoadError(5_001, reload)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
  });
});
