import { useMemo, useState, type ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTeacherSubjects } from '@/hooks/useTeacherSubjects';
import { useTeachingSections } from '@/hooks/useTeachingSections';
import type { SchoolTeachingAssignment } from '@/hooks/useTeachingAssignments';
import type { Teacher } from '@/hooks/useTeachers';
import { assignmentKey, lostCoverage, normalizeSection, type SectionAssignment } from '@/lib/teaching-sections';
import { AssignmentScopeControls } from './AssignmentScopeControls';

interface Props {
  subjectId:string;subjectName:string;className:string;academicYearId:string;
  teachers:Teacher[];assignments:SchoolTeachingAssignment[];trigger:ReactNode;disabled?:boolean;
}
export function AssignTeachersPopover({subjectId,subjectName,className,academicYearId,teachers,assignments,trigger,disabled}:Props) {
  const {updateAssignments,splitAssignments}=useTeacherSubjects(undefined,null);
  const {data:sectionMap={},isLoading:loadingSections,error:sectionsError}=useTeachingSections(academicYearId);
  const sections=sectionMap[className] ?? [];
  const [open,setOpen]=useState(false);
  const [search,setSearch]=useState('');
  const [rows,setRows]=useState<SectionAssignment[]>([]);
  const [saving,setSaving]=useState(false);
  const [warning,setWarning]=useState<string[]>([]);
  const [splitRow,setSplitRow]=useState<SectionAssignment | null>(null);
  const [splitTeachers,setSplitTeachers]=useState<Record<string,string>>({});
  const current=useMemo(()=>assignments.filter(a=>a.subject_id===subjectId&&a.class_name===className),[assignments,subjectId,className]);
  const list=teachers.filter(t=>t.role==='teacher'&&(t.is_active||current.some(a=>a.teacher_id===t.id)))
    .filter(t=>!search.trim()||t.name.toLowerCase().includes(search.trim().toLowerCase()));
  const onOpenChange=(o:boolean)=>{setOpen(o);if(o){setRows(current);setSearch('');setWarning([]);setSplitRow(null);}};
  const toggle=(id:string)=>{setWarning([]);setRows(prev=>prev.some(r=>r.teacher_id===id)?prev.filter(r=>r.teacher_id!==id):[...prev,{teacher_id:id,subject_id:subjectId,class_name:className,section:null,included_in_timetable:true}]);};
  const save=async(confirmed=false)=>{
    const after=[...assignments.filter(a=>!(a.subject_id===subjectId&&a.class_name===className)),...rows];
    // Warn only when a per-row dropdown narrows existing section coverage (not teacher removal or Split).
    const narrowed=rows.some(r=>current.some(c=>c.id===r.id&&normalizeSection(c.section)!==normalizeSection(r.section)));
    const lost=narrowed?lostCoverage(assignments,after,subjectId,className,sections):[];
    if(lost.length&&!confirmed){setWarning(lost);return;}
    setSaving(true);
    try {
      for(const teacherId of new Set([...current,...rows].map(a=>a.teacher_id).filter((id):id is string=>!!id))) {
        const old=current.filter(r=>r.teacher_id===teacherId);
        const next=rows.filter(r=>r.teacher_id===teacherId);
        const signature=(a:SectionAssignment[])=>JSON.stringify(a.map(r=>[assignmentKey(r),r.included_in_timetable??true]).sort());
        if(signature(old)===signature(next)) continue;
        const others=assignments.filter(a=>a.teacher_id===teacherId&&!(a.subject_id===subjectId&&a.class_name===className));
        await updateAssignments.mutateAsync({teacherId,academicYearId,assignments:[...others,...next]});
      }
      setOpen(false);
    } catch { /* mutation reports failure and refreshes */ } finally {setSaving(false);}
  };
  const beginSplit=(row:SectionAssignment)=>{
    setSplitRow(row);setSplitTeachers(Object.fromEntries(sections.map(s=>[s,row.teacher_id ?? ''])));setWarning([]);
  };
  const saveSplit=async()=>{
    if(!splitRow) return;
    setSaving(true);
    try {await splitAssignments.mutateAsync({row:splitRow,academicYearId,teachers:splitTeachers});setOpen(false);} catch {} finally {setSaving(false);}
  };
  const blocked=saving||loadingSections||!!sectionsError;
  return <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger asChild disabled={disabled}>{trigger}</PopoverTrigger>
    <PopoverContent className="w-80 max-w-[calc(100vw-24px)] p-3 space-y-3" align="start">
      <div><p className="text-sm font-medium">{subjectName}</p><p className="text-xs text-muted-foreground">{className}</p></div>
      {sectionsError&&<p role="alert" className="text-sm text-destructive">Could not load configured sections. Please retry.</p>}
      {splitRow ? <div className="space-y-3">
        <p className="text-sm font-medium">Split this assignment across sections</p>
        {sections.map(s=><div key={s} className="flex gap-2 items-center text-sm"><span>Section {s}</span>
          <Select value={splitTeachers[s]} onValueChange={v=>setSplitTeachers(p=>({...p,[s]:v}))}>
            <SelectTrigger className="flex-1" aria-label={`Teacher for Section ${s}`}><SelectValue /></SelectTrigger>
            <SelectContent>{teachers.filter(t=>t.role==='teacher'&&(t.is_active||t.id===splitRow.teacher_id)).map(t=><SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>)}
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={()=>setSplitRow(null)} disabled={saving}>Back</Button><Button size="sm" onClick={saveSplit} disabled={blocked}>Save split</Button></div>
      </div> : <>
        <Input placeholder="Search teachers" value={search} onChange={e=>setSearch(e.target.value)} className="h-8" />
        <div className="max-h-80 overflow-y-auto space-y-3">
          {list.length===0&&<p className="text-xs text-muted-foreground">No teachers available.</p>}
          {list.map(t=><div key={t.id} className="space-y-1">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={rows.some(r=>r.teacher_id===t.id)} onCheckedChange={()=>toggle(t.id)} disabled={blocked||(!t.is_active&&!rows.some(r=>r.teacher_id===t.id))} />{t.name}{!t.is_active&&' (inactive)'}</label>
            {rows.map((r,i)=>r.teacher_id!==t.id?null:<div key={r.id??i} className="pl-6 space-y-1">
              <AssignmentScopeControls row={r} sections={sections} disabled={blocked} onChange={next=>{setWarning([]);setRows(p=>p.map((a,j)=>j===i?next:a));}} />
              {r.id&&normalizeSection(r.section)===null&&sections.length>=2&&<Button variant="ghost" size="sm" className="h-auto text-xs whitespace-normal text-left" onClick={()=>beginSplit(r)} disabled={blocked}>Split this assignment across sections</Button>}
            </div>)}
          </div>)}
        </div>
        {warning.length>0&&<div role="alert" className="border border-destructive/30 rounded-xl p-2 space-y-2 text-sm">
          <p>Sections {warning.join(', ')} will lose their last teacher for {subjectName}. Save this narrower coverage?</p>
          <Button size="sm" variant="outline" onClick={()=>save(true)} disabled={blocked}>Confirm narrower coverage</Button>
        </div>}
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={()=>setOpen(false)} disabled={saving}>Cancel</Button><Button size="sm" onClick={()=>save()} disabled={blocked}>{saving?'Saving…':'Save'}</Button></div>
      </>}
    </PopoverContent>
  </Popover>;
}
