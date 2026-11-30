import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import type { LayoutType } from './layout.service';
import { LayoutService } from './layout.service';

describe('LayoutService', () => {
  let service: LayoutService;

  beforeEach(() => {
    localStorage.clear();
    service = new LayoutService();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should default to rail layout when localStorage is empty', () => {
    expect(service.currentLayout()).toBe('rail');
    expect(service.isClassic()).toBe(false);
    expect(service.isRail()).toBe(true);
  });

  it('should load layout from localStorage', () => {
    localStorage.setItem('app_layout', 'classic');
    service = new LayoutService();
    expect(service.currentLayout()).toBe('classic');
  });

  it('should switch to classic layout', () => {
    const result = service.switchLayout('classic');
    expect(result).toBe(true);
    expect(service.currentLayout()).toBe('classic');
    expect(service.isClassic()).toBe(true);
    expect(service.isRail()).toBe(false);
    expect(localStorage.getItem('app_layout')).toBe('classic');
  });

  it('should reject switching to unimplemented layout', () => {
    const result = service.switchLayout('floating' as LayoutType);
    expect(result).toBe(false);
    expect(service.currentLayout()).toBe('rail');
    expect(service.isRail()).toBe(true);
  });

  it('should return true for implemented layout availability', () => {
    expect(service.isLayoutAvailable('rail')).toBe(true);
    expect(service.isLayoutAvailable('classic')).toBe(true);
  });

  it('should get correct layout labels', () => {
    expect(service.getLayoutLabel('classic')).toBe('Классический макет');
    expect(service.getLayoutLabel('rail')).toBe('Двухпанельный макет');
  });

  it('should toggle layout when multiple are available', () => {
    // Both layouts are available, so toggle should switch from rail to classic
    const result = service.toggleLayout();
    expect(result).toBe(true);
    expect(service.currentLayout()).toBe('classic');
  });
});
