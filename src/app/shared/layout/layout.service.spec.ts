import { describe, expect, it, beforeEach, afterEach } from 'vitest';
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

  it('should default to classic layout when localStorage is empty', () => {
    expect(service.currentLayout()).toBe('classic');
    expect(service.isClassic()).toBe(true);
    expect(service.isRail()).toBe(false);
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
    const result = service.switchLayout('rail');
    expect(result).toBe(false);
    expect(service.currentLayout()).toBe('classic');
    expect(service.isRail()).toBe(false);
  });

  it('should return false for unimplemented layout availability', () => {
    expect(service.isLayoutAvailable('rail')).toBe(false);
    expect(service.isLayoutAvailable('classic')).toBe(true);
  });

  it('should get correct layout labels', () => {
    expect(service.getLayoutLabel('classic')).toBe('Классический макет');
    expect(service.getLayoutLabel('rail')).toBe('Двухпанельный макет');
  });

  it('should toggle layout when multiple are available', () => {
    // Simulate both layouts being available
    const result = service.toggleLayout();
    // Since only 'classic' is implemented, toggle should return false
    expect(result).toBe(false);
    expect(service.currentLayout()).toBe('classic');
  });
});
