import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ExcelJS from 'exceljs';
import { createConverter, type PlayerRow, type ReadRows } from './convert-history.js';

export { parseSourceFilename } from './convert-history.js';

function cellText(cell: ExcelJS.Cell): string {
  return (typeof cell.value === 'number' ? String(cell.value) : cell.text).trim();
}

const readWorkbook: ReadRows = async (source, directory) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(resolve(directory, source.file));
  const sheet = source.sheet ? workbook.getWorksheet(source.sheet) : workbook.worksheets[0];
  if (!sheet) throw new Error(`Не удалось прочитать лист ${source.sheet ?? '(первый)'}: ${source.file}`);
  const columns = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, column) => columns.set(cellText(cell), column));
  const rows: PlayerRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    let hasContent = false;
    row.eachCell(cell => { if (cellText(cell)) hasContent = true; });
    if (!hasContent) return;
    const text = (header: string): string => cellText(row.getCell(columns.get(header)!));
    rows.push({
      teamId: text('Team ID'), displayName: text('Название'), place: Number(text('Место')),
      playerId: text('IDplayer'), firstName: text('Имя'), lastName: text('Фамилия'),
    });
  });
  return rows;
};

const { convertSources, writeHistory, writeTournament, runCli } = createConverter(readWorkbook);
export { convertSources, writeHistory, writeTournament };

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await runCli();
}
