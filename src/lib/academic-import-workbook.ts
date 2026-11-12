import * as XLSX from 'xlsx';
import { COLUMNS, matchTeacherHeader } from '@/lib/teacher-import';
import { SHEETS, type AcademicRow, type ImportContext, type SubjectAlias } from '../../supabase/functions/_shared/academic-import';
export * from '../../supabase/functions/_shared/academic-import';
export const ACADEMIC_HEADERS = {
  Teachers: [...COLUMNS, 'academic_year'],
  'Teaching Assignments': ['teacher','subject','class','section','academic_year'],
  'Class Subjects': ['class','subject','academic_year'],
  'Class Teachers': ['class','section','teacher','academic_year'],
} as const;
function header(value: unknown, teachers: boolean) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[\s-]+/g,'_');
  if (teachers) return matchTeacherHeader(raw) ?? raw;
  return ({ teacher_name: 'teacher', teacher_identifier: 'teacher', class_name: 'class', subject_name: 'subject', year: 'academic_year', weekly_periods: 'periods_per_week', double_periods: 'consecutive_periods' } as Record<string,string>)[raw] ?? raw;
}
export function parseAcademicWorkbook(bytes: ArrayBuffer): AcademicRow[] {
  const wb = XLSX.read(bytes, { type: 'array' });
  const rows: AcademicRow[] = [];
  for (const sheet of SHEETS) {
    const sheetName = wb.SheetNames.find(n => n.trim().toLowerCase() === sheet.toLowerCase());
    if (!sheetName) continue;
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: '', raw: true });
    const required = sheet === 'Teachers' ? ['full_name'] : sheet === 'Class Teachers' ? ['class','teacher'] : sheet === 'Class Subjects' ? ['class','subject'] : ['teacher','subject','class'];
    const idx = grid.findIndex(cells => required.every(r => cells.some(c => header(c, sheet === 'Teachers') === r)));
    if (idx < 0) throw new Error(`${sheet}: required headers are missing.`);
    const headers = grid[idx].map(c => header(c, sheet === 'Teachers'));
    if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new Error(`${sheet}: duplicate headers need correction.`);
    grid.slice(idx + 1).forEach((cells,i) => {
      if (!cells.some(c => String(c ?? '').trim())) return;
      const values: Record<string,string> = {};
      headers.forEach((key,j) => {
        if (!key) return;
        const cell = cells[j];
        if (['date_of_birth','date_of_joining'].includes(key) && typeof cell === 'number') {
          const d = XLSX.SSF.parse_date_code(cell); values[key] = d ? `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}` : String(cell);
        } else values[key] = String(cell ?? '').trim();
      });
      rows.push({ key: `${sheet}:${idx+i+2}`, sheet, rowNumber: idx+i+2, values });
    });
  }
  if (!rows.length) throw new Error('No records found in the four supported worksheets.');
  if (rows.length > 500) throw new Error('Upload at most 500 rows across all worksheets.');
  return rows;
}
// Alias lists are editable import aids, not a second source of academic truth.
export function aliasStorageKey(schoolId: string) { return `edzen-academic-aliases:${schoolId}`; }
export function readAliases(schoolId: string): SubjectAlias[] {
  try { const raw = JSON.parse(localStorage.getItem(aliasStorageKey(schoolId)) ?? '[]'); return Array.isArray(raw) ? raw.filter(a => typeof a.alias === 'string' && typeof a.subjectId === 'string') : []; } catch { return []; }
}
export async function academicTemplate(context: ImportContext): Promise<Blob> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook(); wb.creator = 'EdZen AI';
  const lists = wb.addWorksheet('_Lists'); lists.state = 'veryHidden';
  const columns = [context.classes, context.sections, context.subjects.map(s => s.name), context.teachers.filter(t => t.role === 'teacher').map(t => t.employee_id ?? t.name), [context.yearName]];
  columns.forEach((values,col) => values.forEach((value,i) => { lists.getCell(i+1,col+1).value = value; }));
  for (const name of SHEETS) {
    const ws = wb.addWorksheet(name); const headers = [...ACADEMIC_HEADERS[name]];
    ws.addRow([`EdZen AI · ${name} · ${context.yearName}`]);
    ws.addRow([name === 'Teachers' ? 'Required: full_name. Email/login optional. Existing records: use Employee ID. Blank fields preserve saved values.' : name === 'Teaching Assignments' ? 'Required: teacher, subject, class. Blank section = all sections. Nonblank sections are held for Stage 1.' : name === 'Class Subjects' ? 'Required: class, subject. Saves class offerings only; weekly periods and active/draft demand stay in Subject Requirements.' : 'Required: class, teacher. Review/export only: year-scoped homeroom storage is not yet available.']);
    ws.addRow(['Example only (not imported):', name === 'Teachers' ? 'Teacher Name; blank email allowed' : `Class 6 / Mathematics / Teacher Name${name === 'Teaching Assignments' ? ' / blank section' : ''}`]);
    ws.addRow(headers); ws.views = [{ state: 'frozen', ySplit: 4 }];
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } };
    ws.getRow(4).font = { bold: true }; ws.getRow(4).height = 26;
    ws.getRow(1).font = { bold: true, size: 16 }; ws.getRow(2).height = 48; ws.getRow(2).alignment = { wrapText: true, vertical: 'middle' };
    ws.mergeCells(1,1,1,headers.length); ws.mergeCells(2,1,2,headers.length);
    ws.columns = headers.map(h => ({ width: h === 'qualification' || h === 'email_address' ? 32 : 24 }));
    headers.forEach((h,j) => {
      const col = h === 'class' ? 1 : h === 'section' ? 2 : h === 'subject' ? 3 : h === 'teacher' ? 4 : h === 'academic_year' ? 5 : 0;
      for (let r=5;r<=504;r++) {
        const cell = ws.getCell(r,j+1);
        if (col && columns[col-1].length) cell.dataValidation = { type: 'list', allowBlank: true, formulae: [`'_Lists'!$${String.fromCharCode(64+col)}$1:$${String.fromCharCode(64+col)}$${columns[col-1].length}`], showErrorMessage: false };
        if (h === 'status') cell.dataValidation = { type: 'list', allowBlank: true, formulae: ['"active,inactive,on_leave,resigned"'] };
        if (h === 'employment_type') cell.dataValidation = { type: 'list', allowBlank: true, formulae: ['"full_time,part_time,contractual,substitute"'] };
      }
    });
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export function exportAcademicRows(rows: AcademicRow[], filename: string, outcomes?: { key: string; status: string; message: string }[]) {
  const wb = XLSX.utils.book_new();
  for (const sheet of SHEETS) {
    const selected = rows.filter(r => r.sheet === sheet); if (!selected.length) continue;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(selected.map(r => ({ ...r.values, excel_row: r.rowNumber, disposition: outcomes?.find(o => o.key === r.key)?.status ?? (r.skipped ? 'Skipped / held' : 'Held'), reason: outcomes?.find(o => o.key === r.key)?.message ?? '' }))), sheet);
  }
  XLSX.writeFile(wb, `${filename}.xlsx`);
}