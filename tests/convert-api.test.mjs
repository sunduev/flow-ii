import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeApiHistory } from '../.script-build/scripts/convert-api.js';

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'flow-api-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = join(dir, 'sources.json');
  const output = join(dir, 'history.json');
  await writeFile(manifest, JSON.stringify({ editions: [
    { file: 'source/tournament-with-players-76-2005.xlsx', name: 'ЧР — 2005' },
    { file: 'tournament-with-players-22-2004.xlsx', name: 'ЧР — 2004' },
  ] }));
  return [manifest, output];
}

test('API без таблиц сохраняет названия по годам, места и всех игроков', async t => {
  const paths = await setup(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url));
    return Response.json([{
      team: { id: 173, name: 'ЮМА' },
      current: { name: calls.length === 1 ? 'ЮМА-Энергокапитал' : 'ЮМА - Энергокапитал' },
      position: 6.5,
      teamMembers: [
        { flag: 0, player: { id: 2, surname: ' Иванов ', name: ' Иван ', patronymic: 'Иванович' } },
        { player: { id: 10, surname: 'Петров', name: 'Пётр' } },
      ],
    }]);
  });
  await writeApiHistory(...paths);
  assert.deepEqual(calls, ['22', '76'].map(id =>
    'https://api.rating.chgk.info/tournaments/' + id + '/results?includeTeamMembers=1'));
  const history = JSON.parse(await readFile(paths[1], 'utf8'));
  assert.deepEqual(history.editions.map(e => [e.year, e.tournamentId]), [[2004, '22'], [2005, '76']]);
  assert.deepEqual(history.participations[0], {
    id: '2004:173', editionId: '2004', teamId: '173', displayName: 'ЮМА-Энергокапитал',
    place: 6.5, playerIds: ['10', '2'],
  });
  assert.deepEqual(history.teams, [{ id: '173', name: 'ЮМА - Энергокапитал', ratingName: 'ЮМА' }]);
  assert.deepEqual(history.players, [{ id: '10', name: 'Петров П.' }, { id: '2', name: 'Иванов И.' }]);
});

test('Ошибка HTTP прерывает импорт без замены истории и перехода на XLSX', async t => {
  const paths = await setup(t);
  await writeFile(paths[1], 'previous');
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  await assert.rejects(writeApiHistory(...paths), /22.*503/);
  assert.equal(await readFile(paths[1], 'utf8'), 'previous');
});
