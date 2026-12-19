import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { IpaHelpStore } from './ipa-help.store';

describe('IpaHelpStore', () => {
  let store: IpaHelpStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [IpaHelpStore],
    });
    store = TestBed.inject(IpaHelpStore);
  });

  it('starts with no active term', () => {
    expect(store.activeTermId()).toBeNull();
  });

  it('opens a term by id', () => {
    store.open('phoneme');
    expect(store.activeTermId()).toBe('phoneme');
  });

  it('closes the active term', () => {
    store.open('height');
    expect(store.activeTermId()).toBe('height');
    store.close();
    expect(store.activeTermId()).toBeNull();
  });

  it('switches the active term', () => {
    store.open('phoneme');
    expect(store.activeTermId()).toBe('phoneme');
    store.open('height');
    expect(store.activeTermId()).toBe('height');
  });

  it('returns all terms for an empty query', () => {
    store.setQuery('');
    expect(store.results().length).toBeGreaterThan(5);
  });

  it('filters results by query', () => {
    store.setQuery('фонема');
    const results = store.results();
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].term).toBe('Фонема');
  });

  it('returns empty results for an unmatched query', () => {
    store.setQuery('zzzzz_nonexistent');
    expect(store.results()).toEqual([]);
  });

  it('updates results when query changes', () => {
    store.setQuery('звук');
    expect(store.results().length).toBeGreaterThan(0);

    store.setQuery('');
    expect(store.results().length).toBeGreaterThan(5);

    store.setQuery('zzzzz_nonexistent');
    expect(store.results()).toEqual([]);
  });
});
