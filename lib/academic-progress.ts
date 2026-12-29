import type {Track} from './academic-planner';

export type AcademicProgress='completed'|'current';
export type SavedAcademicProgress={progress:Record<string,AcademicProgress>;track:Track};

