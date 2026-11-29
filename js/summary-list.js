// The short summaries, in the order the hub and the combined print show them. Each id is a page
// summaries/<id>.html whose <article class="summary" data-system="<id>"> holds the content.
// No DOM here, so the Node tests can check it against the files.

export const SUMMARIES = [
  {
    id: 'cardiovascular',
    title: 'המערכת הקרדיווסקולרית',
    blurb: 'הלב כמשאבה, הולכה חשמלית ו‑ECG, מחזור הלב, תפוקת הלב ולחץ הדם.',
  },
  {
    id: 'excretory',
    title: 'מערכת ההפרשה (הכליה)',
    blurb: 'הנפרון, סינון, ספיגה חוזרת והפרשה, ADH ו‑RAAS, מאזן חומצה–בסיס.',
  },
  {
    id: 'endocrine',
    title: 'המערכת האנדוקרינית',
    blurb: 'סוגי הורמונים, ציר היפותלמוס–היפופיזה, תריס, אדרנל, לבלב ואצטרובל.',
  },
  {
    id: 'digestive',
    title: 'מערכת העיכול',
    blurb: 'הפה והקיבה, לבלב, כבד ומרה, ספיגה, המעי הגס ובקרה עצבית.',
  },
  {
    id: 'iv-therapy',
    title: 'מתן תרופות דרך הווריד (IV)',
    blurb: 'שיטות עירוי, סיבוכי וונפלון, עקרונות המתן, תפקיד האחות וקצב העירוי.',
  },
  {
    id: 'injections',
    title: 'הזרקות: תוך‑עורי, תת‑עורי ותוך‑שרירי',
    blurb: 'שלוש שכבות, עקרונות IM, ארבעת אתרי ההזרקה וסיבוכים.',
  },
];

/** Page file for a summary, relative to the summaries/ folder. */
export const summaryFile = (id) => `${id}.html`;
