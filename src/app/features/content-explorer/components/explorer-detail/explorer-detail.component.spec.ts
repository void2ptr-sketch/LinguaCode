import { TestBed, ComponentFixture } from '@angular/core/testing';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { AuthStore } from '../../../../entities/auth/services/auth.store';
import { CourseSearchService } from '../../../../entities/course/search/course-search.service';
import { ProgramsApiService } from '../../../../entities/program/api/programs-api.service';
import { ScenarioSearchService } from '../../../../entities/scenario/search/scenario-search.service';
import { CardSearchService } from '../../../../entities/card/search/card-search.service';
import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import { ExportImportPanelComponent } from '../../../../shared/export/ui/export-import-panel';

import { ContentExplorerStore, ExplorerNode } from '../../services/content-explorer.store';
import { ExplorerDetailComponent } from './explorer-detail.component';

describe('ExplorerDetailComponent — course management actions', () => {
  let fixture: ComponentFixture<ExplorerDetailComponent>;
  let store: ContentExplorerStore;

  function setup(): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ExplorerDetailComponent, ExportImportPanelComponent],
      providers: [
        ContentExplorerStore,
        {
          provide: CourseSearchService,
          useValue: { search: vi.fn(), getById: vi.fn(), clearGetByIdCache: vi.fn() },
        },
        { provide: ProgramsApiService, useValue: { getById: vi.fn() } },
        { provide: ScenarioSearchService, useValue: { getByIdBatch: vi.fn() } },
        { provide: CardSearchService, useValue: {} },
        { provide: AuthStore, useValue: { user: () => null } },
        { provide: AppLoggerService, useValue: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } },
      ],
    });

    store = TestBed.inject(ContentExplorerStore);
    fixture = TestBed.createComponent(ExplorerDetailComponent);
  }

  function selectScenarioNode(editable: boolean, published = false): ExplorerNode {
    const node = new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l1',
      title: 'Мой сценарий',
      meta: 'Сценарий · fixed',
      editable,
      data: {
        id: 's1',
        title: 'Мой сценарий',
        authorId: 'user-1',
        cardSource: { mode: 'fixed', cardIds: [] },
        published,
        updatedAt: '',
      },
    });
    store.selectNode(node);
    fixture.detectChanges();
    return node;
  }

  function selectCourseNode(editable: boolean): ExplorerNode {
    const node = new ExplorerNode({
      kind: 'course',
      id: 'course-1',
      parentId: null,
      title: 'Английский A1',
      meta: 'Каталог · 1 трек(ов)',
      editable,
      data: {},
    });
    store.selectNode(node);
    fixture.detectChanges();
    return node;
  }

  function findButton(label: string): HTMLButtonElement | undefined {
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    return buttons.find((b) => (b.textContent ?? '').includes(label));
  }

  beforeEach(() => {
    setup();
  });

  it('should render empty state when no node is selected', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Выберите элемент в дереве контента');
  });

  it('should show export/import panel and delete button for an own (editable) course', () => {
    selectCourseNode(true);
    expect(findButton('Добавить программу')).toBeDefined();
    expect(fixture.nativeElement.querySelector('app-export-import-panel')).toBeDefined();
    expect(findButton('Удалить')).toBeDefined();
  });

  it('should show export/import panel for any selected node', () => {
    selectCourseNode(false);
    expect(findButton('Добавить программу')).toBeUndefined();
    // ExportImportPanel доступен для любого узла
    expect(fixture.nativeElement.querySelector('app-export-import-panel')).toBeDefined();
    expect(findButton('Удалить')).toBeUndefined();
  });

  it('should emit deleteRequested when «Удалить» clicked', () => {
    selectCourseNode(true);
    const spy = vi.fn();
    fixture.componentInstance.deleteRequested.subscribe(spy);

    findButton('Удалить')?.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalled();
  });

  it('should show the «Удалить» button for an own (editable) scenario', () => {
    selectScenarioNode(true);
    expect(findButton('Удалить')).toBeDefined();
    expect(fixture.componentInstance['canEditOwnScenario']()).toBe(true);
  });

  it('should hide the «Удалить» button for a foreign (read-only) scenario', () => {
    selectScenarioNode(false);
    expect(findButton('Удалить')).toBeUndefined();
    expect(fixture.componentInstance['canEditOwnScenario']()).toBe(false);
  });

  it('should emit deleteScenarioRequested when the scenario «Удалить» button is clicked', () => {
    selectScenarioNode(true);
    const spy = vi.fn();
    fixture.componentInstance.deleteScenarioRequested.subscribe(spy);

    findButton('Удалить')?.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalled();
  });

  it('should show the «Черновик» badge for an unpublished scenario node', () => {
    selectScenarioNode(true, false);
    const badge = fixture.nativeElement.querySelector('.explorer-detail__status');
    expect(badge).not.toBeNull();
    expect(badge.textContent).toContain('Черновик');
    expect(badge.classList).not.toContain('explorer-detail__status--published');
  });

  it('should show the «Опубликован» badge for a published scenario node', () => {
    selectScenarioNode(false, true);
    const badge = fixture.nativeElement.querySelector('.explorer-detail__status');
    expect(badge).not.toBeNull();
    expect(badge.textContent).toContain('Опубликован');
    expect(badge.classList).toContain('explorer-detail__status--published');
  });

  it('should read the badge status from node data (Scenario entity)', () => {
    selectScenarioNode(true, true);
    expect(fixture.componentInstance['scenarioPublished']()).toBe(true);

    selectScenarioNode(true, false);
    expect(fixture.componentInstance['scenarioPublished']()).toBe(false);
  });

  it('should not show the status badge for non-scenario nodes', () => {
    selectCourseNode(true);
    expect(fixture.nativeElement.querySelector('.explorer-detail__status')).toBeNull();
  });

  it('should not emit deleteRequested (course intent) from the scenario delete button', () => {
    selectScenarioNode(true);
    const courseDeleteSpy = vi.fn();
    const scenarioDeleteSpy = vi.fn();
    fixture.componentInstance.deleteRequested.subscribe(courseDeleteSpy);
    fixture.componentInstance.deleteScenarioRequested.subscribe(scenarioDeleteSpy);

    findButton('Удалить')?.click();
    fixture.detectChanges();

    expect(scenarioDeleteSpy).toHaveBeenCalled();
    expect(courseDeleteSpy).not.toHaveBeenCalled();
  });

  it('should show the «Добавить карточку» menu trigger for an own (editable) scenario', () => {
    selectScenarioNode(true);
    expect(findButton('Добавить карточку')).toBeDefined();
  });

  it('should hide the «Добавить карточку» button for a foreign (read-only) scenario', () => {
    selectScenarioNode(false);
    expect(findButton('Добавить карточку')).toBeUndefined();
  });

  it('should emit createCardRequested with the selected kind instead of editRequested', () => {
    selectScenarioNode(true);
    const createSpy = vi.fn();
    const editSpy = vi.fn();
    fixture.componentInstance.createCardRequested.subscribe(createSpy);
    fixture.componentInstance.editRequested.subscribe(editSpy);

    fixture.componentInstance['onCreateCardOfKind']('flip');

    expect(createSpy).toHaveBeenCalledWith('flip');
    expect(editSpy).not.toHaveBeenCalled();
  });

  it('should offer all card kinds in the scenario add-card menu', () => {
    selectScenarioNode(true);
    const codes = fixture.componentInstance.cardKinds().map((kind) => kind.code);

    expect(codes).toContain('select');
    expect(codes).toContain('flip');
    expect(codes).toContain('code-trace');
  });

  it('should emit actionRequested when export/import action is triggered', () => {
    selectCourseNode(true);
    const spy = vi.fn();
    fixture.componentInstance.actionRequested.subscribe(spy);

    const panel = fixture.nativeElement.querySelector('app-export-import-panel');
    expect(panel).toBeDefined();

    // Simulate action from the panel
    fixture.componentInstance.onExportImportAction({ action: 'pdf-without-hints' });
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith({ action: 'pdf-without-hints' });
  });
});
