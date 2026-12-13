import type {Cell} from './engine';
import {weightedPick} from './preferences.ts';

export type Mode = 'learn' | 'review' | 'game';
export type Learning = {
 attempts: number;
 encountered: boolean;
 missedInLearnGame: boolean;
 totalMistakes: number;
 correctAnswers: number;
 requiredReviews: number;
 successfulReviews: number;
 mastered: boolean;
 lastMistakeAt: string | null;
 sourceMode: Mode | null;
 lastAppearance: number | null;
};
export type Saved = {
 version: 6;
 language: 'en' | 'no';
 difficulty: 'easy' | 'hard';
 progress: Record<string, Learning>;
 completedQuestions: number;
 reviewSessions: ReviewSessionResult[];
};
export type ReviewAnswer = {id:string;correct:boolean;grid?:Cell[]};
export type ReviewSessionResult = {completedAt:string;answers:ReviewAnswer[]};
export const REVIEW_LENGTH = 10;
const BASELINE = 3;
const emptyLearning = (): Learning => ({
 attempts: 0, encountered: false, missedInLearnGame: false, totalMistakes: 0, correctAnswers: 0, requiredReviews: BASELINE,
 successfulReviews: 0, mastered: false, lastMistakeAt: null, sourceMode: null, lastAppearance: null,
});
export const emptySaved = (): Saved => ({version: 6, language: 'en', difficulty: 'easy', progress: {}, completedQuestions: 0, reviewSessions: []});

export function reviewEligible(saved: Saved, ids: string[]) {
 return [...new Set(ids)].filter(id => saved.progress[id]?.encountered && !saved.progress[id].mastered);
}

export function reviewSession(saved: Saved, ids: string[], random = Math.random) {
 const available = reviewEligible(saved, ids);
 if (available.length < REVIEW_LENGTH) return [];
 const session: string[] = [];
 while (session.length < REVIEW_LENGTH) {
  const missed = available.filter(id => saved.progress[id].totalMistakes>0).length;
  const correctOnly = available.length - missed;
  // Keep the missed category favored even when the two eligible pools differ greatly in size.
  const id = weightedPick(available, id => saved.progress[id].totalMistakes>0
   ? 12 / missed
   : 1 / correctOnly, random)!;
  session.push(id);
  available.splice(available.indexOf(id), 1);
 }
 return session;
}

export function resolve(saved: Saved, id: string, mode: Mode, correct: boolean, now = new Date().toISOString()): Saved {
 const p = {...(saved.progress[id] ?? emptyLearning())};
 p.attempts++;
 if (mode !== 'review') p.encountered = true;
 p.lastAppearance = saved.completedQuestions + 1;
 if (!correct) {
  p.totalMistakes++;
  if (mode !== 'review') p.missedInLearnGame = true;
  if(p.mastered){
   p.requiredReviews=BASELINE;
   p.successfulReviews=0;
  }else if(p.attempts>1){
   p.requiredReviews+=2;
  }
  p.mastered = false;
  p.lastMistakeAt = now;
  p.sourceMode = mode;
 } else {
  p.correctAnswers++;
  if (mode === 'review' && !p.mastered) {
   p.successfulReviews++;
   p.mastered = p.successfulReviews >= p.requiredReviews;
  }
 }
 return {...saved, completedQuestions: p.lastAppearance, progress: {...saved.progress, [id]: p}};
}

function counter(value: unknown, fallback = 0): number {
 return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function parseSaved(raw: string | null): Saved {
 const out = emptySaved();
 try {
  const previous = JSON.parse(raw ?? 'null');
  if (!previous || ![1, 2, 3, 4, 5, 6].includes(previous.version)) return out;
  out.language = previous.language === 'no' ? 'no' : 'en';
  out.difficulty = previous.difficulty === 'hard' ? 'hard' : 'easy';
  out.completedQuestions = counter(previous.completedQuestions);
  if(previous.version===6&&Array.isArray(previous.reviewSessions)){
   out.reviewSessions=previous.reviewSessions.filter((session:ReviewSessionResult)=>{
    return session&&typeof session.completedAt==='string'&&Number.isFinite(Date.parse(session.completedAt))&&
     Array.isArray(session.answers)&&session.answers.length===REVIEW_LENGTH&&
     session.answers.every(answer=>answer&&typeof answer.id==='string'&&typeof answer.correct==='boolean'&&
      (answer.grid===undefined||(Array.isArray(answer.grid)&&answer.grid.length===9&&answer.grid.every(cell=>
       cell===null||(cell&&typeof cell.id==='string'&&counter(cell.n)>0)))))&&
     new Set(session.answers.map(answer=>answer.id)).size===REVIEW_LENGTH;
   });
  }
  for (const [id, value] of Object.entries(previous.progress ?? {})) {
   if (!/^[a-z0-9/_-]+$/.test(id) || Object.hasOwn(Object.prototype, id) || !value || typeof value !== 'object') continue;
   const p = value as Record<string, unknown>;
   const attempts = counter(p.attempts);
   const totalMistakes = previous.version === 1 ? counter(p.mistakes) : counter(p.totalMistakes) + Math.max(0, counter(p.legacyMistakes) - 1);
   const mastered = p.mastered === true;
   const storedRequirement = previous.version >= 4
    ? Math.max(BASELINE, counter(p.requiredReviews, BASELINE))
    : BASELINE + 2 * counter(p.cycleMistakes, mastered ? 0 : Number(totalMistakes > 0));
   const firstMissWasPenalized = [4,5].includes(previous.version) && !mastered &&
    totalMistakes>0 && attempts===totalMistakes && storedRequirement===BASELINE+2*totalMistakes;
   const requiredReviews=firstMissWasPenalized?storedRequirement-2:storedRequirement;
   const successfulReviews=previous.version>=4
    ? Math.min(mastered?requiredReviews:requiredReviews-1,counter(previous.version===6?p.successfulReviews:p.streak))
    : 0;
   const fromLearnGame = p.sourceMode === 'practice' || p.sourceMode === 'learn' || p.sourceMode === 'game';
   const encountered = previous.version >= 5 ? p.encountered === true
    : previous.version === 4 ? fromLearnGame : Boolean(attempts || totalMistakes || mastered);
   const missedInLearnGame = previous.version >= 5 ? (p.missedInLearnGame ?? fromLearnGame) === true
    : previous.version === 4 ? fromLearnGame && totalMistakes > 0 : totalMistakes > 0;
   out.progress[id] = {
    attempts, encountered, missedInLearnGame, totalMistakes, mastered, requiredReviews, successfulReviews,
    correctAnswers: counter(p.correctAnswers, Math.max(0, attempts - totalMistakes)),
    lastMistakeAt: typeof p.lastMistakeAt === 'string' && Number.isFinite(Date.parse(p.lastMistakeAt)) ? p.lastMistakeAt : null,
    sourceMode: p.sourceMode === 'practice' ? 'learn' : p.sourceMode === 'learn' || p.sourceMode === 'game' || p.sourceMode === 'review' ? p.sourceMode : null,
    lastAppearance: p.lastAppearance == null ? null : counter(p.lastAppearance),
   };
  }
 } catch {
  return out;
 }
 return out;
}
