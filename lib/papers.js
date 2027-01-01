/**
 * Research paper rules shared by the admin page, the admin API and the build.
 * Keep this free of Node and browser APIs: it runs in both.
 */
const DOI = /^10\.\d{4,9}\/[^\s|]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TITLE_STOP_WORDS = new Set(['a', 'an', 'the', 'on', 'in', 'of', 'for', 'to', 'and']);

/** A problem with one field, worded for the person filling in the form. */
export class PaperError extends Error {
  constructor(field, message) {
    super(message);
    this.field = field;
  }
}

/** Accepts a bare DOI, a `doi:` prefix or a doi.org link. */
export function normalizeDoi(value) {
  return text(value)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
}

/** Returns a clean paper containing only known fields, or throws a PaperError. */
export function normalizePaper(input) {
  const doi = normalizeDoi(input?.doi);
  if (!DOI.test(doi)) throw new PaperError('doi', 'Enter a DOI, like 10.2139/ssrn.5091736.');

  const title = required(input.title, 'title', 'Enter the title.', 400);
  const authors = (Array.isArray(input.authors) ? input.authors : [])
    .map((author) => ({ given: text(author?.given), family: text(author?.family) }))
    .filter(({ given, family }) => given || family);
  if (authors.length === 0) throw new PaperError('authors', 'Add at least one author.');
  if (authors.some(({ given, family }) => !given || !family)) {
    throw new PaperError('authors', 'Enter a first and last name for every author.');
  }

  const date = text(input.date);
  if (!isRealDate(date)) throw new PaperError('date', 'Enter the publication date.');

  const paper = {
    doi,
    title,
    titleSentence: text(input.titleSentence) || title,
    authors,
    type: required(input.type, 'type', 'Enter the type, like Working paper.', 60),
    venue: required(input.venue, 'venue', 'Enter where it was published, like SSRN.', 120),
    date,
    summary: required(input.summary, 'summary', 'Enter a short summary.', 2000),
    tags: [...new Set((Array.isArray(input.tags) ? input.tags : []).map(text).filter(Boolean))],
  };

  if (input.pages !== undefined && input.pages !== null && input.pages !== '') {
    const pages = Number(input.pages);
    if (!Number.isInteger(pages) || pages < 1) {
      throw new PaperError('pages', 'Enter the page count as a whole number.');
    }
    paper.pages = pages;
  }
  for (const field of ['paperUrl', 'researchGateUrl']) {
    const url = text(input[field]);
    if (!url) continue;
    if (!isHttpsUrl(url)) throw new PaperError(field, 'Enter a full link starting with https://.');
    paper[field] = url;
  }
  paper.bibkey = text(input.bibkey).replace(/[^\w:-]/g, '') || makeBibkey(paper);
  return paper;
}

export function sortPapers(papers) {
  return [...papers].sort((a, b) => b.date.localeCompare(a.date));
}

function text(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function required(value, field, message, maxLength) {
  const result = text(value);
  if (!result) throw new PaperError(field, message);
  if (result.length > maxLength) {
    throw new PaperError(field, `Keep this under ${maxLength} characters.`);
  }
  return result;
}

function isRealDate(value) {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function makeBibkey({ authors, date, title }) {
  const plain = (value) =>
    value.normalize('NFD').toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const word = plain(title).split(/\s+/).find((part) => part && !TITLE_STOP_WORDS.has(part)) ?? '';
  return `${plain(authors[0].family).replace(/\s/g, '')}${date.slice(0, 4)}${word}` || 'paper';
}
