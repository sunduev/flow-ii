import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamNames } from '../.test-build/history/index.js';

test('Второе название нужно только при отличии от названия рейтинга', () => {
  const index = { teamById: new Map([
    ['173', { ratingName: 'ЮМА', name: 'ЮМА' }],
    ['42', { name: 'Последнее название из XLSX' }],
  ]) };
  assert.deepEqual(teamNames(index, { teamId: '173', displayName: 'ЮМА-Энергокапитал' }),
    { label: 'ЮМА', tournamentName: 'ЮМА-Энергокапитал' });
  assert.deepEqual(teamNames(index, { teamId: '173', displayName: 'ЮМА' }),
    { label: 'ЮМА', tournamentName: null });
  assert.deepEqual(teamNames(index, { teamId: '42', displayName: 'Старое название' }),
    { label: 'Старое название', tournamentName: null });
});
