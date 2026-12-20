import { Injectable, signal } from '@angular/core';

import type { HanziAudioDto } from '../../../entities/chinese/model';

/**
 * Воспроизведение аудио словаря.
 *
 * @remarks
 * Сначала использует `audio[].url`; при отсутствии URL или ошибке —
 * fallback на `speechSynthesis` с `lang = zh-CN`. Автоплей не выполняется:
 * звук запускается только по действию пользователя.
 */
@Injectable({ providedIn: 'root' })
export class DictionaryAudioService {
  private audio: HTMLAudioElement | null = null;

  readonly playingUrl = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  /** Воспроизводит аудио или озвучивает текст через speechSynthesis. */
  async play(audio: HanziAudioDto | undefined, fallbackText: string): Promise<void> {
    this.stop();
    this.error.set(null);

    if (audio?.url) {
      try {
        this.audio = new Audio(audio.url);
        this.playingUrl.set(audio.url);
        await this.audio.play();
        this.audio.addEventListener(
          'ended',
          () => {
            this.playingUrl.set(null);
            this.audio = null;
          },
          { once: true },
        );
        return;
      } catch {
        this.playingUrl.set(null);
        this.audio = null;
        this.error.set('Не удалось воспроизвести запись, используем синтез речи.');
      }
    }

    this.speak(fallbackText);
  }

  /** Останавливает текущее воспроизведение. */
  stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    this.playingUrl.set(null);

    if (typeof speechSynthesis !== 'undefined') {
      speechSynthesis.cancel();
    }
  }

  private speak(text: string): void {
    if (!text.trim() || typeof speechSynthesis === 'undefined') {
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    speechSynthesis.speak(utterance);
  }
}
