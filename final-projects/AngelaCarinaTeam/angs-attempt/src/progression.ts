import {weightedPick} from './preferences.ts';

export type Mode = 'learn' | 'review' | 'game';
export type Learning = {
 attempts: number;
 totalMistakes: number;
 correctAnswers: number;
 requiredReviews: number;
 streak: number;
 mastered: boolean;
 lastMistakeAt: string | null;
 sourceMode: Mode | null;
 lastAppearance: number | null;
};
export type Saved = {
 version: 4;
 language: 'en' | 'no';
 difficulty: 'easy' | 'hard';
 progress: Record<string, Learning>;
 completedQuestions: number;
};
export const REVIEW_LENGTH = 10;
const BASELINE = 3;
const emptyLearning = (): Learning => ({
 attempts: 0, totalMistakes: 0, correctAnswers: 0, requiredReviews: BASELINE,
 streak: 0, mastered: false, lastMistakeAt: null, sourceMode: null, lastAppearance: null,
});
export const emptySaved = (): Saved => ({version: 4, language: 'en', difficulty: 'easy', progress: {}, completedQuestions: 0});

export function reviewSession(saved: Saved, ids: string[], random = Math.random) {
 const available = [...new Set(ids)].filter(id => !saved.progress[id]?.mastered);
 if (available.length < REVIEW_LENGTH) return [];
 const session: string[] = [];
 while (session.length < REVIEW_LENGTH) {
  const seen = available.filter(id => saved.progress[id]?.attempts);
  const id = weightedPick(seen.length ? seen : available, id => {
   const p = saved.progress[id];
   const priority = p?.totalMistakes ? 12 : 1;
   const age = p?.lastAppearance == null ? REVIEW_LENGTH : saved.completedQuestions - p.lastAppearance;
   return priority * (1 + Math.max(0, Math.min(REVIEW_LENGTH, age)) / REVIEW_LENGTH);
  }, random)!;
  session.push(id);
  available.splice(available.indexOf(id), 1);
 }
 return session;
}

export function resolve(saved: Saved, id: string, mode: Mode, correct: boolean, now = new Date().toISOString()): Saved {
 const p = {...(saved.progress[id] ?? emptyLearning())};
 p.attempts++;
 p.lastAppearance = saved.completedQuestions + 1;
 if (!correct) {
  p.totalMistakes++;
  p.requiredReviews = p.mastered ? BASELINE : p.requiredReviews + 2;
  p.streak = 0;
  p.mastered = false;
  p.lastMistakeAt = now;
  p.sourceMode = mode;
 } else {
  p.correctAnswers++;
  if (mode === 'review' && !p.mastered) {
   p.streak++;
   p.mastered = p.streak >= p.requiredReviews;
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
  if (!previous || ![1, 2, 3, 4].includes(previous.version)) return out;
  out.language = previous.language === 'no' ? 'no' : 'en';
  out.difficulty = previous.difficulty === 'hard' ? 'hard' : 'easy';
  out.completedQuestions = counter(previous.completedQuestions);
  for (const [id, value] of Object.entries(previous.progress ?? {})) {
   if (!/^[a-z0-9/_-]+$/.test(id) || Object.hasOwn(Object.prototype, id) || !value || typeof value !== 'object') continue;
   const p = value as Record<string, unknown>;
   const attempts = counter(p.attempts);
   const totalMistakes = Math.max(counter(p.totalMistakes), counter(p.mistakes), counter(p.legacyMistakes));
   const mastered = p.mastered === true;
   const requiredReviews = previous.version === 4
    ? Math.max(BASELINE, counter(p.requiredReviews, BASELINE))
    : BASELINE + 2 * counter(p.cycleMistakes, mastered ? 0 : Number(totalMistakes > 0));
   const streak = mastered ? requiredReviews : Math.min(requiredReviews - 1, previous.version === 4 ? counter(p.streak) : counter(Number(p.completedReviews)));
   out.progress[id] = {
    attempts, totalMistakes, mastered, requiredReviews, streak,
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
