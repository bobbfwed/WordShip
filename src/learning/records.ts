export type Outcome = 'independent_correct' | 'independent_incorrect' | 'assisted_correct'
  | 'assisted_incorrect' | 'modeled_completion' | 'user_skipped' | 'mission_end_unanswered' | 'interrupted';
export type InputMode = 'keyboard' | 'touch' | 'precision' | 'system';

export type PracticeEvent = {
  eventId: string; profileId: string; deviceId: string; sessionId: string; promptId: string;
  contentId: string; subject: import('./subjects').Subject; phase: string; attemptIndex: number; choice: string | null;
  firstChoice: boolean; priorHelp: boolean; replayCount: number; inputMode: InputMode;
  outcome: Outcome; timestamp: string; activeMs: number;
};
export type Session = {
  id: string; profileId: string; seed: number; plannedSubjects: import('./subjects').Subject[]; activeDurationMs: number;
  plannedDurationMs?: number;
  plannedQuestionCount?: number;
  plannedComposition?: import('./subjects').MissionBlock[];
  startedAt: string; endedAt: string | null; endReason: string | null; completedPromptCount: number;
};
export type Inventory = { profileId: string; lifetimeStars: number; loadout?: import('./progression').Loadout; progressionVersion?: number; ownedParts?: string[] };
export type AudioAsset = { id: string; wordId: string; blob: Blob; mimeType: string; hash: string; transcript: string; approved: boolean };
export type RewardGrant = { grantKey: string; profileId: string; sessionId: string; promptId: string; stars: 1; createdAt: string };

export interface ProgressRepository {
  savePractice(event: PracticeEvent, completed: boolean): Promise<Inventory>;
  saveSession(session: Session): Promise<void>;
}
