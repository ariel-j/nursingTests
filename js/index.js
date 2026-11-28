// Home page. Without ?subject= it lists the subjects to choose from; with ?subject=<id> it shows
// that subject: mixed practice, the printable exam, its summaries and videos, then its quizzes and knowledge maps in tabs.
import { isValidQuizId, mixedQuizId, progressInfo, sessionStyle, starredQuizId } from './core.js';
import { findSubject, knowledgeMaps, loadManifest, loadMedia, mediaCount, subjectPaths, subjectQuizzes, subjectStats, unitAnchor } from './catalog.js';
import { keys, load, loadStars } from './storage.js';
import { summariesFor } from './summary-list.js';

const SITE_TITLE = 'תרגול למבחנים בסיעוד';
const $ = (id) => document.getElementById(id);
const ui = {
  subjectNav: $('subject-nav'),
  title: $('page-title'),
  lede: $('lede'),
  status: $('status'),
  content: $('content'),
  starredWrap: $('starred-wrap'),
  starredLink: $('starred-link'),
  selfStudyWrap: $('self-study-wrap'),
};

const num = (n) => n.toLocaleString('he-IL');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The saved in-progress session of a quiz, if there is one. */
function savedSession(id) {
  const session = load(keys.session(id));
  return session && Array.isArray(session.queue) && session.queue.length > 0 && session.progress ? session : null;
}

/** Thin progress bar for an in-progress saved session, or nothing. */
function sessionProgress(id) {
  const session = savedSession(id);
  if (!session) return null;
  const { mastered, answered, total } = progressInfo(session);
  // An exam counts answered questions; practice counts mastered ones.
  const exam = sessionStyle(session) === 'exam';
  const done = exam ? answered : mastered;
  const progress = el('div', 'card-progress', `בתהליך: ${exam ? 'נענו' : 'נשלטו'} ${done} מתוך ${total}`);
  const bar = el('span', 'bar is-progress');
  bar.setAttribute('aria-hidden', 'true');
  const fill = el('i');
  fill.style.inlineSize = `${total === 0 ? 0 : Math.round((100 * done) / total)}%`;
  bar.append(fill);
  progress.append(bar);
  return progress;
}

function card(href, className, title, ...rest) {
  const link = el('a', `quiz-card ${className}`.trim());
  link.href = href;
  link.append(el('h3', 'card-title', title), ...rest.filter(Boolean));
  const item = el('li');
  item.append(link);
  return item;
}

// ---------- subject list ----------

function renderSubjectCard(subject, media) {
  const { quizCount, questionCount, groupCount } = subjectStats(subject);
  const summaryCount = summariesFor(subject.id).length;
  const videoCount = mediaCount(media, subject.id);
  const parts = quizCount === 0
    ? ['בחנים בקרוב']
    : [`${groupCount} נושאים`, `${quizCount} בחנים`, `${num(questionCount)} שאלות`];
  if (summaryCount > 0) parts.push(`${summaryCount} סיכומים`);
  if (videoCount > 0) parts.push(`${videoCount} סרטונים וחומרים`);
  const meta = el('p', 'meta');
  meta.append(...parts.map((p) => el('span', null, p)));

  const inProgress = [...subjectQuizzes(subject).map((q) => q.id), mixedQuizId(subject.name)]
    .filter((id) => savedSession(id)).length;
  const progress = inProgress > 0 ? el('p', 'card-progress', `${inProgress} בתהליך`) : null;

  const item = card(subjectPaths(subject.id).home, 'subject-card', subject.name, meta, progress);
  item.firstElementChild.dataset.subject = subject.id; // its own color (css/style.css)
  return item;
}

function renderSubjectList(subjects, media) {
  document.title = SITE_TITLE;
  const list = el('ul', 'quiz-list subject-list');
  list.append(...subjects.map((s) => renderSubjectCard(s, media)));
  ui.content.replaceChildren(list);
}

// ---------- one subject ----------

function renderQuiz(entry) {
  const meta = el('p', 'meta');
  meta.append(el('span', null, `${entry.questionCount} שאלות · ${entry.topicCount} נושאים`));
  const results = load(keys.results(entry.id));
  if (results && Number.isFinite(results.bestPercent)) {
    meta.append(el('span', null, `שיא: ${results.bestPercent}%`));
  }
  const stars = loadStars(entry.id).length;
  if (stars > 0) meta.append(el('span', null, `★ ${stars} מסומנות`));
  return card(
    `quiz.html?id=${encodeURIComponent(entry.id)}`,
    '',
    entry.title,
    entry.description ? el('p', 'muted', entry.description) : null,
    meta,
    sessionProgress(entry.id),
  );
}

/** The summaries, the videos and the subject's own tools: whichever this subject has. */
function renderTools(subject, media) {
  const paths = subjectPaths(subject.id);
  const summaryCount = summariesFor(subject.id).length;
  const videoCount = mediaCount(media, subject.id);
  const items = [];
  if (summaryCount > 0) {
    items.push(card(paths.summaries, 'tool-card', 'סיכומים קצרים',
      el('p', 'muted', `${summaryCount} סיכומים מרוכזים, להדפסה או לשמירה כ‑PDF.`)));
  }
  if (videoCount > 0) {
    items.push(card(paths.media, 'tool-card', 'סרטוני הסבר קצרים',
      el('p', 'muted', `סרטון וחומרי עזר לכל תת‑נושא · ${videoCount} פריטים.`)));
  }
  // The subject's own tools from the catalog, e.g. the drug cards.
  for (const tool of subject.tools ?? []) {
    items.push(card(tool.href, 'tool-card', tool.title, tool.description ? el('p', 'muted', tool.description) : null));
  }
  // Tools the subject plans but has not built yet: shown with their status, not as links.
  for (const tool of subject.upcoming ?? []) {
    const box = el('div', 'quiz-card tool-card is-soon');
    box.append(el('h3', 'card-title', tool.title), el('p', 'meta', tool.status));
    items.push(box);
  }
  if (items.length === 0) return null;
  const list = el('ul', 'quiz-list tool-list');
  list.setAttribute('aria-label', 'כלים');
  list.append(...items);
  return list;
}

/**
 * "מבחן סיכום אישי" for a unit with two or more quizzes: the subject's mixed practice opened with
 * only this unit chosen, so its quizzes are pooled and sampled per topic.
 */
function renderUnitMix(subject, unit, quizzes) {
  const href = `${subjectPaths(subject.id).practice}&group=${encodeURIComponent(unit.name)}`;
  const total = quizzes.reduce((n, q) => n + q.questionCount, 0);
  return card(href, 'mix-card', 'מבחן סיכום אישי',
    el('p', 'muted', 'שאלות מכל הבחנים ביחידה, בחלוקה לפי גודל הנושא. בוחרים מספר שאלות, תרגול או מבחן.'),
    el('p', 'meta', `${quizzes.length} בחנים · ${num(total)} שאלות`));
}

/** A unit's quizzes under a heading, or a "coming soon" note when it has none. */
function renderUnit(subject, unit, index) {
  const group = el('section', 'group');
  group.id = unitAnchor(index);
  group.append(el('h2', 'group-title', unit.name));
  const quizzes = unit.quizzes.filter((q) => isValidQuizId(q.id));
  if (quizzes.length === 0) {
    group.append(el('p', 'muted soon', 'בקרוב'));
  } else {
    const list = el('ul', 'quiz-list');
    list.append(...quizzes.map(renderQuiz));
    if (quizzes.length > 1) list.append(renderUnitMix(subject, unit, quizzes));
    group.append(list);
  }
  return group;
}

/** Mixed practice and the printable exam, the top of the quizzes tab. Null when there is neither. */
function renderExamTools(subject) {
  const { quizCount, questionCount, groupCount, canMix } = subjectStats(subject);
  const paths = subjectPaths(subject.id);
  const items = [];
  if (canMix) {
    items.push(card(paths.practice, 'mix-card', 'בחירת נושאים למבחן',
      el('p', 'muted', 'בוחרים כמה נושאים, והשאלות מכל הבחנים שלהם מתערבבות לתרגול אחד.'),
      el('p', 'meta', `${groupCount} נושאים · ${num(questionCount)} שאלות`),
      sessionProgress(mixedQuizId(subject.name))));
  }
  if (quizCount > 0) {
    items.push(card(paths.print, 'tool-card', 'מבחן להדפסה',
      el('p', 'muted', 'מבחן מכל הנושאים או מחלקם, עם מפתח תשובות. אפשר לשמור כ‑PDF.')));
  }
  if (items.length === 0) return null;
  const list = el('ul', 'quiz-list tool-list');
  list.setAttribute('aria-label', 'מבחנים משולבים');
  list.append(...items);
  return list;
}

/** The quizzes tab: the exam tools, quizzes placed directly on the subject, then each unit. */
function renderQuizzesPanel(subject) {
  const nodes = [];
  const examTools = renderExamTools(subject);
  if (examTools) nodes.push(examTools);
  const own = subject.quizzes.filter((q) => isValidQuizId(q.id));
  if (own.length > 0) {
    const list = el('ul', 'quiz-list');
    list.append(...own.map(renderQuiz));
    nodes.push(list);
  }
  nodes.push(...subject.units.map((unit, i) => renderUnit(subject, unit, i)));
  return nodes;
}

/** A knowledge map: open the interactive page, or download the PDF. Either may be missing. */
function renderMap(map) {
  const box = el('li', 'quiz-card map-card');
  box.append(el('h3', 'card-title', map.title));
  const actions = el('div', 'actions');
  if (map.html) {
    const open = el('a', 'button primary', 'פתיחה');
    open.href = fileUrl(map.html);
    open.target = '_blank';
    open.rel = 'noopener';
    open.setAttribute('aria-label', `פתיחת ${map.title} בלשונית חדשה`);
    actions.append(open);
  }
  if (map.pdf) {
    const pdf = el('a', 'button secondary', 'הורדת PDF');
    pdf.href = fileUrl(map.pdf);
    pdf.download = '';
    pdf.setAttribute('aria-label', `הורדת ${map.title} כקובץ PDF`);
    actions.append(pdf);
  }
  box.append(actions);
  return box;
}

/** Manifest paths keep the file names as uploaded (Hebrew, spaces); encode each segment for a URL. */
const fileUrl = (src) => src.split('/').map(encodeURIComponent).join('/');

function renderMapsPanel(maps) {
  const list = el('ul', 'quiz-list map-list');
  list.append(...maps.map(renderMap));
  return [list];
}

/**
 * The subject's tabs: "מבחנים" always, "תרשימי ידע" when the subject has maps. Arrow keys move
 * between tabs (the usual tablist pattern). Returns the tab list and the panels.
 */
function renderTabs(subject, media) {
  const maps = knowledgeMaps(media, subject.id);
  const defs = [
    { id: 'quizzes', label: 'מבחנים', nodes: renderQuizzesPanel(subject) },
    ...(maps.length > 0 ? [{ id: 'maps', label: 'תרשימי ידע', nodes: renderMapsPanel(maps) }] : []),
  ];
  const tabList = el('div', 'tab-list');
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'תצוגות המקצוע');
  const tabs = defs.map((def) => {
    const tab = el('button', 'tab', def.label);
    tab.type = 'button';
    tab.id = `${def.id}-tab`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `${def.id}-panel`);
    return tab;
  });
  const panels = defs.map((def, i) => {
    const panel = el('div', 'tab-panel');
    panel.id = `${def.id}-panel`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tabs[i].id);
    panel.append(...def.nodes);
    return panel;
  });
  const select = (index, focus) => {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) tabs[index].focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i, false));
    tab.addEventListener('keydown', (event) => {
      // RTL: the tab to the right comes first, so ArrowRight goes back and ArrowLeft forward.
      const step = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
      if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (i + step + tabs.length) % tabs.length;
      select(next, true);
    });
  });
  tabList.append(...tabs);
  select(0, false);
  return [tabList, ...panels];
}

function renderSubject(subject, media) {
  document.title = `${subject.name} · ${SITE_TITLE}`;
  ui.subjectNav.hidden = false;
  ui.selfStudyWrap.hidden = true;
  ui.title.textContent = subject.name;
  const nodes = [];
  if (subjectStats(subject).quizCount === 0) {
    ui.lede.textContent = 'הבחנים במקצוע הזה בדרך. כשיתווספו, הם יופיעו כאן לפי נושא, עם תרגול משולב, מבחן להדפסה וסיכומים.';
  } else {
    ui.lede.textContent = 'בחרו בוחן לפי נושא, או תרגול שמערבב כמה נושאים. ההתקדמות נשמרת בדפדפן.';
  }
  const tools = renderTools(subject, media);
  if (tools) nodes.push(tools);
  nodes.push(...renderTabs(subject, media));
  ui.content.replaceChildren(...nodes);

  // The page is built after load, so jump to a unit (#unit-2, from the side menu) once it exists.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

async function main() {
  let manifest;
  const media = loadMedia();
  try {
    manifest = await loadManifest();
  } catch (err) {
    console.error(err);
    ui.status.textContent = location.protocol === 'file:'
      ? 'יש להריץ דרך שרת (npm run serve), הדפדפן חוסם טעינה מקובץ מקומי.'
      : 'לא הצלחנו לטעון את רשימת הבחנים.';
    return;
  }

  const subjects = manifest.subjects ?? [];
  if (subjects.length === 0) {
    ui.status.textContent = 'עדיין אין מקצועות.';
    return;
  }
  const key = new URLSearchParams(location.search).get('subject');
  const subject = findSubject(manifest, key);
  // A subject's page links only its own starred questions; the subject list links all of them.
  // Stored counts, so an id dropped from its quiz still counts until that quiz is opened.
  const scope = subject ? [subject] : subjects;
  const stars = scope.flatMap(subjectQuizzes).reduce((n, q) => n + loadStars(q.id).length, 0);
  if (stars > 0 || savedSession(starredQuizId(subject?.name ?? null))) {
    ui.starredLink.textContent = stars > 0 ? `★ שאלות מסומנות (${stars})` : '★ שאלות מסומנות';
    ui.starredLink.href = subject ? subjectPaths(subject.id).starred : 'quiz.html?starred';
    ui.starredWrap.hidden = false;
  }

  if (key !== null && !subject) {
    ui.status.textContent = 'המקצוע לא נמצא. אפשר לבחור מהרשימה:';
  } else {
    ui.status.hidden = true;
  }
  if (subject) renderSubject(subject, await media);
  else renderSubjectList(subjects, await media);
}

main();
