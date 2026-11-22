import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MenuUserComponent } from './menu-user.component';
import { UserStore } from '../../entities/user/model/user.store';
import { AuthStore } from '../../entities/auth/services/auth.store';
import { LastVisitedUrlService } from '../../entities/auth/services/last-visited-url.service';

describe('MenuUserComponent', () => {
  let fixture: ComponentFixture<MenuUserComponent>;
  let logoutSpy: ReturnType<typeof vi.fn>;
  let rememberSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    logoutSpy = vi.fn().mockResolvedValue(undefined);
    rememberSpy = vi.fn();

    TestBed.configureTestingModule({
      imports: [MenuUserComponent, MatButtonModule, MatIconModule],
      providers: [
        provideRouter([]),
        {
          provide: UserStore,
          useValue: {
            displayName: signal('Test User'),
          },
        },
        {
          provide: AuthStore,
          useValue: {
            user: () => ({ id: 'user-1', displayName: 'Test User' }),
            isAuthenticated: () => true,
            logout: logoutSpy,
          },
        },
        {
          provide: LastVisitedUrlService,
          useValue: { remember: rememberSpy },
        },
      ],
    });
    fixture = TestBed.createComponent(MenuUserComponent);
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeDefined();
  });

  it('should have displayName signal', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.displayName).toBeDefined();
  });

  it('should resolve displayName from UserStore', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.displayName()).toBe('Test User');
  });

  it('should render menu component', () => {
    fixture.detectChanges();
    const menu = fixture.nativeElement.querySelector('app-menu-user');
    expect(menu).toBeDefined();
  });

  it('should remember the current URL before logout and navigate to login', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/tools/content');
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance.logout();

    expect(rememberSpy).toHaveBeenCalledWith('/tools/content');
    expect(logoutSpy).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });
});
