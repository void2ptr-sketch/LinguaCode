import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatRadioModule } from '@angular/material/radio';

import { UserPreferencesApiService } from '../../../../entities/user/api/user-preferences-api.service';
import { UserPreferencesUpdateRequestFeedbackResultChannel } from '../../../../shared/api/generated/models';

/**
 * Канал уведомлений о результате обращения, доступный в UI.
 *
 * @remarks
 * `EMAIL` и `BOTH` намеренно скрыты, пока бэкенд не отправляет письма
 * реально. Сохранённое значение `EMAIL`/`BOTH` показывается как `IN_APP`,
 * но не перезаписывается, пока пользователь сам не сохранит настройку.
 */
export type VisibleFeedbackResultChannel = 'IN_APP' | 'NONE';

/**
 * Вкладка «Уведомления» профиля.
 *
 * @remarks
 * Загружает `UserPreferences` через `UserPreferencesApiService.load()` и
 * сохраняет только выбранный канал частичным `PATCH`
 * (`userPreferencesPatch({ feedbackResultChannel })`), не затирая остальные
 * предпочтения. Ошибки загрузки/сохранения показываются мягко внутри вкладки
 * и не блокируют остальной профиль.
 */
@Component({
  selector: 'app-user-notifications-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatRadioModule],
  styleUrl: '../user-page.component.scss',
  templateUrl: './user-notifications-tab.component.html',
})
export class UserNotificationsTabComponent implements OnInit {
  private readonly prefsApi = inject(UserPreferencesApiService);

  /** Отображаемый канал уведомлений (только `IN_APP` или `NONE`). */
  readonly channel = signal<VisibleFeedbackResultChannel>('IN_APP');

  /** Флаг загрузки сохранённой настройки. */
  readonly loading = signal(false);

  /** Флаг сохранения настройки. */
  readonly saving = signal(false);

  /** Изменял ли пользователь значение в текущей сессии. */
  readonly dirty = signal(false);

  /** Мягкое сообщение об ошибке загрузки/сохранения. */
  readonly errorMessage = signal<string | null>(null);

  /** Сообщение об успешном сохранении. */
  readonly savedMessage = signal<string | null>(null);

  /**
   * Исходное значение с бэкенда.
   *
   * @remarks
   * Нужно, чтобы `EMAIL`/`BOTH` не перезаписывались, пока пользователь
   * явно не сохранит настройку.
   */
  private rawChannel: string | undefined;

  ngOnInit(): void {
    void this.load();
  }

  /** Загружает сохранённую настройку канала. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const prefs = await this.prefsApi.load();
      this.rawChannel = prefs?.feedbackResultChannel;
      this.channel.set(this.toVisibleChannel(this.rawChannel));
      this.dirty.set(false);
    } catch {
      this.errorMessage.set('Не удалось загрузить настройку уведомлений.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Обрабатывает выбор пользователя. */
  select(channel: VisibleFeedbackResultChannel): void {
    this.channel.set(channel);
    this.dirty.set(true);
    this.savedMessage.set(null);
  }

  /**
   * Сохраняет выбранный канал частичным `PATCH`.
   *
   * @remarks
   * Передаётся только `feedbackResultChannel`, поэтому остальные
   * предпочтения не затираются.
   */
  async save(): Promise<void> {
    if (this.saving()) {
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);
    this.savedMessage.set(null);
    try {
      await this.prefsApi.patch({
        feedbackResultChannel: this.channel() as UserPreferencesUpdateRequestFeedbackResultChannel,
      });
      this.rawChannel = this.channel();
      this.dirty.set(false);
      this.savedMessage.set('Настройка сохранена.');
    } catch {
      this.errorMessage.set('Не удалось сохранить настройку уведомлений.');
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * Приводит сохранённое значение к отображаемому.
   *
   * @remarks
   * `EMAIL`/`BOTH` (а также пустое значение) отображаются как `IN_APP`.
   */
  private toVisibleChannel(raw: string | undefined): VisibleFeedbackResultChannel {
    return raw === 'NONE' ? 'NONE' : 'IN_APP';
  }
}
