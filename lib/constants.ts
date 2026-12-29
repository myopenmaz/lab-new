export const RESOURCE_TYPES = ['summary','transcript','previous_years','suggested','slides','notes','references'] as const;
export type ResourceType = typeof RESOURCE_TYPES[number];

export const RESOURCE_TYPE_LABELS: Record<string,string> = {
  summary:'ملخصات', transcript:'تفريغات', previous_years:'أسئلة سنوات سابقة', suggested:'أسئلة مقترحة',
  slides:'شرائح', notes:'ملاحظات', references:'مراجع', video:'مقاطع فيديو'
};

export const RESOURCE_FOLDER_LABELS: Record<string,string> = {
  summary:'ملخصات', transcript:'تفريغات', previous_years:'أسئلة سنوات سابقة', suggested:'أسئلة مقترحة',
  slides:'شرائح', notes:'ملاحظات', references:'مراجع'
};

export const COURSE_ICONS = ['heart','lungs','mother','brain','book','pill','apple','monitor','child','research'] as const;
