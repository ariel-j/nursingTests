import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findMediaTopic,
  findSubject,
  isValidSubjectId,
  knowledgeMaps,
  mediaCount,
  mediaTopicPath,
  subjectOfQuiz,
  subjectPaths,
  subjectQuizzes,
  subjectStats,
  toolTab,
  unitAnchor,
} from '../js/catalog.js';
import { SUMMARIES, summariesFor } from '../js/summary-list.js';

const quiz = (id, questionCount) => ({ id, title: id, description: '', questionCount, topicCount: 1 });
const manifest = {
  subjects: [
    {
      id: 'anatomy',
      name: 'אנטומיה',
      units: [
        { name: 'הלב', quizzes: [quiz('heart-1', 10), quiz('heart-2', 5)] },
        { name: 'הנשימה', quizzes: [] },
        { name: 'הכליה', quizzes: [quiz('kidney-1', 7)] },
      ],
      quizzes: [quiz('final-1', 3)],
    },
    { id: 'pharmacology', name: 'פרמקולוגיה', units: [], quizzes: [] },
  ],
};
const [anatomy, pharma] = manifest.subjects;

test('findSubject finds by id, and by name for older links', () => {
  assert.equal(findSubject(manifest, 'pharmacology'), pharma);
  assert.equal(findSubject(manifest, 'אנטומיה'), anatomy);
  assert.equal(findSubject(manifest, 'missing'), null);
  assert.equal(findSubject(manifest, null), null);
  assert.equal(findSubject(manifest, ''), null);
  assert.equal(findSubject(null, 'anatomy'), null);
});

test('subjectQuizzes lists unit-less quizzes first, then units in order', () => {
  assert.deepEqual(subjectQuizzes(anatomy).map((q) => q.id), ['final-1', 'heart-1', 'heart-2', 'kidney-1']);
  assert.deepEqual(subjectQuizzes(pharma), []);
});

test('subjectOfQuiz finds the subject that holds a quiz id', () => {
  assert.equal(subjectOfQuiz(manifest, 'kidney-1'), anatomy);
  assert.equal(subjectOfQuiz(manifest, 'nope'), null);
});

test('subjectStats counts quizzes and groups; mixing needs two groups', () => {
  assert.deepEqual(subjectStats(anatomy), { quizCount: 4, questionCount: 25, groupCount: 3, canMix: true });
  assert.deepEqual(subjectStats(pharma), { quizCount: 0, questionCount: 0, groupCount: 0, canMix: false });
  const oneUnit = { units: [{ name: 'u', quizzes: [quiz('a', 1), quiz('b', 1)] }], quizzes: [] };
  assert.equal(subjectStats(oneUnit).canMix, false);
});

test('subjectPaths and unitAnchor build the subject links', () => {
  assert.deepEqual(subjectPaths('pharmacology'), {
    home: './?subject=pharmacology',
    practice: 'quiz.html?subject=pharmacology',
    starred: 'quiz.html?starred&subject=pharmacology',
    print: 'print.html?subject=pharmacology',
    summaries: 'summaries/?subject=pharmacology',
    media: 'media.html?subject=pharmacology',
  });
  assert.equal(unitAnchor(0), 'unit-1');
});

test('findMediaTopic finds a topic by name; mediaTopicPath links to it', () => {
  const media = { subjects: { pharmacology: { groups: [
    { name: '', items: [] },
    { name: 'פרקינסון', items: [{ title: 'א' }] },
  ] } } };
  assert.equal(findMediaTopic(media, 'pharmacology', 'פרקינסון').items.length, 1);
  for (const missing of ['', null, 'אחר']) assert.equal(findMediaTopic(media, 'pharmacology', missing), null);
  assert.equal(findMediaTopic(media, 'anatomy', 'פרקינסון'), null);
  assert.equal(mediaTopicPath('pharmacology', 'נושא א'),
    'media.html?subject=pharmacology&topic=%D7%A0%D7%95%D7%A9%D7%90%20%D7%90');
});

test('isValidSubjectId accepts URL-safe slugs only', () => {
  assert.ok(isValidSubjectId('pharmacology'));
  assert.ok(isValidSubjectId('anatomy-2'));
  for (const bad of ['', 'Pharma', 'a b', 'a--b', '-a', 'פרמקולוגיה', undefined]) assert.ok(!isValidSubjectId(bad), bad);
});

test('summariesFor keeps list order and only that subject', () => {
  assert.deepEqual(summariesFor('anatomy').map((s) => s.id), SUMMARIES.filter((s) => s.subject === 'anatomy').map((s) => s.id));
  assert.deepEqual(summariesFor('nothing'), []);
});

test('knowledgeMaps pairs each map\'s page with its PDF; maps are not counted as videos', () => {
  const media = { subjects: { b: { groups: [
    { name: 'סרטון', items: [{ kind: 'video', title: 'ו', src: 'v.mp4' }] },
    { name: 'תרשימי ידע', items: [
      { kind: 'pdf', title: 'מפה א', src: 'a.pdf' },
      { kind: 'html', title: 'מפה א', src: 'a.html' },
      { kind: 'pdf', title: 'מפה ב', src: 'b.pdf' },
      { kind: 'image', title: 'תמונה', src: 'c.png' },
    ] },
  ] } } };
  assert.deepEqual(knowledgeMaps(media, 'b'), [
    { title: 'מפה א', html: 'a.html', pdf: 'a.pdf' },
    { title: 'מפה ב', html: null, pdf: 'b.pdf' },
  ]);
  assert.deepEqual(knowledgeMaps(media, 'other'), []);
  assert.deepEqual(knowledgeMaps(null, 'b'), []);
  assert.equal(mediaCount(media, 'b'), 1);
});

test('toolTab sorts catalog tools into the subject page tabs by the page they link to', () => {
  const tab = (href) => toolTab({ href });
  assert.equal(tab('drugs.html?subject=pharmacology'), 'drugs');
  assert.equal(tab('concepts.html?subject=x&deck=circulars'), 'cards');
  assert.equal(tab('memory.html'), 'games');
  assert.equal(tab('tools/circulars.html'), 'tools');
  assert.equal(toolTab({}), 'tools');
});
