import { describe, expect, it } from 'vitest';

import { moveCard, type PipelineCard } from '../fetch-pipeline';

const card: PipelineCard = {
  id: 'deal-1',
  contactId: 'prospect-1',
  name: 'Lumen',
  detail: null,
  partnerType: null,
  followUpDay: null,
  ownerName: null,
};
const columns = [
  { stage: 'DEMO', cards: [card], totalCount: 40 },
  { stage: 'NEGOTIATION', cards: [], totalCount: 0 },
];

describe('moveCard', () => {
  it('moves the card and both totals', () => {
    expect(moveCard(columns, 'deal-1', 'NEGOTIATION')).toEqual([
      { stage: 'DEMO', cards: [], totalCount: 39 },
      { stage: 'NEGOTIATION', cards: [card], totalCount: 1 },
    ]);
  });

  it('ignores a card dropped where it came from or no longer listed', () => {
    expect(moveCard(columns, 'deal-1', 'DEMO')).toBe(columns);
    expect(moveCard(columns, 'gone', 'NEGOTIATION')).toBe(columns);
  });
});
