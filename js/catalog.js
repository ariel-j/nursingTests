// The subjects as the pages see them: quizzes/manifest.json (generated from quizzes/subjects.json)
// and media/manifest.json (generated from the media/ folder), and helpers over them. Everything
// except the loaders is pure, so the Node tests can import it.
import { isValidQuizId } from './core.js';

/** Subject ids go in URLs (?subject=<id>) and tie summaries to their subject: same rule as quiz ids. */
export const isValidSubjectId = isValidQuizId;

/** A subject by its id, or by its name (links made before subjects had ids). */
export function findSubject(manifest, key) {
  if (typeof key !== 'string' || key === '') return null;
  return (manifest?.subjects ?? []).find((s) => s.id === key || s.name === key) ?? null;
}

/** The subject a quiz id belongs to, or null. */
export function subjectOfQuiz(manifest, quizId) {
  return (manifest?.subjects ?? []).find((s) => subjectQuizzes(s).some((q) => q.id === quizId)) ?? null;
}

/** Every quiz of a subject in home-page order: quizzes placed on the subject, then each unit's. */
export function subjectQuizzes(subject) {
  return [...subject.quizzes, ...subject.units.flatMap((u) => u.quizzes)].filter((q) => isValidQuizId(q.id));
}

/**
 * Counts for the subject cards and the side menu. A group is a unit with quizzes, or a quiz placed
 * directly on the subject; mixed practice only makes sense with more than one group to mix.
 */
export function subjectStats(subject) {
  const quizzes = subjectQuizzes(subject);
  const groupCount = subject.quizzes.length + subject.units.filter((u) => u.quizzes.length > 0).length;
  return {
    quizCount: quizzes.length,
    questionCount: quizzes.reduce((n, q) => n + q.questionCount, 0),
    groupCount,
    canMix: groupCount > 1,
  };
}

/** Where each part of a subject lives, relative to the site root. */
export function subjectPaths(id) {
  const q = `?subject=${encodeURIComponent(id)}`;
  return {
    home: `./${q}`,
    practice: `quiz.html${q}`,
    starred: `quiz.html?starred&subject=${encodeURIComponent(id)}`,
    print: `print.html${q}`,
    summaries: `summaries/${q}`,
    media: `media.html${q}`,
  };
}

/** Anchor of a unit's section on the subject page. */
export const unitAnchor = (index) => `unit-${index + 1}`;

const MANIFEST_URL = new URL('../quizzes/manifest.json', import.meta.url);
let pending = null;

/** The manifest, fetched once per page however many modules ask for it. */
export function loadManifest() {
  pending ??= fetch(MANIFEST_URL, { cache: 'no-cache' }).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${MANIFEST_URL}`);
    return res.json();
  });
  return pending;
}

/**
 * The media topic (folder) that holds a subject's knowledge maps. It is shown as its own tab on the
 * subject page, not among the videos on the media page, and is not counted as a video.
 */
export const KNOWLEDGE_MAPS = 'תרשימי ידע';

/** The unit that holds the questions that came up in past exams; the subject page gives it its own tab. */
export const PAST_EXAMS_UNIT = 'שאלות שהופיעו בעבר';

/**
 * Which tab of the subject page a catalog tool belongs to, by the page it links to:
 * drug cards, concept cards, games, or "tools" for anything else.
 */
export function toolTab(tool) {
  const page = String(tool?.href ?? '').split(/[?#]/)[0];
  if (page === 'drugs.html') return 'drugs';
  if (page === 'concepts.html') return 'cards';
  if (page === 'memory.html') return 'games';
  return 'tools';
}

/** How many videos and artifacts a subject has in the media manifest (0 when it has none), maps aside. */
export function mediaCount(media, subjectId) {
  return (media?.subjects?.[subjectId]?.groups ?? [])
    .filter((g) => g.name !== KNOWLEDGE_MAPS)
    .reduce((n, g) => n + g.items.length, 0);
}

/**
 * A subject's knowledge maps, one entry per map: `{ title, html, pdf }` with the interactive page
 * and the PDF of the same title paired up (either may be missing). Other file kinds are ignored.
 */
export function knowledgeMaps(media, subjectId) {
  const group = (media?.subjects?.[subjectId]?.groups ?? []).find((g) => g.name === KNOWLEDGE_MAPS);
  const byTitle = new Map();
  for (const item of group?.items ?? []) {
    if (item.kind !== 'html' && item.kind !== 'pdf') continue;
    if (!byTitle.has(item.title)) byTitle.set(item.title, { title: item.title, html: null, pdf: null });
    byTitle.get(item.title)[item.kind] = item.src;
  }
  return [...byTitle.values()];
}

/** A sub-subject (topic) of a subject's media by its name, or null. The loose files have no name. */
export function findMediaTopic(media, subjectId, name) {
  if (typeof name !== 'string' || name === '') return null;
  return (media?.subjects?.[subjectId]?.groups ?? []).find((g) => g.name === name) ?? null;
}

/** The media page of one topic. */
export const mediaTopicPath = (subjectId, name) => `${subjectPaths(subjectId).media}&topic=${encodeURIComponent(name)}`;

const MEDIA_URL = new URL('../media/manifest.json', import.meta.url);
let pendingMedia = null;

/** The media manifest, fetched once per page. Never rejects: no manifest means no media. */
export function loadMedia() {
  pendingMedia ??= fetch(MEDIA_URL, { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : { subjects: {} }))
    .catch((err) => {
      console.error(err);
      return { subjects: {} };
    });
  return pendingMedia;
}
