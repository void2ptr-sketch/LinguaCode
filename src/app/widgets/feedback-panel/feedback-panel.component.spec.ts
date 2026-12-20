import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FeedbackPanelComponent } from './feedback-panel.component';
import { AuthStore } from '../../entities/auth/services/auth.store';
import { RoleService } from '../../entities/auth/services/role.service';
import { FeedbackStore } from '../../entities/feedback/models/feedback.store';
import { type FeedbackListStatusChange } from '../../entities/feedback/components/feedback-list.component';
import type {
  FeedbackSeverity,
  FeedbackStatus,
  FeedbackType,
} from '../../entities/feedback/models/feedback.types';

const mockFeedback = {
  id: '1',
  status: 'NEW' as FeedbackStatus,
  severity: 'HIGH' as FeedbackSeverity,
  entityType: 'CARD',
  contentAuthorId: 'user1',
  message: 'Test feedback',
};

describe('FeedbackPanelComponent', () => {
  let store: {
    loadReferences: ReturnType<typeof vi.fn>;
    loadAllFeedbacks: ReturnType<typeof vi.fn>;
    loadCommentsFor: ReturnType<typeof vi.fn>;
    statuses: ReturnType<typeof signal>;
    severities: ReturnType<typeof signal>;
    types: ReturnType<typeof signal>;
    loading: ReturnType<typeof signal>;
    error: ReturnType<typeof signal>;
    allFeedbacks: ReturnType<typeof signal>;
    allFeedbacksTotalSignal: ReturnType<typeof signal>;
    commentsByFeedback: ReturnType<typeof signal>;
    currentFeedbacks: ReturnType<typeof signal>;
    changeStatus: ReturnType<typeof vi.fn>;
    addCommentTo: ReturnType<typeof vi.fn>;
    commentsFor: ReturnType<typeof vi.fn>;
  };
  let authStore: {
    user: ReturnType<typeof signal>;
  };
  let roleService: {
    isAdmin: ReturnType<typeof vi.fn>;
    isAuthor: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = {
      loadReferences: vi.fn(),
      loadAllFeedbacks: vi.fn(),
      loadCommentsFor: vi.fn(),
      statuses: signal([
        'NEW',
        'UNDER_REVIEW',
        'RESOLVED',
        'REJECTED',
      ] as readonly FeedbackStatus[]),
      severities: signal(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as readonly FeedbackSeverity[]),
      types: signal(['CARD', 'SCENARIO', 'LESSON'] as unknown as readonly FeedbackType[]),
      loading: signal(false),
      error: signal(null as string | null),
      allFeedbacks: signal([mockFeedback]),
      allFeedbacksTotalSignal: signal(1),
      commentsByFeedback: signal(new Map()),
      currentFeedbacks: signal([mockFeedback]),
      changeStatus: vi.fn().mockResolvedValue(mockFeedback),
      addCommentTo: vi.fn().mockResolvedValue({ id: 1, body: 'test' }),
      commentsFor: vi.fn().mockReturnValue([]),
    };

    authStore = {
      user: signal({ id: 'user1' }),
    };

    roleService = {
      isAdmin: vi.fn().mockReturnValue(false),
      isAuthor: vi.fn().mockReturnValue(true),
    };

    TestBed.configureTestingModule({
      imports: [FeedbackPanelComponent],
      providers: [
        { provide: FeedbackStore, useValue: store },
        { provide: AuthStore, useValue: authStore },
        { provide: RoleService, useValue: roleService },
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('loads references and feedbacks on init', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(store.loadReferences).toHaveBeenCalled();
    expect(store.loadAllFeedbacks).toHaveBeenCalled();
  });

  it('computes currentUserId from auth store', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.currentUserId()).toBe('user1');
  });

  it('computes reviewable as true when user is author', () => {
    roleService.isAdmin.mockReturnValue(false);
    roleService.isAuthor.mockReturnValue(true);

    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewable()).toBe(true);
  });

  it('computes reviewable as true when user is admin', () => {
    roleService.isAdmin.mockReturnValue(true);
    roleService.isAuthor.mockReturnValue(false);

    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewable()).toBe(true);
  });

  it('computes reviewable as false when user is neither admin nor author', () => {
    roleService.isAdmin.mockReturnValue(false);
    roleService.isAuthor.mockReturnValue(false);

    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.reviewable()).toBe(false);
  });

  it('computes status counts', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const counts = fixture.componentInstance.statusCounts();
    expect(counts.NEW).toBe(1);
    expect(counts.UNDER_REVIEW).toBe(0);
    expect(counts.RESOLVED).toBe(0);
    expect(counts.REJECTED).toBe(0);
  });

  it('computes total count from store', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.totalCount()).toBe(1);
  });

  it('has correct status options', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const options = fixture.componentInstance.statusOptions;
    expect(options.length).toBe(5);
    expect(options[0].label).toBe('Все статусы');
    expect(options[1].label).toBe('Новый');
  });

  it('has correct severity options', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const options = fixture.componentInstance.severityOptions;
    expect(options.length).toBe(5);
    expect(options[0].label).toBe('Вся серьёзность');
    expect(options[1].label).toBe('Критический');
  });

  it('has correct entity type options', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const options = fixture.componentInstance.entityTypeOptions;
    expect(options.length).toBe(7);
    expect(options[0].label).toBe('Все типы');
    expect(options[1].label).toBe('Карточка');
  });

  it('resets all filters', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.filterStatus.set('NEW');
    component.filterSeverity.set('HIGH');
    component.filterEntityType.set('CARD');
    component.currentPage.set(5);

    component.resetFilters();

    expect(component.filterStatus()).toBe('');
    expect(component.filterSeverity()).toBe('');
    expect(component.filterEntityType()).toBe('');
    expect(component.currentPage()).toBe(0);
  });

  it('loads feedbacks with current filters', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.filterStatus.set('NEW');
    component.filterSeverity.set('HIGH');
    component.filterEntityType.set('CARD');

    component.loadFeedbacks();

    expect(store.loadAllFeedbacks).toHaveBeenCalledWith({
      pageable: { page: 0, size: 20 },
      status: ['NEW'],
      severity: ['HIGH'],
      entityType: 'CARD',
    });
  });

  it('loads feedbacks without filters when empty', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.filterStatus.set('');
    component.filterSeverity.set('');
    component.filterEntityType.set('');

    component.loadFeedbacks();

    expect(store.loadAllFeedbacks).toHaveBeenCalledWith({
      pageable: { page: 0, size: 20 },
    });
  });

  it('refreshes on status change', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.onStatusChange({ feedbackId: 1 } as FeedbackListStatusChange);

    expect(store.loadAllFeedbacks).toHaveBeenCalled();
  });

  it('returns correct badge color for NEW', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeColor('NEW')).toBe('primary');
  });

  it('returns correct badge color for UNDER_REVIEW', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeColor('UNDER_REVIEW')).toBe('accent');
  });

  it('returns correct badge color for RESOLVED', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeColor('RESOLVED')).toBe('primary');
  });

  it('returns correct badge color for REJECTED', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeColor('REJECTED')).toBe('warn');
  });

  it('returns correct warn status', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusWarn('REJECTED')).toBe(true);
    expect(fixture.componentInstance.statusWarn('NEW')).toBe(false);
  });

  it('returns correct badge icon for NEW', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeIcon('NEW')).toBe('edit');
  });

  it('returns correct badge icon for UNDER_REVIEW', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeIcon('UNDER_REVIEW')).toBe('visibility');
  });

  it('returns correct badge icon for RESOLVED', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeIcon('RESOLVED')).toBe('check_circle');
  });

  it('returns correct badge icon for REJECTED', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statusBadgeIcon('REJECTED')).toBe('cancel');
  });

  it('exposes loading state from store', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.loading).toBeTruthy();
  });

  it('exposes reference data from store', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.statuses).toBeTruthy();
    expect(fixture.componentInstance.severities).toBeTruthy();
    expect(fixture.componentInstance.types).toBeTruthy();
  });

  it('handles multiple feedbacks with different statuses', () => {
    const multiFeedbacks = [
      { ...mockFeedback, status: 'NEW' as FeedbackStatus },
      { ...mockFeedback, id: '2', status: 'RESOLVED' as FeedbackStatus },
      { ...mockFeedback, id: '3', status: 'REJECTED' as FeedbackStatus },
    ];
    store.allFeedbacks.set(multiFeedbacks);

    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const counts = fixture.componentInstance.statusCounts();
    expect(counts.NEW).toBe(1);
    expect(counts.RESOLVED).toBe(1);
    expect(counts.REJECTED).toBe(1);
  });

  it('handles null user from auth store', () => {
    authStore.user.set(null);

    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.currentUserId()).toBeNull();
  });

  it('uses page size of 20', () => {
    const fixture = TestBed.createComponent(FeedbackPanelComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.loadFeedbacks();

    expect(store.loadAllFeedbacks).toHaveBeenCalledWith(
      expect.objectContaining({
        pageable: expect.objectContaining({ size: 20 }),
      }),
    );
  });
});
