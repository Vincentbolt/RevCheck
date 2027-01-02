import { describe, it, expect } from 'vitest';
import { reviewChange } from '../src/lib/changeReview';

describe('local change review', () => {
  it.each([
    ['Check coating thickness against revised dimensions', 'Engineering'],
    ['Earlier dispatch and urgent shipment required', 'Planning'],
    ['Discount per unit for increased quantity', 'Commercial'],
    ['Confirm tax balance before billing', 'Finance'],
  ])('routes %s', (note, team) => expect(reviewChange(note)?.name).toBe(team));
  it.each(['', 'Hi, how are you?', 'price price price', '12345'])('abstains on "%s"', note => {
    expect(reviewChange(note)).toBeNull();
  });
});
