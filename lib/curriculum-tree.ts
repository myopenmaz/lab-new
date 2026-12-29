import type {CourseRelation,CurriculumCourse} from './course-navigator';

export type CurriculumFamily='university'|'college'|'nursing'|'elective';

export type CurriculumTreeNode={
  course:CurriculumCourse;
  family:CurriculumFamily;
  depth:number;
  x:number;
  y:number;
};

export type CurriculumTreeBand={
  family:CurriculumFamily;
  label:string;
  top:number;
  height:number;
};

export type CurriculumTreeLayout={
  width:number;
  height:number;
  nodes:CurriculumTreeNode[];
  bands:CurriculumTreeBand[];
};

export const CURRICULUM_NODE_WIDTH=300;
export const CURRICULUM_NODE_HEIGHT=166;
export const CURRICULUM_COLUMN_GAP=84;
export const CURRICULUM_ROW_GAP=24;
export const CURRICULUM_CANVAS_PADDING=28;

const BAND_HEADER_HEIGHT=48;
const BAND_BOTTOM_PADDING=28;
const FAMILY_GAP=38;

export const CURRICULUM_FAMILY_ORDER:CurriculumFamily[]=['university','college','nursing','elective'];

export const CURRICULUM_FAMILY_LABELS:Record<CurriculumFamily,string>={
  university:'متطلبات الجامعة',
  college:'متطلبات الكلية',
  nursing:'متطلبات التمريض',
  elective:'المساقات الاختيارية'
};

export function curriculumFamily(category:string):CurriculumFamily{
  if(category==='college_required')return 'college';
  if(category==='department_required')return 'nursing';
  if(category==='department_elective')return 'elective';
  return 'university';
}

export function buildCurriculumTreeLayout(courses:CurriculumCourse[],relations:CourseRelation[]):CurriculumTreeLayout{
  const ids=new Set(courses.map(course=>course.id));
  const prerequisites=new Map<string,string[]>();

  for(const relation of relations){
    if(relation.relation!=='prerequisite'||!ids.has(relation.course_id)||!ids.has(relation.required_course_id))continue;
    const list=prerequisites.get(relation.course_id)||[];
    list.push(relation.required_course_id);
    prerequisites.set(relation.course_id,list);
  }

  const depthMemo=new Map<string,number>();
  function depthFor(courseId:string,visiting:Set<string>=new Set()):number{
    const cached=depthMemo.get(courseId);
    if(cached!==undefined)return cached;
    if(visiting.has(courseId))return 0;

    const nextVisiting=new Set(visiting);
    nextVisiting.add(courseId);
    const required=prerequisites.get(courseId)||[];
    let depth=0;
    for(const requiredId of required){
      depth=Math.max(depth,depthFor(requiredId,nextVisiting)+1);
    }
    depthMemo.set(courseId,depth);
    return depth;
  }

  for(const course of courses)depthFor(course.id);
  const maxDepth=courses.reduce((max,course)=>Math.max(max,depthMemo.get(course.id)||0),0);
  const width=CURRICULUM_CANVAS_PADDING*2+(maxDepth+1)*CURRICULUM_NODE_WIDTH+maxDepth*CURRICULUM_COLUMN_GAP;

  const nodes:CurriculumTreeNode[]=[];
  const bands:CurriculumTreeBand[]=[];
  let top=CURRICULUM_CANVAS_PADDING;

  for(const family of CURRICULUM_FAMILY_ORDER){
    const familyCourses=courses.filter(course=>curriculumFamily(course.category)===family);
    if(!familyCourses.length)continue;

    const byDepth=new Map<number,CurriculumCourse[]>();
    for(const course of familyCourses){
      const depth=depthMemo.get(course.id)||0;
      const list=byDepth.get(depth)||[];
      list.push(course);
      byDepth.set(depth,list);
    }

    for(const list of byDepth.values()){
      list.sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
    }

    const maxStack=Math.max(1,...Array.from(byDepth.values(),list=>list.length));
    const bandHeight=BAND_HEADER_HEIGHT+maxStack*CURRICULUM_NODE_HEIGHT+(maxStack-1)*CURRICULUM_ROW_GAP+BAND_BOTTOM_PADDING;
    bands.push({family,label:CURRICULUM_FAMILY_LABELS[family],top,height:bandHeight});

    for(const [depth,list] of byDepth){
      list.forEach((course,index)=>{
        nodes.push({
          course,
          family,
          depth,
          x:CURRICULUM_CANVAS_PADDING+depth*(CURRICULUM_NODE_WIDTH+CURRICULUM_COLUMN_GAP),
          y:top+BAND_HEADER_HEIGHT+index*(CURRICULUM_NODE_HEIGHT+CURRICULUM_ROW_GAP)
        });
      });
    }

    top+=bandHeight+FAMILY_GAP;
  }

  const height=Math.max(420,top-FAMILY_GAP+CURRICULUM_CANVAS_PADDING);
  return {width,height,nodes,bands};
}
