import { TestBed } from '@angular/core/testing';
import type { PartialMatchRouteSnapshot, Route, UrlSegment } from '@angular/router';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { authGuard } from './auth.guard';
import { AuthStore } from '../services/auth.store';
import { LastVisitedUrlService } from '../services/last-visited-url.service';

describe('authGuard', () => {
  const setup = (
    isAuthenticated: boolean,
    options: { attemptedUrl?: string | null } = {},
  ): { remember: ReturnType<typeof vi.fn>; navigate: ReturnType<typeof vi.fn> } => {
    const remember = vi.fn();
    const navigate = vi.fn().mockResolvedValue(true);
    const attemptedUrl = options.attemptedUrl ?? null;

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthStore,
          useValue: { isAuthenticated: () => isAuthenticated },
        },
        {
          provide: Router,
          useValue: {
            navigate,
            getCurrentNavigation: () =>
              attemptedUrl ? { extractedUrl: { toString: () => attemptedUrl } } : null,
          },
        },
        {
          provide: LastVisitedUrlService,
          useValue: { remember },
        },
      ],
    });

    return { remember, navigate };
  };

  const run = (segments: UrlSegment[] = []): boolean =>
    TestBed.runInInjectionContext(() =>
      (
        authGuard as (
          route: Route,
          segments: UrlSegment[],
          snapshot: PartialMatchRouteSnapshot,
        ) => boolean
      )({} as Route, segments, {} as PartialMatchRouteSnapshot),
    );

  it('allows authenticated user without remembering URL', () => {
    const { remember } = setup(true, { attemptedUrl: '/home' });

    expect(run()).toBe(true);
    expect(remember).not.toHaveBeenCalled();
  });

  it('remembers attempted URL and redirects unauthenticated user to login', () => {
    const { remember, navigate } = setup(false, { attemptedUrl: '/tools/content?course=1' });

    expect(run()).toBe(false);
    expect(remember).toHaveBeenCalledWith('/tools/content?course=1');
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('builds attempted URL from segments when current navigation is unavailable', () => {
    const segments = [{ path: 'tools' }, { path: 'content' }] as UrlSegment[];
    const { remember } = setup(false);

    expect(run(segments)).toBe(false);
    expect(remember).toHaveBeenCalledWith('/tools/content');
  });

  it('does not remember empty URL for root navigation', () => {
    const { remember } = setup(false);

    expect(run()).toBe(false);
    expect(remember).not.toHaveBeenCalled();
  });
});
