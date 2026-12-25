import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createConverter, type ReadRows } from './convert-history.js';

interface TeamResult {
  team: { id: number; name: string };
  current: { name: string };
  position: number;
  teamMembers: { player: { id: number; name: string; surname: string } }[];
}

const readResults: ReadRows = async ({ tournamentId }) => {
  const url = `https://api.rating.chgk.info/tournaments/${tournamentId}/results?includeTeamMembers=1`;
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Турнир ${tournamentId}: HTTP ${response.status}`);
  const results = await response.json() as TeamResult[];
  return results.flatMap(result => result.teamMembers.map(({ player }) => ({
    teamId: String(result.team.id),
    ratingName: result.team.name.trim(),
    // current — название на этом турнире, team — карточка команды в рейтинге.
    displayName: result.current.name.trim(),
    place: result.position,
    playerId: String(player.id),
    firstName: player.name,
    lastName: player.surname,
  })));
};

const { writeHistory, runCli } = createConverter(readResults);
export { writeHistory as writeApiHistory };

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runCli();
}
