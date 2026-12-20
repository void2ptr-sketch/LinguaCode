import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_STATUS_CONFIG,
  FEEDBACK_STATUS_ORDER,
  FEEDBACK_SEVERITY_ORDER,
  sortFeedbacks,
  relativeTime,
} from './feedback-status';
import type { Feedback } from '../models/feedback.types';

describe('feedback-status', () => {
  describe('FEEDBACK_STATUS_CONFIG', () => {
    it('should define all four statuses', () => {
      expect(FEEDBACK_STATUS_CONFIG.NEW).toMatchObject({ icon: 'edit', label: 'Новый' });
      expect(FEEDBACK_STATUS_CONFIG.UNDER_REVIEW).toMatchObject({
        icon: 'visibility',
        label: 'На рассмотрении',
      });
      expect(FEEDBACK_STATUS_CONFIG.RESOLVED).toMatchObject({
        icon: 'check_circle',
        label: 'Разрешён',
      });
      expect(FEEDBACK_STATUS_CONFIG.REJECTED).toMatchObject({
        icon: 'cancel',
        label: 'Отклонён',
      });
    });
  });

  describe('FEEDBACK_STATUS_ORDER', () => {
    it('should list statuses in display order', () => {
      expect(FEEDBACK_STATUS_ORDER).toEqual(['NEW', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']);
    });
  });

  describe('FEEDBACK_SEVERITY_ORDER', () => {
    it('should order severities from CRITICAL to LOW', () => {
      expect(FEEDBACK_SEVERITY_ORDER['CRITICAL']).toBe(1);
      expect(FEEDBACK_SEVERITY_ORDER['HIGH']).toBe(2);
      expect(FEEDBACK_SEVERITY_ORDER['MEDIUM']).toBe(3);
      expect(FEEDBACK_SEVERITY_ORDER['LOW']).toBe(4);
    });
  });

  describe('sortFeedbacks', () => {
    const makeFeedback = (status: string, severity: string): Feedback =>
      ({
        id: 'f1',
        status: status as Feedback['status'],
        severity: severity as Feedback['severity'],
        title: '',
        body: '',
        createdAt: new Date().toISOString(),
        userId: '',
        entityType: '',
        entityId: '',
        feedbackType: '',
        updatedAt: '',
      }) as unknown as Feedback;

    it('should sort by status order', () => {
      const items = [
        makeFeedback('REJECTED', 'LOW'),
        makeFeedback('NEW', 'HIGH'),
        makeFeedback('RESOLVED', 'MEDIUM'),
      ];
      const sorted = sortFeedbacks(items);
      expect(sorted[0].status).toBe('NEW');
      expect(sorted[1].status).toBe('RESOLVED');
      expect(sorted[2].status).toBe('REJECTED');
    });

    it('should sort by severity within same status', () => {
      const items = [
        makeFeedback('NEW', 'LOW'),
        makeFeedback('NEW', 'CRITICAL'),
        makeFeedback('NEW', 'HIGH'),
      ];
      const sorted = sortFeedbacks(items);
      expect(sorted.map((f) => f.severity)).toEqual(['CRITICAL', 'HIGH', 'LOW']);
    });

    it('should handle unknown statuses (push to end)', () => {
      const items = [makeFeedback('NEW', 'HIGH'), makeFeedback('UNKNOWN_STATUS' as never, 'LOW')];
      const sorted = sortFeedbacks(items);
      expect(sorted[0].status).toBe('NEW');
      expect(sorted[1].status).toBe('UNKNOWN_STATUS');
    });

    it('should handle unknown severities (default to 5)', () => {
      const items = [makeFeedback('NEW', 'UNKNOWN_SEVERITY' as never), makeFeedback('NEW', 'HIGH')];
      const sorted = sortFeedbacks(items);
      // HIGH (2) < UNKNOWN (5), so HIGH comes first
      expect(sorted[0].severity).toBe('HIGH');
    });
  });

  describe('relativeTime', () => {
    it('should return "только что" for less than 1 minute', () => {
      const now = new Date().toISOString();
      expect(relativeTime(now)).toBe('только что');
    });

    it('should return minutes for less than 1 hour', () => {
      const past = new Date(Date.now() - 5 * 60000).toISOString(); // 5 min ago
      expect(relativeTime(past)).toBe('5 мин назад');
    });

    it('should return hours for less than 1 day', () => {
      const past = new Date(Date.now() - 2 * 3600000).toISOString(); // 2 hours ago
      expect(relativeTime(past)).toBe('2 ч назад');
    });

    it('should return days with correct pluralization (1 день)', () => {
      const past = new Date(Date.now() - 1 * 86400000).toISOString(); // 1 day ago
      expect(relativeTime(past)).toBe('1 день назад');
    });

    it('should return days with correct pluralization (2 дня)', () => {
      const past = new Date(Date.now() - 2 * 86400000).toISOString(); // 2 days ago
      expect(relativeTime(past)).toBe('2 дня назад');
    });

    it('should return days with correct pluralization (5 дней)', () => {
      const past = new Date(Date.now() - 5 * 86400000).toISOString(); // 5 days ago
      expect(relativeTime(past)).toBe('5 дней назад');
    });

    it('should return months for less than 12 months', () => {
      const past = new Date(Date.now() - 30 * 86400000).toISOString(); // ~1 month ago
      expect(relativeTime(past)).toContain('месяц');
    });

    it('should return months with correct pluralization (1 месяц)', () => {
      const past = new Date(Date.now() - 31 * 86400000).toISOString(); // ~1 month ago
      const result = relativeTime(past);
      expect(result).toMatch(/1 месяц/);
    });

    it('should return years for 12+ months', () => {
      const past = new Date(Date.now() - 365 * 86400000).toISOString(); // ~1 year ago
      const result = relativeTime(past);
      expect(result).toMatch(/год|лет/);
    });
  });
});
