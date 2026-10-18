import defaults from '../../default-config.json';
type OriginalSubject = 'words' | 'phonics' | 'math';
export type Subject = OriginalSubject | 'spelling';
export type SubjectMode = 'mixed' | Subject;
export const subjects: Subject[] = ['words', 'phonics', 'math', 'spelling'];
export const subjectNames = { words: 'Words', phonics: 'Sounds', math: 'Math', spelling: 'Spelling' };
// Older profiles have three subjects. Resolve the optional new fields at read time.
export type SubjectSettings = { enabled: Record<OriginalSubject, boolean> & { spelling?: boolean }; weights: Record<OriginalSubject, number> & { spelling?: number };
  mathMax: 5 | 10; addition: boolean; subtraction: boolean; mathVisuals?: boolean };
export type ResolvedSubjectSettings = Omit<SubjectSettings, 'enabled' | 'weights'> & { enabled: Record<Subject, boolean>; weights: Record<Subject, number> };
export type MissionBlock = { subject: Subject; questions: number };
export const defaultComposition: MissionBlock[] = [{ subject: 'words', questions: 6 }, { subject: 'phonics', questions: 2 }, { subject: 'math', questions: 4 }];
export function combatBurstDuration(completedMissions: number): number {
  return defaults.gameplay.combatBurstMs + Math.min(5, Math.max(0, completedMissions)) * 1000;
}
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
export function missionEstimate(questions: number, spellingQuestions = 0, longestSpellingWord = 5): string {
  if (!questions) return 'No questions selected';
  const seconds = (questions - spellingQuestions) * 25 + spellingQuestions * (longestSpellingWord * defaults.spelling.millisecondsPerLetter / 1000
    + defaults.spelling.firstLetterExtraMs / 1000 + defaults.spelling.combatTransitionExtraMs / 1000 + 9);
  const low = Math.max(1, Math.ceil(questions * 12 / 60)), high = Math.max(low + 1, Math.ceil(seconds / 60));
  return `About ${low}–${high} minutes, at your pace`;
}
export function subjectSettings(saved?: Partial<SubjectSettings>): ResolvedSubjectSettings {
  return { enabled: { words: true, phonics: true, math: true, spelling: false, ...saved?.enabled },
    weights: { ...defaults.mission.subjectWeights, spelling: 1, ...saved?.weights },
    mathMax: saved?.mathMax === 5 ? 5 : 10, addition: saved?.addition !== false, subtraction: saved?.subtraction !== false, mathVisuals: saved?.mathVisuals !== false };
}
export function selectedSubjects(mode: SubjectMode, settings: SubjectSettings): Subject[] {
  const resolved = subjectSettings(settings);
  return subjects.filter(subject => resolved.enabled[subject] && resolved.weights[subject] > 0 && (mode === 'mixed' || mode === subject));
}
