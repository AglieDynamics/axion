import papers from '../data/papers.json';

const OPENALEX_WORKS = 'https://api.openalex.org/works';
const OPENALEX_TIMEOUT_MS = 9000;
const OPENALEX_ID = /^https:\/\/openalex\.org\/(W\d+)$/;
const MAX_TOPICS = 2;
const MAX_TOPIC_LENGTH = 60;

const CITATION_FORMATS = { apa: formatApa, bibtex: formatBibtex };

/**
 * Research library: search, copyable citations, and live citation counts from
 * OpenAlex. The static catalogue in the markup stands on its own if OpenAlex
 * cannot be reached.
 */
export function initLibrary() {
  const items = [...document.querySelectorAll('#libList .paper')];
  for (const item of items) initCitation(item);
  initSearch(items);
  if (items.length > 0) loadOpenAlexMetadata(items);
}

function initSearch(items) {
  const input = document.getElementById('libQ');
  const count = document.getElementById('libCount');
  const empty = document.getElementById('libEmpty');
  const total = `${items.length} paper${items.length === 1 ? '' : 's'}`;

  // Only the catalogue entry is searched, not button labels or the citation box.
  const searchText = (item) =>
    `${item.querySelector('.p-main').textContent} ${item.dataset.doi}`.toLowerCase();

  const filter = () => {
    const term = input.value.trim().toLowerCase();
    let matches = 0;
    for (const item of items) {
      const isMatch = searchText(item).includes(term);
      item.hidden = !isMatch;
      if (isMatch) matches += 1;
    }
    empty.hidden = matches > 0;
    count.textContent = term ? `${matches} of ${total}` : total;
  };

  input.addEventListener('input', filter);
  filter();
}

function initCitation(item) {
  const paper = papers.find(({ doi }) => doi === item.dataset.doi);
  if (!paper) return;

  const toggle = item.querySelector('.p-cite-btn');
  const box = item.querySelector('.p-cite');
  const text = item.querySelector('.cite-text');
  const message = item.querySelector('.cite-msg');
  const tabs = [...item.querySelectorAll('.cite-tabs button')];

  const showFormat = (format) => {
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.fmt === format));
    text.textContent = CITATION_FORMATS[format](paper);
    message.textContent = '';
  };
  showFormat('apa');
  for (const tab of tabs) tab.addEventListener('click', () => showFormat(tab.dataset.fmt));

  toggle.addEventListener('click', () => {
    box.hidden = !box.hidden;
    toggle.setAttribute('aria-expanded', String(!box.hidden));
  });

  item.querySelector('.cite-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text.textContent);
      message.textContent = 'Copied to clipboard.';
    } catch {
      window.getSelection().selectAllChildren(text);
      message.textContent = 'Selected. Press Ctrl+C or ⌘C to copy.';
    }
  });
}

function formatApa({ authors, date, titleSentence, type, venue, doi }) {
  const names = authors.map(({ given, family }) => {
    const initials = given.split(/\s+/).map((name) => `${name[0]}.`);
    return `${family}, ${initials.join(' ')}`;
  });
  const last = names.pop();
  const byline = names.length ? `${names.join(', ')}, & ${last}` : last;
  return `${byline} (${date.slice(0, 4)}). ${titleSentence} [${type}]. ${venue}. https://doi.org/${doi}`;
}

function formatBibtex({ bibkey, title, authors, date, venue, doi }) {
  const byline = authors.map(({ given, family }) => `${family}, ${given}`).join(' and ');
  return `@misc{${bibkey},
  title        = {${title}},
  author       = {${byline}},
  year         = {${date.slice(0, 4)}},
  howpublished = {${venue}},
  doi          = {${doi}},
  url          = {https://doi.org/${doi}}
}`;
}

async function loadOpenAlexMetadata(items) {
  const status = document.getElementById('libStatus');
  const source = document.getElementById('libSrc');
  source.textContent = 'Connecting to OpenAlex…';

  let works;
  try {
    works = await fetchWorks(items.map((item) => item.dataset.doi));
  } catch {
    source.textContent = 'Catalogue snapshot';
    return;
  }

  let indexed = 0;
  for (const item of items) {
    const work = works.get(item.dataset.doi);
    if (work) {
      indexed += 1;
      showWork(item, work);
    } else {
      item.querySelector('.p-oa-note').textContent = 'Indexing in progress';
    }
  }

  status.classList.add('live');
  source.textContent =
    indexed < items.length
      ? `Live from OpenAlex · ${indexed} of ${items.length} indexed`
      : 'Live from OpenAlex';
}

/** Resolves to a Map of lower-case DOI to OpenAlex work. */
async function fetchWorks(dois) {
  const filter = `doi:${dois.map(encodeURIComponent).join('|')}`;
  const response = await fetch(
    `${OPENALEX_WORKS}?per-page=50&select=id,doi,cited_by_count,topics&filter=${filter}`,
    { signal: AbortSignal.timeout(OPENALEX_TIMEOUT_MS) },
  );
  if (!response.ok) throw new Error(`OpenAlex responded ${response.status}`);
  const { results } = await response.json();
  return new Map(
    results.map((work) => [work.doi.replace('https://doi.org/', '').toLowerCase(), work]),
  );
}

function showWork(item, work) {
  if (Number.isFinite(work.cited_by_count)) {
    item.querySelector('.p-cites').textContent = String(work.cited_by_count);
  }

  const id = OPENALEX_ID.exec(work.id)?.[1];
  if (id) {
    item.querySelector('.p-oa').href = work.id;
    item.querySelector('.p-oa-note').textContent = `Work ${id}`;
  }

  const tags = item.querySelector('.p-tags');
  const existing = new Set([...tags.children].map((tag) => tag.textContent.toLowerCase()));
  for (const { display_name: name } of (work.topics ?? []).slice(0, MAX_TOPICS)) {
    if (!name || existing.has(name.toLowerCase())) continue;
    const tag = document.createElement('li');
    tag.className = 'oa';
    tag.title = 'Topic assigned by OpenAlex';
    tag.textContent = name.slice(0, MAX_TOPIC_LENGTH);
    tags.append(tag);
  }
}
