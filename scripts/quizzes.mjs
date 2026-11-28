// Shared helpers for the manifest, validate and import scripts.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateQuiz } from '../js/core.js';
import { isValidSubjectId } from '../js/catalog.js';

export const QUIZ_DIR = fileURLToPath(new URL('../quizzes/', import.meta.url));
export const MANIFEST_FILE = 'manifest.json';
// Hand-written: which subjects exist, and the order of their units (sub-subjects).
export const CATALOG_FILE = 'subjects.json';

const isText = (v) => typeof v === 'string' && v.trim() !== '';
/** A relative link to a page of this site ("drugs.html?subject=x"): no scheme, host or leading slash. */
export const isSitePath = (v) => isText(v) && /^[a-z0-9][a-z0-9./_-]*\.html(?:\?[^\s#]*)?$/.test(v) && !v.includes('..');

/** Problems with the catalog: [{ id, name, units?: [unit names] }] under "subjects". */
export function validateCatalog(catalog) {
  const errors = [];
  if (!catalog || !Array.isArray(catalog.subjects) || catalog.subjects.length === 0) {
    return ['"subjects" must be a non-empty array'];
  }
  const names = new Set();
  const ids = new Set();
  catalog.subjects.forEach((s, i) => {
    const where = `subjects[${i}]`;
    if (!s || !isText(s.name)) {
      errors.push(`${where}: name must be a non-empty string`);
      return;
    }
    if (names.has(s.name)) errors.push(`${where}: duplicate subject "${s.name}"`);
    names.add(s.name);
    // The id goes in URLs (?subject=<id>) and ties summaries to their subject.
    if (!isValidSubjectId(s.id)) {
      errors.push(`${where}: id must be lowercase letters, digits and single hyphens`);
    } else if (ids.has(s.id)) {
      errors.push(`${where}: duplicate id "${s.id}"`);
    }
    ids.add(s.id);
    if (s.units !== undefined) {
      if (!Array.isArray(s.units) || !s.units.every(isText)) {
        errors.push(`${where}: units must be an array of non-empty strings`);
      } else if (new Set(s.units).size !== s.units.length) {
        errors.push(`${where}: duplicate unit name`);
      }
    }
    if (s.upcoming !== undefined) {
      const ok = Array.isArray(s.upcoming) && s.upcoming.every((t) => t && isText(t.title)
        && (t.status === undefined || isText(t.status)));
      if (!ok) errors.push(`${where}: upcoming must be an array of { title, status? } with non-empty text`);
    }
    if (s.tools !== undefined) {
      const ok = Array.isArray(s.tools) && s.tools.every((t) => t && isText(t.title) && isSitePath(t.href)
        && (t.description === undefined || isText(t.description)));
      if (!ok) errors.push(`${where}: tools must be an array of { title, href, description? }, href a relative site path`);
    }
  });
  return errors;
}

/** Where a quiz belongs in the catalog; problems if its subject/unit are not declared there. */
export function placementErrors(quiz, catalog) {
  const subject = catalog.subjects.find((s) => s.name === quiz.subject);
  if (!subject) return [`subject "${quiz.subject}" is not in ${CATALOG_FILE}`];
  const units = subject.units ?? [];
  if (units.length === 0) {
    return quiz.unit === undefined ? [] : [`subject "${quiz.subject}" has no units, remove "unit"`];
  }
  if (quiz.unit === undefined) return [`subject "${quiz.subject}" has units, so "unit" is required`];
  return units.includes(quiz.unit) ? [] : [`unit "${quiz.unit}" is not listed under "${quiz.subject}" in ${CATALOG_FILE}`];
}

export async function loadCatalog(dir = QUIZ_DIR) {
  try {
    const catalog = JSON.parse(await readFile(path.join(dir, CATALOG_FILE), 'utf8'));
    return { catalog, errors: validateCatalog(catalog) };
  } catch (err) {
    return { catalog: null, errors: [`cannot read: ${err.message}`] };
  }
}

/** Reads and validates every quiz file. Each entry has { file, quiz, errors }. */
export async function loadQuizzes(dir = QUIZ_DIR, catalog = null) {
  const files = (await readdir(dir))
    .filter((f) => f.endsWith('.json') && f !== MANIFEST_FILE && f !== CATALOG_FILE)
    .sort();

  const entries = [];
  for (const file of files) {
    let quiz = null;
    let errors;
    try {
      quiz = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
      errors = validateQuiz(quiz);
      if (errors.length === 0 && file !== `${quiz.id}.json`) {
        errors.push(`file name must be "${quiz.id}.json" to match quiz.id`);
      }
      if (errors.length === 0 && catalog) errors.push(...placementErrors(quiz, catalog));
    } catch (err) {
      errors = [`cannot parse JSON: ${err.message}`];
    }
    entries.push({ file, quiz, errors });
  }
  return entries;
}

// Numeric-aware Hebrew order, so "מבחן 2" sorts before "מבחן 10".
const collator = new Intl.Collator('he', { numeric: true });

function entry(q) {
  return {
    id: q.id,
    title: q.title,
    description: q.description ?? '',
    questionCount: q.questions.length,
    topicCount: new Set(q.questions.map((question) => question.topic)).size,
  };
}

// Quizzes with an `order` come first, by that number; the rest follow by title.
const sorted = (quizzes) => quizzes
  .slice()
  .sort((a, b) => (a.order ?? Infinity) === (b.order ?? Infinity)
    ? collator.compare(a.title, b.title) || a.id.localeCompare(b.id)
    : (a.order ?? Infinity) < (b.order ?? Infinity) ? -1 : 1)
  .map(entry);

/**
 * The home page tree, in catalog order: subjects → units → quizzes (by title).
 * Units without quizzes are kept so the page can show them as coming soon.
 */
export function buildManifest(quizzes, catalog) {
  return {
    subjects: catalog.subjects.map((s) => {
      const own = quizzes.filter((q) => q.subject === s.name);
      return {
        id: s.id,
        name: s.name,
        units: (s.units ?? []).map((unit) => ({
          name: unit,
          quizzes: sorted(own.filter((q) => q.unit === unit)),
        })),
        quizzes: sorted(own.filter((q) => q.unit === undefined)),
        upcoming: (s.upcoming ?? []).map((t) => ({ title: t.title, status: t.status ?? 'בקרוב' })),
        tools: (s.tools ?? []).map((t) => ({ title: t.title, href: t.href, description: t.description ?? '' })),
      };
    }),
  };
}

export function countQuizzes(manifest) {
  return manifest.subjects.reduce(
    (n, s) => n + s.quizzes.length + s.units.reduce((m, u) => m + u.quizzes.length, 0),
    0,
  );
}

export function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function reportErrors(entries) {
  let count = 0;
  for (const { file, errors } of entries) {
    for (const error of errors) {
      console.error(`${file}: ${error}`);
      count += 1;
    }
  }
  return count;
}

/** Loads catalog + quizzes, reporting every problem. Returns null when anything is invalid. */
export async function loadAll(dir = QUIZ_DIR) {
  const { catalog, errors } = await loadCatalog(dir);
  let failures = reportErrors([{ file: CATALOG_FILE, errors }]);
  if (failures > 0) return { failures, catalog: null, entries: [] };
  const entries = await loadQuizzes(dir, catalog);
  failures += reportErrors(entries);
  return { failures, catalog, entries };
}
