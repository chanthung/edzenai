import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FieldHelp } from '@/components/ui/field-help';
import { assignmentScope, needsSectionReview, normalizeSection, NULL_SECTION_HELP, type SectionAssignment } from '@/lib/teaching-sections';

export function SectionReviewBadge({ row, sections }: { row: SectionAssignment; sections: string[] }) {
  if (!needsSectionReview(row,sections)) return null;
  return <span className="inline-flex items-center gap-1 flex-wrap">
    <Badge variant="outline" className="font-normal text-xs">⚠ Needs section review</Badge>
    <FieldHelp label="Help about section review"><p>{NULL_SECTION_HELP}</p></FieldHelp>
  </span>;
}
export function AssignmentScopeControls({ row, sections, onChange, disabled }: {
  row: SectionAssignment; sections: string[]; onChange: (row: SectionAssignment) => void; disabled?: boolean;
}) {
  const section = normalizeSection(row.section);
  const options = [...new Set([...sections,...(section ? [section] : [])])];
  return <div className="space-y-2 rounded-xl border p-2 text-xs">
    {sections.length>=2 ? <div className="flex items-center gap-2">
      <span>Section</span>
      <Select value={section ?? '__all'} onValueChange={v=>onChange({...row,section:v==='__all'?null:v})} disabled={disabled}>
        <SelectTrigger className="h-8 flex-1" aria-label={`Section for ${row.class_name}`}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="__all">All Sections</SelectItem>{options.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
      </Select>
    </div> : <p className="text-muted-foreground">{assignmentScope(row)}</p>}
    <SectionReviewBadge row={row} sections={sections} />
    <label className="flex gap-2 items-center justify-between">
      Include in timetable
      <Switch aria-label={`Include ${row.class_name} assignment in timetable`} checked={row.included_in_timetable ?? true}
        onCheckedChange={v=>onChange({...row,included_in_timetable:v})} disabled={disabled} />
    </label>
  </div>;
}
