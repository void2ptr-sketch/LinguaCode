import { describe, expect, it, beforeEach } from 'vitest';
import { DictionaryAudioService } from './dictionary-audio.service';
import type { HanziAudioDto } from '../../../entities/chinese/model';

describe('DictionaryAudioService', () => {
  let service: DictionaryAudioService;

  beforeEach(() => {
    service = new DictionaryAudioService();
  });

  it('should have playingUrl signal', () => {
    expect(service.playingUrl()).toBeNull();
  });

  it('should have error signal', () => {
    expect(service.error()).toBeNull();
  });

  it('should stop without errors', () => {
    expect(() => service.stop()).not.toThrow();
  });

  it('should clear playingUrl on stop', () => {
    service.playingUrl.set('/audio/test.mp3');
    service.stop();
    expect(service.playingUrl()).toBeNull();
  });

  it('should handle play with undefined audio', async () => {
    await expect(service.play(undefined, '你好')).resolves.toBeUndefined();
  });

  it('should handle play with empty text', async () => {
    const audio: HanziAudioDto = { readingKey: 'test', url: '' };
    await expect(service.play(audio, '')).resolves.toBeUndefined();
  });

  it('should handle play with whitespace text', async () => {
    const audio: HanziAudioDto = { readingKey: 'test', url: '' };
    await expect(service.play(audio, '   ')).resolves.toBeUndefined();
  });
});
