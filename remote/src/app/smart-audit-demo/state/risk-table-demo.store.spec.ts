import { TestBed } from '@angular/core/testing';
import { RiskTableDemoStore } from './risk-table-demo.store';

describe('RiskTableDemoStore', () => {
  let store: RiskTableDemoStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RiskTableDemoStore],
    });
    store = TestBed.inject(RiskTableDemoStore);
  });

  it('filters main rows by search', () => {
    store.setMainSearch('Privacy');
    const rows = store.filteredMainRows();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => JSON.stringify(r.values).toLowerCase().includes('privacy'))).toBe(true);
  });

  it('adds a main row', () => {
    const before = store.mainRows().length;
    store.addMainRow();
    expect(store.mainRows().length).toBe(before + 1);
  });
});
