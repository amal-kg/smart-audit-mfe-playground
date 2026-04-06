import { rowMatchesSearch } from './risk-table.search';

describe('rowMatchesSearch', () => {
  it('matches nested JSON strings', () => {
    const values = { name: 'Privacy', riskType: 'operational' };
    expect(rowMatchesSearch(values, 'privacy')).toBe(true);
    expect(rowMatchesSearch(values, 'nomatch')).toBe(false);
  });
});
