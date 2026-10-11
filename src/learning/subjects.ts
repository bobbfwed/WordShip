import defaults from '../../default-config.json';
export type Subject = 'words' | 'phonics' | 'math';
export type SubjectMode = 'mixed' | Subject;
export const subjects: Subject[] = ['words', 'phonics', 'math'];
export const subjectNames = { words: 'Words', phonics: 'Sounds', math: 'Math' };
export type SubjectSettings = { enabled: Record<Subject, boolean>; weights: Record<Subject, number>;
  mathMax: 5 | 10; addition: boolean; subtraction: boolean };
export function subjectSettings(saved?: Partial<SubjectSettings>): SubjectSettings {
  return { enabled: { words: true, phonics: true, math: true, ...saved?.enabled },
    weights: { ...defaults.mission.subjectWeights, ...saved?.weights },
    mathMax: saved?.mathMax === 5 ? 5 : 10, addition: saved?.addition !== false, subtraction: saved?.subtraction !== false };
}
export function selectedSubjects(mode: SubjectMode, settings: SubjectSettings): Subject[] {
  return subjects.filter(subject => settings.enabled[subject] && settings.weights[subject] > 0 && (mode === 'mixed' || mode === subject));
}
export function subjectBlocks(enabled: Subject[], settings: SubjectSettings, duration: number) {
  const total = enabled.reduce((sum, subject) => sum + settings.weights[subject], 0);
  if (!enabled.length || total <= 0) return [];
  const sequence: Subject[] = ['words', 'phonics', 'words', 'math'];
  let start = 0;
  return sequence.filter(subject => enabled.includes(subject)).map(subject => {
    const end = start + duration * settings.weights[subject] / total / (subject === 'words' ? 2 : 1);
    const block = { subject, startMs: start, endMs: end }; start = end; return block;
  });
}
export function subjectAt(enabled: Subject[], settings: SubjectSettings, duration: number, activeMs: number): Subject {
  const blocks = subjectBlocks(enabled, settings, duration);
  const block = blocks.find(item => activeMs < item.endMs) ?? blocks.at(-1);
  if (!block) throw new Error('Choose at least one enabled subject with a positive weight.');
  return block.subject;
}
