import { describe, expect, it } from 'vitest';

import { getErrorMessage } from '../src/utils/errors';
import { getShownAnswers } from '../src/utils/liveQuestion';
import { question } from './fixtures';

const ids = (type: 'multiple_choice' | 'association_hints', shuffle: boolean) =>
  Array.from({ length: 20 }, (_, seed) =>
    getShownAnswers(
      { ...question(type, 1), shuffle_answers: shuffle },
      1_790_000_000_000 + seed,
    ).map((answer) => answer.id),
  );

describe('shuffled answers', () => {
  it('changes between showings, keeps every answer and is stable within one', () => {
    const orders = ids('multiple_choice', true);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(10);
    for (const order of orders)
      expect([...order].sort((a, b) => a - b)).toEqual([
        10, 11, 12, 13, 14, 15,
      ]);
    expect(ids('multiple_choice', true)).toEqual(orders);
  });

  it('keeps the saved order when shuffling is off or not offered', () => {
    for (const order of [
      ...ids('multiple_choice', false),
      ...ids('association_hints', true),
    ])
      expect(order).toEqual([10, 11, 12, 13, 14, 15]);
  });
});

it('shows only the Hebrew part of an error from the main process', () => {
  const remote = new Error(
    "Error invoking remote method 'file:selectAndSaveMedia': Error: ניתן לבחור קובץ PNG, JPG, MP4 או MP3 בלבד.",
  );
  expect(getErrorMessage(remote, 'x')).toBe(
    'ניתן לבחור קובץ PNG, JPG, MP4 או MP3 בלבד.',
  );
  expect(getErrorMessage(null, 'משהו השתבש.')).toBe('משהו השתבש.');
});
