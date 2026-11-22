import { TestBed } from '@angular/core/testing';
import type { PartialMatchRouteSnapshot, Route, UrlSegment } from '@angular/router';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { notAuthGuard } from './not-auth.guard';
import { AuthStore } from '../services/auth.store';
import { LastVisitedUrlService } from '../services/last-visited-url.service';

describe('notAuthGuard', () => {
  const setup = (
    isAuthenticated: boolean,
    options: { userId?: string | null; lastVisitedUrl?: string | null } = {},
  ): {
    navigateByUrl: ReturnType<typeof vi.fn>;
    resolveForUser: ReturnType<typeof vi.fn>;
  } => {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    const resolveForUser = vi.fn().mockReturnValue(options.lastVisitedUrl ?? null);
    const userId = options.userId ?? null;

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthStore,
          useValue: {
            isAuthenticated: () => isAuthenticated,
            user: () => (userId ? { id: userId } : null),
          },
        },
        {
          provide: Router,
          useValue: { navigateByUrl },
        },
        {
          provide: LastVisitedUrlService,
          useValue: { resolveForUser },
        },
      ],
    });

    return { navigateByUrl, resolveForUser };
  };

  const run = (): boolean =>
    TestBed.runInInjectionContext(() =>
      (
        notAuthGuard as (
          route: Route,
          segments: UrlSegment[],
          snapshot: PartialMatchRouteSnapshot,
        ) => boolean
      )({} as Route, [] as UrlSegment[], {} as PartialMatchRouteSnapshot),
    );

  it('returns true when user is not authenticated', () => {
    const { navigateByUrl } = setup(false);

    expect(run()).toBe(true);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('redirects authenticated user to their last visited URL', () => {
    const { navigateByUrl, resolveForUser } = setup(true, {
      userId: 'user-1',
      lastVisitedUrl: '/tools/content',
    });

    expect(run()).toBe(false);
    expect(resolveForUser).toHaveBeenCalledWith('user-1');
    expect(navigateByUrl).toHaveBeenCalledWith('/tools/content');
  });

  it('falls back to journey when no URL is stored', () => {
    const { navigateByUrl } = setup(true, { userId: 'user-1', lastVisitedUrl: null });

    expect(run()).toBe(false);
    expect(navigateByUrl).toHaveBeenCalledWith('/journey');
  });
});
