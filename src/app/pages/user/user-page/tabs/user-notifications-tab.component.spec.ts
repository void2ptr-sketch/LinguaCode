import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { UserNotificationsTabComponent } from './user-notifications-tab.component';
import { UserPreferencesApiService } from '../../../../entities/user/api/user-preferences-api.service';
import type { UserPreferences } from '../../../../shared/api/generated/models';

describe('UserNotificationsTabComponent', () => {
  let fixture: ComponentFixture<UserNotificationsTabComponent>;
  let component: UserNotificationsTabComponent;
  let loadSpy: ReturnType<typeof vi.fn>;
  let patchSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    loadSpy = vi.fn(async () => ({ feedbackResultChannel: 'IN_APP' }) as UserPreferences);
    patchSpy = vi.fn(async () => undefined);

    await TestBed.configureTestingModule({
      imports: [UserNotificationsTabComponent],
      providers: [
        {
          provide: UserPreferencesApiService,
          useValue: { load: loadSpy, patch: patchSpy },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserNotificationsTabComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeDefined();
  });

  it('should render only IN_APP and NONE options', () => {
    fixture.detectChanges();

    const radios = fixture.nativeElement.querySelectorAll('mat-radio-button');
    expect(radios.length).toBe(2);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('В приложении');
    expect(text).toContain('Не сообщать');
    expect(text).not.toContain('EMAIL');
    expect(text).not.toContain('BOTH');
  });

  it('should default to IN_APP before preferences are loaded', () => {
    expect(component.channel()).toBe('IN_APP');
  });

  it('should load NONE from saved preferences', async () => {
    loadSpy.mockResolvedValue({ feedbackResultChannel: 'NONE' } as UserPreferences);

    await component.load();

    expect(component.channel()).toBe('NONE');
  });

  it('should display EMAIL as IN_APP without overwriting it', async () => {
    loadSpy.mockResolvedValue({ feedbackResultChannel: 'EMAIL' } as UserPreferences);

    await component.load();

    expect(component.channel()).toBe('IN_APP');
    expect(component.dirty()).toBe(false);
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('should display BOTH as IN_APP without overwriting it', async () => {
    loadSpy.mockResolvedValue({ feedbackResultChannel: 'BOTH' } as UserPreferences);

    await component.load();

    expect(component.channel()).toBe('IN_APP');
    expect(component.dirty()).toBe(false);
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('should save NONE via partial patch', async () => {
    await component.load();

    component.select('NONE');
    await component.save();

    expect(patchSpy).toHaveBeenCalledWith({ feedbackResultChannel: 'NONE' });
  });

  it('should save IN_APP via partial patch', async () => {
    await component.load();

    component.select('IN_APP');
    await component.save();

    expect(patchSpy).toHaveBeenCalledWith({ feedbackResultChannel: 'IN_APP' });
  });

  it('should show a soft error when saving fails', async () => {
    patchSpy.mockRejectedValue(new Error('API error'));

    await component.load();
    component.select('NONE');
    await component.save();

    expect(component.errorMessage()).toBe('Не удалось сохранить настройку уведомлений.');
  });

  it('should show a soft error when loading fails', async () => {
    loadSpy.mockRejectedValue(new Error('API error'));

    await component.load();

    expect(component.errorMessage()).toBe('Не удалось загрузить настройку уведомлений.');
  });
});
