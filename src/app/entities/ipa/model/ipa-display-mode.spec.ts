import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  readIpaDisplayMode,
  writeIpaDisplayMode,
  IPA_MODE_STORAGE_KEY,
  DEFAULT_IPA_DISPLAY_MODE,
} from './ipa-display-mode';

describe('ipa-display-mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('readIpaDisplayMode', () => {
    it('should return default mode when localStorage is empty', () => {
      expect(readIpaDisplayMode()).toBe(DEFAULT_IPA_DISPLAY_MODE);
    });

    it('should return "simple" when stored value is "simple"', () => {
      localStorage.setItem(IPA_MODE_STORAGE_KEY, 'simple');
      expect(readIpaDisplayMode()).toBe('simple');
    });

    it('should return "pro" when stored value is "pro"', () => {
      localStorage.setItem(IPA_MODE_STORAGE_KEY, 'pro');
      expect(readIpaDisplayMode()).toBe('pro');
    });

    it('should return default for invalid stored values', () => {
      localStorage.setItem(IPA_MODE_STORAGE_KEY, 'invalid');
      expect(readIpaDisplayMode()).toBe(DEFAULT_IPA_DISPLAY_MODE);
    });

    it('should return default for random stored values', () => {
      localStorage.setItem(IPA_MODE_STORAGE_KEY, '123');
      expect(readIpaDisplayMode()).toBe(DEFAULT_IPA_DISPLAY_MODE);
    });

    it('should return default when localStorage throws', () => {
      const getItem = vi.spyOn(localStorage, 'getItem');
      getItem.mockImplementation(() => {
        throw new Error('SecurityError');
      });
      expect(readIpaDisplayMode()).toBe(DEFAULT_IPA_DISPLAY_MODE);
      getItem.mockRestore();
    });
  });

  describe('writeIpaDisplayMode', () => {
    it('should save "simple" to localStorage', () => {
      writeIpaDisplayMode('simple');
      expect(localStorage.getItem(IPA_MODE_STORAGE_KEY)).toBe('simple');
    });

    it('should save "pro" to localStorage', () => {
      writeIpaDisplayMode('pro');
      expect(localStorage.getItem(IPA_MODE_STORAGE_KEY)).toBe('pro');
    });

    it('should not throw when localStorage throws', () => {
      const setItem = vi.spyOn(localStorage, 'setItem');
      setItem.mockImplementation(() => {
        throw new Error('SecurityError');
      });
      expect(() => writeIpaDisplayMode('pro')).not.toThrow();
      setItem.mockRestore();
    });
  });
});
