import { describe, expect, it } from 'vitest';
import { needsSectionReview, normalizeAssignment, splitAssignment, lostCoverage, sectionsByClass } from '@/lib/teaching-sections';
const row = { teacher_id: 't1', subject_id: 's1', class_name: 'Class 5', section: null, included_in_timetable: false };
describe('section-level teaching rules', () => {
  it('flags only all-section rows with two or more configured sections', () => {
    expect(needsSectionReview(row, ['A','B'])).toBe(true);
    expect(needsSectionReview(row, ['A'])).toBe(false);
    expect(needsSectionReview({ ...row, section: 'A' }, ['A','B','C'])).toBe(false);
    expect(needsSectionReview(row, [])).toBe(false);
  });
  it('splits a three-section class to exactly one row per section with chosen teachers', () => {
    expect(splitAssignment(row, ['A','B','C'], { A:'t1', B:'t2', C:'t1' })).toEqual([
      { ...row, section:'A', teacher_id:'t1' }, { ...row, section:'B', teacher_id:'t2' }, { ...row, section:'C', teacher_id:'t1' },
    ]);
  });
  it('round-trips an untouched class-wide assignment and both inclusion values', () => {
    expect(normalizeAssignment(row)).toEqual(row);
    expect(normalizeAssignment({ ...row, included_in_timetable:true })).toEqual({ ...row, included_in_timetable:true });
  });
  it('trims, upper-cases and maps empty section to NULL', () => {
    expect(normalizeAssignment({ ...row, section:' b ' }).section).toBe('B');
    expect(normalizeAssignment({ ...row, section:'  ' }).section).toBe(null);
  });
  it('warns only for other sections losing their last teacher', () => {
    const narrowed = { ...row, section:'A' };
    expect(lostCoverage([row], [narrowed], 's1','Class 5',['A','B','C'])).toEqual(['B','C']);
    const other = { ...row, teacher_id:'t2', section:'B' };
    expect(lostCoverage([row,other], [narrowed,other], 's1','Class 5',['A','B','C'])).toEqual(['C']);
    expect(lostCoverage([row, {...other,section:null}], [narrowed,{...other,section:null}], 's1','Class 5',['A','B'])).toEqual([]);
    expect(lostCoverage([narrowed], [narrowed], 's1','Class 5',['A','B'])).toEqual([]);
    expect(lostCoverage([row], [{...row,included_in_timetable:true}], 's1','Class 5',['A','B'])).toEqual([]);
  });
  it('derives section choices only from requirement pairs, with no student input', () => {
    expect(sectionsByClass([{class_name:'Class 5',section:' a '},{class_name:'Class 5',section:'A'},{class_name:'Class 5',section:'B'},{class_name:'Class 2',section:null}])).toEqual({'Class 5':['A','B']});
  });
});
