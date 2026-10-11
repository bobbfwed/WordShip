import defaults from '../../default-config.json';
export type Subject = 'words' | 'phonics' | 'math';
export type SubjectMode = 'mixed' | Subject;
export const subjects: Subject[] = ['words', 'phonics', 'math'];
export const subjectNames = { words: 'Words', phonics: 'Sounds', math: 'Math' };
export type SubjectSettings = { enabled: Record<Subject, boolean>; weights: Record<Subject, number>;
  mathMax: 5 | 10; addition: boolean; subtraction: boolean; mathVisuals?: boolean };
export type MissionBlock = { subject: Subject; questions: number };
export const defaultComposition: MissionBlock[] = [{ subject: 'words', questions: 6 }, { subject: 'phonics', questions: 2 }, { subject: 'math', questions: 4 }];
export function validComposition(value: unknown): value is MissionBlock[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 20
    && value.every(block => block && Object.keys(block).every(key => ['subject', 'questions'].includes(key))
      && subjects.includes(block.subject) && Number.isInteger(block.questions) && block.questions >= 1 && block.questions <= 50)
    && value.reduce((sum, block) => sum + block.questions, 0) <= 100;
}
export function missionComposition(saved?: MissionBlock[]): MissionBlock[] {
  return (validComposition(saved) ? saved : defaultComposition).map(block => ({ ...block }));
}
export function questionSequence(composition: MissionBlock[], enabled: Subject[]): Subject[] {
  return composition.filter(block => enabled.includes(block.subject)).flatMap(block => Array<Subject>(block.questions).fill(block.subject));
}
export function missionEstimate(questions: number): string {
  if (!questions) return 'No questions selected';
  const low = Math.max(1, Math.ceil(questions * 12 / 60)), high = Math.max(low + 1, Math.ceil(questions * 24 / 60));
  return `About ${low}–${high} minutes, at your pace`;
}
export function subjectSettings(saved?: Partial<SubjectSettings>): SubjectSettings {
  return { enabled: { words: true, phonics: true, math: true, ...saved?.enabled },
    weights: { ...defaults.mission.subjectWeights, ...saved?.weights },
    mathMax: saved?.mathMax === 5 ? 5 : 10, addition: saved?.addition !== false, subtraction: saved?.subtraction !== false, mathVisuals: saved?.mathVisuals !== false };
}
export function selectedSubjects(mode: SubjectMode, settings: SubjectSettings): Subject[] {
  return subjects.filter(subject => settings.enabled[subject] && settings.weights[subject] > 0 && (mode === 'mixed' || mode === subject));
}
