import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it } from 'vitest';

import { FeedbackFiltersComponent, type FeedbackFiltersValue } from './feedback-filters.component';

describe('FeedbackFiltersComponent', () => {
  let fixture: ComponentFixture<FeedbackFiltersComponent>;
  let component: FeedbackFiltersComponent;
  let emitted: FeedbackFiltersValue[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeedbackFiltersComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();

    fixture = TestBed.createComponent(FeedbackFiltersComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.filtersChange.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
  });

  it('renders four multi-selects and the action buttons', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelectorAll('mat-select').length).toBe(4);
    expect(text).toContain('Статус');
    expect(text).toContain('Серьёзность');
    expect(text).toContain('Тип обращения');
    expect(text).toContain('Тип сущности');
    expect(text).toContain('Активные');
    expect(text).toContain('Сбросить');
  });

  it('emits the full multi-selection while preserving untouched filters', () => {
    fixture.componentRef.setInput('severity', ['HIGH']);
    fixture.componentRef.setInput('feedbackType', ['WRONG_TEXT']);

    component.onStatusChange(['NEW', 'UNDER_REVIEW']);

    expect(emitted.at(-1)).toEqual({
      status: ['NEW', 'UNDER_REVIEW'],
      severity: ['HIGH'],
      feedbackType: ['WRONG_TEXT'],
      entityType: [],
    });
  });

  it('supports multi-selection for every filter', () => {
    fixture.componentRef.setInput('status', ['NEW']);
    fixture.componentRef.setInput('severity', ['CRITICAL']);
    fixture.componentRef.setInput('feedbackType', ['NEEDS_CODE']);
    fixture.componentRef.setInput('entityType', ['CARD']);

    component.onSeverityChange(['HIGH', 'CRITICAL']);

    expect(emitted.at(-1)).toEqual({
      status: ['NEW'],
      severity: ['HIGH', 'CRITICAL'],
      feedbackType: ['NEEDS_CODE'],
      entityType: ['CARD'],
    });
  });

  it('applies the «Активные» preset', () => {
    fixture.componentRef.setInput('severity', ['LOW']);

    component.onActivePreset();

    expect(emitted.at(-1)).toEqual({
      status: ['NEW', 'UNDER_REVIEW'],
      severity: ['LOW'],
      feedbackType: [],
      entityType: [],
    });
  });

  it('resets every filter', () => {
    fixture.componentRef.setInput('status', ['NEW']);
    fixture.componentRef.setInput('severity', ['HIGH']);
    fixture.componentRef.setInput('feedbackType', ['OTHER']);
    fixture.componentRef.setInput('entityType', ['APP']);

    component.onReset();

    expect(emitted.at(-1)).toEqual({
      status: [],
      severity: [],
      feedbackType: [],
      entityType: [],
    });
  });
});
