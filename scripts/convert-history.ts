import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import type { TournamentHistory, Participation, Team } from '../src/model/types.js';
import { getTournament, readTournamentRegistry } from './tournaments.js';

interface SourceEdition { file: string; name: string; sheet?: string }
interface SourceList { editions: SourceEdition[] }

export function parseSourceFilename(file: string): { tournamentId: string; year: number } {
  const match = /^tournament-with-players-(\d+)-(\d{4})\.xlsx$/.exec(basename(file))!;
  return { tournamentId: match[1], year: Number(match[2]) };
}

export interface PlayerRow {
  teamId: string;
  displayName: string;
  ratingName?: string;
  place: number;
  playerId: string;
  firstName: string;
  lastName: string;
}

export type ReadRows = (
  source: SourceEdition & { tournamentId: string; year: number },
  directory: string,
) => Promise<PlayerRow[]>;

function formatPlayerName(firstName: string, lastName: string): string {
  const initial = Array.from(firstName)[0]?.toUpperCase();
  return [lastName, initial ? initial + '.' : ''].filter(Boolean).join(' ');
}

const compareIds = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

export function createConverter(readRows: ReadRows) {
  /** Читает корректные источники по контракту; факты не валидируются. */
  async function convertSources(manifestPath: string): Promise<TournamentHistory> {
    const sources: SourceList = JSON.parse(await readFile(manifestPath, 'utf8'));
    const editions = sources.editions.map(source => ({ ...source, ...parseSourceFilename(source.file) }))
      .sort((a, b) => a.year - b.year);
    const teams = new Map<string, Team>();
    const players = new Map<string, string>();
    const history: TournamentHistory = { schemaVersion: 1, editions: [], teams: [], players: [], participations: [] };
    for (const source of editions) {
      const editionId = String(source.year);
      history.editions.push({ id: editionId, year: source.year, name: source.name.trim(), tournamentId: source.tournamentId });
      const groups = new Map<string, Participation>();
      for (const row of await readRows(source, dirname(manifestPath))) {
        const { teamId, displayName, playerId, place } = row;
        teams.set(teamId, { id: teamId, name: displayName, ...(row.ratingName ? { ratingName: row.ratingName } : {}) });
        players.set(playerId, formatPlayerName(row.firstName.trim(), row.lastName.trim()));
        let participation = groups.get(teamId);
        if (!participation) {
          participation = { id: `${editionId}:${teamId}`, editionId, teamId, displayName, place, playerIds: [] };
          groups.set(teamId, participation);
        }
        participation.playerIds.push(playerId);
      }

      const participations = [...groups.values()].sort((a, b) => a.place - b.place || compareIds(a.teamId, b.teamId));
      for (const participation of participations) participation.playerIds.sort(compareIds);
      history.participations.push(...participations);
    }
    history.teams = [...teams.values()].sort((a, b) => compareIds(a.id, b.id));
    history.players = [...players].sort(([a], [b]) => compareIds(a, b)).map(([id, name]) => ({ id, name }));
    return history;
  }

  async function writeHistory(manifestPath: string, outputPath: string): Promise<TournamentHistory> {
    const history = await convertSources(manifestPath);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(history)}\n`, 'utf8');
    return history;
  }

  /** Пересоздаёт историю только выбранной серии, не обращаясь к другим исходникам. */
  async function writeTournament(slug?: string, root = process.cwd()): Promise<TournamentHistory> {
    const registry = await readTournamentRegistry(root);
    const tournament = getTournament(registry, slug ?? registry.defaultTournament);
    return writeHistory(resolve(root, tournament.sources), resolve(root, 'public', tournament.history));
  }

  async function runCli(): Promise<void> {
    try {
      const history = process.argv[3]
        ? await writeHistory(resolve(process.argv[2]), resolve(process.argv[3]))
        : await writeTournament(process.argv[2]);
      console.log(`История сохранена${process.argv[2] ? `: ${process.argv[2]}` : ''}.\n${history.editions.length} проведений, ${history.participations.length} участий, ${history.players.length} игроков.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }

  return { convertSources, writeHistory, writeTournament, runCli };
}
