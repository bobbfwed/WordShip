export const syncKinds = [
  'practiceEvents', 'rewardGrants', 'sessionEvents', 'wordOps', 'settingsOps', 'loadoutOps',
  'salvageAwards', 'collectionOps', 'inventoryOps', 'phonicsOps', 'profileOps', 'playLogs',
] as const;

export type SyncKind = typeof syncKinds[number];
export type SyncRecord = {
  schemaVersion: 1;
  ownerUid: string;
  playerId: string;
  deviceId: string;
  id: string;
  deviceSequence: number;
  logicalTime: number;
  clientCreatedAt: string;
  kind: SyncKind;
  payload: Record<string, unknown>;
};

export type SyncStatus = { pending: number; lastSyncedAt?: string };
export type SyncOwnerConfig = { ownerUid: string; playerId?: string };

export function compareSyncOrder(left: SyncRecord, right: SyncRecord): number {
  return left.logicalTime - right.logicalTime || left.deviceId.localeCompare(right.deviceId) || left.id.localeCompare(right.id);
}

export function canonicalSyncRecord(record: SyncRecord): string {
  return JSON.stringify({
    schemaVersion: record.schemaVersion, ownerUid: record.ownerUid, playerId: record.playerId,
    id: record.id, kind: record.kind, payload: sortObject(record.payload),
  });
}

function sortObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, sortObject(entry)]));
  return value;
}

export function validateSyncRecord(value: unknown): asserts value is SyncRecord {
  if (!value || typeof value !== 'object') throw new Error('Invalid sync record.');
  const record = value as Partial<SyncRecord>;
  if (record.schemaVersion !== 1 || !boundedString(record.ownerUid,128)
    || record.playerId !== 'primary' || !boundedString(record.deviceId,128)
    || !boundedString(record.id,512) || record.id.includes('/') || !Number.isSafeInteger(record.deviceSequence) || (record.deviceSequence ?? 0) < 1
    || !Number.isSafeInteger(record.logicalTime) || (record.logicalTime ?? -1) < 0
    || !boundedString(record.clientCreatedAt,40) || !Number.isFinite(Date.parse(record.clientCreatedAt))
    || !syncKinds.includes(record.kind as SyncKind) || !record.payload || typeof record.payload !== 'object' || Array.isArray(record.payload)
    || Object.keys(record.payload).length>20 || !safeTree(record.payload)) {
    throw new Error('Invalid sync record.');
  }
  const allowed = new Set(['schemaVersion', 'ownerUid', 'playerId', 'deviceId', 'id', 'deviceSequence', 'logicalTime', 'clientCreatedAt', 'kind', 'payload', 'serverReceivedAt']);
  if (Object.keys(value as object).some(key => !allowed.has(key))) throw new Error('Invalid sync envelope fields.');
  validateSyncPayload(record.kind as SyncKind, record.payload as Record<string, unknown>);
}

const isMap = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const boundedString = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
function safeTree(value: unknown): boolean {
  if (Array.isArray(value)) return value.every(safeTree);
  if (!isMap(value)) return value === null || ['string','number','boolean'].includes(typeof value);
  return Object.entries(value).every(([key, child]) => !['__proto__','prototype','constructor'].includes(key) && safeTree(child));
}
const hasShape = (value: unknown, required: string[], allowed = required): value is Record<string, unknown> =>
  isMap(value) && required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => allowed.includes(key));
const str = (value: unknown, max = 512) => typeof value === 'string' && value.length > 0 && value.length <= max;
const num = (value: unknown, max = Number.MAX_SAFE_INTEGER) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
const int = (value: unknown, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max;
const oneOf = (value: unknown, values: readonly string[]) => typeof value === 'string' && values.includes(value);
const boundedStrings = (value: unknown, maxItems: number, maxLength: number): value is string[] =>
  Array.isArray(value) && value.length <= maxItems && value.every(item => boundedString(item, maxLength));
function validComposition(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.length <= 20
    && value.every(block => hasShape(block, ['subject', 'questions'])
      && oneOf(block.subject, ['words', 'phonics', 'math', 'spelling']) && int(block.questions, 50) && (block.questions as number) >= 1)
    && value.reduce((sum, block) => sum + (block.questions as number), 0) <= 100;
}

/** Defense in depth for records read from cloud history; security rules are not a local data validator. */
export function validateSyncPayload(kind: SyncKind, payload: Record<string, unknown>): void {
  const fail = (): never => { throw new Error(`Invalid ${kind} payload.`); };
  if (kind === 'practiceEvents') {
    const e = payload.event as Record<string, unknown> | undefined;
    if (!hasShape(payload, ['event']) || !hasShape(e,
      ['eventId','deviceId','sessionId','promptId','contentId','subject','phase','attemptIndex','choice','firstChoice','priorHelp','replayCount','inputMode','outcome','timestamp','activeMs'],
      ['eventId','deviceId','sessionId','promptId','contentId','subject','phase','attemptIndex','choice','firstChoice','priorHelp','replayCount','inputMode','outcome','timestamp','activeMs','spelling'])) fail();
    const event=e!;
    if (!str(event.eventId,128) || !str(event.deviceId,128) || !str(event.sessionId,128) || !str(event.promptId,128) || !str(event.contentId,256)
      || !oneOf(event.subject,['words','phonics','math','spelling']) || !str(event.phase,40) || !int(event.attemptIndex,100)
      || !(event.choice === null || str(event.choice,100)) || typeof event.firstChoice !== 'boolean' || typeof event.priorHelp !== 'boolean'
      || !int(event.replayCount,100) || !oneOf(event.inputMode,['keyboard','touch','precision','system'])
      || !oneOf(event.outcome,['independent_correct','independent_incorrect','assisted_correct','assisted_incorrect','modeled_completion','user_skipped','mission_end_unanswered','interrupted','timed_out'])
      || !str(event.timestamp,40) || !num(event.activeMs,86400000)) fail();
    if (event.spelling !== undefined && (!hasShape(event.spelling,['correctPrefix','mistakes','timeouts','timeLimitMs'])
      || typeof event.spelling.correctPrefix !== 'string' || event.spelling.correctPrefix.length > 100 || !int(event.spelling.mistakes,1000)
      || !int(event.spelling.timeouts,100) || !int(event.spelling.timeLimitMs,60000))) fail();
  } else if (kind === 'rewardGrants') {
    const g=payload.grant; if (!hasShape(payload,['grant']) || !hasShape(g,['sessionId','promptId','stars','createdAt'])
      || !str(g.sessionId,128) || !str(g.promptId,128) || g.stars !== 1 || !str(g.createdAt,40)) fail();
  } else if (kind === 'sessionEvents') {
    const s=payload.session;
    if (!hasShape(payload,['session']) || !hasShape(s,['id','seed','plannedSubjects','activeDurationMs','startedAt','endedAt','endReason','completedPromptCount'],
      ['id','seed','plannedSubjects','activeDurationMs','playSessionId','plannedDurationMs','plannedQuestionCount','plannedComposition','startedAt','endedAt','endReason','completedPromptCount'])
      || !str(s.id,512) || !int(s.seed) || (s.seed as number)<0 || !Array.isArray(s.plannedSubjects) || s.plannedSubjects.length>4 || s.plannedSubjects.some(x=>!oneOf(x,['words','phonics','math','spelling']))
      || !num(s.activeDurationMs,86400000) || (s.plannedDurationMs!==undefined&&!int(s.plannedDurationMs,86400000))
      || (s.plannedQuestionCount!==undefined&&!int(s.plannedQuestionCount,1000)) || (s.plannedComposition!==undefined&&!validComposition(s.plannedComposition))
      || (s.playSessionId!==undefined&&!str(s.playSessionId,128))
      || !int(s.completedPromptCount,1000) || !str(s.startedAt,40) || !(s.endedAt===null||str(s.endedAt,40)) || !(s.endReason===null||str(s.endReason,80))) fail();
  } else if (kind === 'wordOps') {
    const action=payload.action, key=payload.wordKey;
    if (typeof key!=='string'||!str(key,256) || !/^word\|[a-zA-Z0-9-]{2,40}\|.{1,40}$/u.test(key)) fail();
    if (action==='create') {
      const w=payload.word;
      if (!hasShape(payload,['action','wordKey','word','aliases']) || !Array.isArray(payload.aliases) || payload.aliases.length!==1 || payload.aliases.some(x=>!str(x,128))
        || !hasShape(w,['normalizedText','displayText','introducedDate','createdAt','priority','active','tags','audioStatus'],['id','normalizedText','displayText','locale','introducedDate','createdAt','updatedAt','priority','active','source','tags','audioRef','audioStatus','pronunciationOverride','phonicsMetadataRef'])
        || !str(w.normalizedText,12) || !str(w.displayText,12) || !str(w.introducedDate,10) || !str(w.createdAt,40)
        || !oneOf(w.priority,['rare','normal','focus','paused']) || typeof w.active!=='boolean' || !boundedStrings(w.tags,30,80)
        || (w.id!==undefined&&!str(w.id,128)) || (w.locale!==undefined&&!str(w.locale,40)) || (w.updatedAt!==undefined&&!str(w.updatedAt,40))
        || (w.source!==undefined&&!str(w.source,200)) || (w.audioRef!==undefined&&w.audioRef!==null) || !oneOf(w.audioStatus,['needs_preview_or_approved_clip','missing_recording','approved_recording'])
        || (w.pronunciationOverride!==undefined&&w.pronunciationOverride!==null&&!str(w.pronunciationOverride,80))
        || (w.phonicsMetadataRef!==undefined&&w.phonicsMetadataRef!==null&&!str(w.phonicsMetadataRef,128))) fail();
    } else if (action==='set') {
      const field=payload.field,value=payload.value;
      const valid=(field==='displayText'&&str(value,12))||(field==='introducedDate'&&(value===null||str(value,10)))||(field==='priority'&&oneOf(value,['rare','normal','focus','paused']))
        ||(field==='active'&&typeof value==='boolean')||(field==='tags'&&boundedStrings(value,30,80))
        ||(field==='pronunciationOverride'&&(value===null||str(value,80)))||(field==='audioStatus'&&oneOf(value,['needs_preview_or_approved_clip','missing_recording','approved_recording']))
        ||(field==='phonicsMetadataRef'&&(value===null||str(value,128)));
      if (!hasShape(payload,['action','wordKey','field','value'])||!valid) fail();
    } else if (!['archive','reactivate'].includes(String(action))||!hasShape(payload,['action','wordKey'])) fail();
  } else if (kind==='settingsOps'||kind==='profileOps') {
    const field=payload.field,value=payload.value;
    const roots=['precision','reducedEffects','narrationVolume','effectsVolume','musicVolume','missionMinutes','missionComposition','subjectMode','timezone'];
    if (!hasShape(payload,['field','value'])||typeof field!=='string'||!safeSettingsField(field,roots)||!validSettingValue(field,value)) fail();
  } else if (kind==='loadoutOps') {
    const slots:Record<string,string[]>={hull:['scout','comet','titan'],wings:['classic','swept'],trail:['mint','gold','flare'],paint:['silver','sunrise'],weapon:['pulse','twin','prism'],decal:['none','star'],map:['starfield','ice','magma'],power:['nova','shield','slow','magnet']};
    if (!hasShape(payload,['slot','value'])||typeof payload.slot!=='string'||!slots[payload.slot]?.includes(String(payload.value))) fail();
  } else if(kind==='salvageAwards') {
    const a=payload.award;if(!hasShape(payload,['award'])||!hasShape(a,['id','createdAt','amount'])||!str(a.id,128)||!str(a.createdAt,40)||a.amount!==1)fail();
  } else if(kind==='collectionOps') {
    const track=payload.track, action=payload.action;
    if (!oneOf(track,['stars','salvage','learningHistory','wordCollection'])) fail();
    if ((track==='stars'||track==='salvage')&&(action==='set'||action==='reset')) {
      if (!hasShape(payload,['track','action','value'])||!int(payload.value,100000)||(action==='reset'&&payload.value!==0))fail();
    } else if ((track==='stars'||track==='salvage')&&action===undefined) { if(!hasShape(payload,['track','delta'])||!Number.isSafeInteger(payload.delta)||(payload.delta as number)<-100000||(payload.delta as number)>100000)fail(); }
    else if ((track==='learningHistory'||track==='wordCollection')&&action==='reset') { if(!hasShape(payload,['track','action']))fail(); }
    else fail();
  } else if(kind==='inventoryOps') {
    const parts=new Set(['hull:scout','hull:comet','hull:titan','wings:classic','wings:swept','trail:mint','trail:gold','trail:flare','paint:silver','paint:sunrise','weapon:pulse','weapon:twin','weapon:prism','decal:none','decal:star','map:starfield','map:ice','map:magma','power:nova','power:shield','power:slow','power:magnet']);
    const cosmetics=new Set(['hull:comet','hull:titan','wings:swept','trail:gold','trail:flare','paint:sunrise','decal:star']);
    if(!oneOf(payload.field,['ownedParts','ownedCosmetics'])||!Array.isArray(payload.value)||payload.value.length>64||payload.value.some(x=>!str(x,40)||!(payload.field==='ownedParts'?parts:cosmetics).has(x))
      ||(payload.action!==undefined&&!oneOf(payload.action,['union','reset']))||(payload.action==='reset'&&payload.value.length!==0)
      ||!hasShape(payload,payload.action===undefined?['field','value']:['field','action','value']))fail();
  } else if(kind==='phonicsOps') {
    const s=payload.sound;
    if(!hasShape(payload,['action','sound'])||payload.action!=='set'||!hasShape(s,['soundId','parentLabel','allowedGraphemes','enabled','audioRef','approved'],['id','soundId','parentLabel','allowedGraphemes','enabled','audioRef','approved'])
      ||(s.id!==undefined&&!str(s.id,128))||!str(s.soundId,80)||!str(s.parentLabel,100)||!boundedStrings(s.allowedGraphemes,20,40)
      ||typeof s.enabled!=='boolean'||typeof s.approved!=='boolean'||s.audioRef!==null)fail();
  } else if(kind==='playLogs') {
    const l=payload.log??payload.delta;
    if(!hasShape(payload,['log'])&&!hasShape(payload,['delta']))fail();
    if(!hasShape(l,['id','startedAt','updatedAt','endedAt','menuDurationMs','missionDurationMs','missionCount'],['id','playSessionId','startedAt','updatedAt','endedAt','menuDurationMs','missionDurationMs','salvageDurationMs','missionCount'])
      ||!str(l.id,256)||(l.playSessionId!==undefined&&!str(l.playSessionId,128))||!str(l.startedAt,40)||!str(l.updatedAt,40)||!(l.endedAt===null||str(l.endedAt,40))||!num(l.menuDurationMs,31536000000)
      ||!num(l.missionDurationMs,31536000000)||(l.salvageDurationMs!==undefined&&!num(l.salvageDurationMs,31536000000))||!int(l.missionCount,100000))fail();
  }
}

function safeSettingsField(field: string, roots: string[]): boolean {
  if (field.split('.').some(part => !part || ['__proto__','prototype','constructor'].includes(part))) return false;
  return roots.includes(field) || /^subjects\.(enabled|weights)\.(words|phonics|math|spelling)$/.test(field)
    || /^subjects\.(mathMax|addition|subtraction|mathVisuals)$/.test(field)
    || /^pageSpeech\.(hangar|flight|parent|preflight|mission|results)$/.test(field);
}

function validSettingValue(field: string, value: unknown): boolean {
  if (['precision','reducedEffects'].includes(field) || /^pageSpeech\./.test(field) || /^subjects\.enabled\./.test(field)
    || ['subjects.addition','subjects.subtraction','subjects.mathVisuals'].includes(field)) return typeof value==='boolean';
  if (['narrationVolume','effectsVolume','musicVolume'].includes(field)) return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1;
  if (field==='missionMinutes') return int(value,5)&&(value as number)>=1;
  if (field==='subjectMode') return oneOf(value,['mixed','words','phonics','math','spelling']);
  if (field==='timezone') return str(value,100);
  if (field==='missionComposition') return validComposition(value);
  if (/^subjects\.enabled\./.test(field)) return typeof value==='boolean';
  if (/^subjects\.weights\./.test(field)) return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100;
  if (field==='subjects.mathMax') return value===5||value===10;
  if (['subjects.addition','subjects.subtraction','subjects.mathVisuals'].includes(field)) return typeof value==='boolean';
  return false;
}
