import { PLATFORM_ID, signal } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  LAST_VISITED_URL_STORAGE_PREFIX,
  LastVisitedUrlService,
  PENDING_RETURN_URL_STORAGE_KEY,
} from './last-visited-url.service';
import { AuthStore } from './auth.store';

describe('LastVisitedUrlService', () => {
  let service: LastVisitedUrlService;
  let routerEvents: Subject<NavigationEnd>;
  let currentUser: WritableSignal<{ id: string } | null>;

  const userKey = (userId: string): string => `${LAST_VISITED_URL_STORAGE_PREFIX}.${userId}`;

  beforeEach(() => {
    localStorage.clear();
    routerEvents = new Subject<NavigationEnd>();
    currentUser = signal<{ id: string } | null>(null);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        LastVisitedUrlService,
        {
          provide: Router,
          useValue: { events: routerEvents.asObservable() },
        },
        {
          provide: AuthStore,
          useValue: { user: currentUser },
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    service = TestBed.inject(LastVisitedUrlService);
  });

  it('should remember URL for authenticated user in a per-user key', () => {
    currentUser.set({ id: 'user-1' });

    service.remember('/tools/content?course=42');

    expect(localStorage.getItem(userKey('user-1'))).toBe('/tools/content?course=42');
    expect(localStorage.getItem(PENDING_RETURN_URL_STORAGE_KEY)).toBeNull();
  });

  it('should remember anonymous URL as pending', () => {
    service.remember('/home');

    expect(localStorage.getItem(PENDING_RETURN_URL_STORAGE_KEY)).toBe('/home');
  });

  it.each([
    '/login',
    '/login?returnUrl=%2Fhome',
    '/auth/forgot-password',
    '//evil.example',
    'https://evil.example',
  ])('should ignore non-returnable URL: %s', (url) => {
    service.remember(url);

    expect(localStorage.length).toBe(0);
  });

  it('should track NavigationEnd urlAfterRedirects', () => {
    currentUser.set({ id: 'user-1' });

    routerEvents.next(new NavigationEnd(1, '/tools/courses', '/tools/content'));

    expect(localStorage.getItem(userKey('user-1'))).toBe('/tools/content');
  });

  it('should prefer pending URL over the user URL', () => {
    currentUser.set({ id: 'user-1' });
    localStorage.setItem(userKey('user-1'), '/home');
    localStorage.setItem(PENDING_RETURN_URL_STORAGE_KEY, '/tools/content');

    expect(service.resolveForUser('user-1')).toBe('/tools/content');
  });

  it('should return user URL when there is no pending URL', () => {
    localStorage.setItem(userKey('user-1'), '/home');

    expect(service.resolveForUser('user-1')).toBe('/home');
  });

  it('should not return another user URL', () => {
    localStorage.setItem(userKey('user-1'), '/home');

    expect(service.resolveForUser('user-2')).toBeNull();
  });

  it('should consume pending and user URLs', () => {
    localStorage.setItem(userKey('user-1'), '/home');
    localStorage.setItem(PENDING_RETURN_URL_STORAGE_KEY, '/tools/content');

    expect(service.consumeForUser('user-1')).toBe('/tools/content');
    expect(localStorage.getItem(PENDING_RETURN_URL_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(userKey('user-1'))).toBeNull();
  });

  it('should return null and keep keys when nothing is stored', () => {
    expect(service.consumeForUser('user-1')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('should ignore and remove corrupted stored value', () => {
    localStorage.setItem(userKey('user-1'), 'https://evil.example');

    expect(service.resolveForUser('user-1')).toBeNull();
    expect(localStorage.getItem(userKey('user-1'))).toBeNull();
  });

  it('should clear pending URL', () => {
    localStorage.setItem(PENDING_RETURN_URL_STORAGE_KEY, '/home');

    service.clearPending();

    expect(localStorage.getItem(PENDING_RETURN_URL_STORAGE_KEY)).toBeNull();
  });
});
