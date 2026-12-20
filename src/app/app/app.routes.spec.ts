import { describe, expect, it } from 'vitest';
import type { Route } from '@angular/router';

import { routes } from './app.routes';

/** Returns children of the authenticated layout shell. */
function layoutChildren(): Route[] {
  const layout = routes.find((route) => route.path === '' && Array.isArray(route.children));
  return layout?.children ?? [];
}

/** Finds a top-level child route inside the layout shell. */
function findLayoutRoute(path: string): Route | undefined {
  return layoutChildren().find((route) => route.path === path);
}

/** Finds a child route by path inside the home route. */
function findHomeChild(path: string): Route | undefined {
  return findLayoutRoute('home')?.children?.find((child) => child.path === path);
}

/** Sanity check that the fixtures above resolve the expected structure. */
function assertRoutesShape(children: Route[]): void {
  expect(children.length).toBeGreaterThan(0);
}

describe('app.routes', () => {
  it('should redirect home/feedback to the help feedback page', () => {
    assertRoutesShape(layoutChildren());
    const feedback = findHomeChild('feedback');

    expect(feedback).toBeDefined();
    expect(feedback?.redirectTo).toBe('/help/feedback');
    expect(feedback?.pathMatch).toBe('full');
    expect(feedback?.loadComponent).toBeUndefined();
  });

  it('should keep the help/feedback route available', () => {
    assertRoutesShape(layoutChildren());
    const helpFeedback = findLayoutRoute('help/feedback');

    expect(helpFeedback).toBeDefined();
    expect(helpFeedback?.loadComponent).toBeTypeOf('function');
  });

  it('should redirect legacy feedback panels to the help feedback page', () => {
    const toolsFeedback = findLayoutRoute('tools/feedback');
    const adminFeedback = findLayoutRoute('admin/feedback');

    // Guard стоит на component-less родителе, редирект — на дочернем маршруте.
    expect(toolsFeedback?.loadComponent).toBeUndefined();
    expect(toolsFeedback?.canMatch).toBeDefined();
    expect(toolsFeedback?.children?.[0]?.redirectTo).toBe('/help/feedback');
    expect(toolsFeedback?.children?.[0]?.pathMatch).toBe('full');

    expect(adminFeedback?.loadComponent).toBeUndefined();
    expect(adminFeedback?.canMatch).toBeDefined();
    expect(adminFeedback?.children?.[0]?.redirectTo).toBe('/help/feedback');
    expect(adminFeedback?.children?.[0]?.pathMatch).toBe('full');
  });
});
