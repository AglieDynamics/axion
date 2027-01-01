import { readFileSync } from 'node:fs';
import { sortPapers } from './papers.js';

const PAPERS_FILE = new URL('../src/data/papers.json', import.meta.url);
const LIST_MARKER = '<!-- papers:list -->';
const COUNT_MARKER = '<!-- papers:count -->';
const JSON_LD = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
const WEBSITE_ID = 'https://axiontechnology.foundation/#website';
const ARROW =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>';

/** Vite plugin: writes the research library and its JSON-LD into index.html. */
export function papersHtml() {
  return {
    name: 'papers-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(LIST_MARKER)) return html;
        const papers = sortPapers(JSON.parse(readFileSync(PAPERS_FILE, 'utf8')));
        // Replacer functions, so "$" in a title is not read as a pattern.
        return html
          .replace(LIST_MARKER, () => papers.map(renderPaper).join('\n'))
          .replace(COUNT_MARKER, () => `${papers.length} paper${papers.length === 1 ? '' : 's'}`)
          .replace(JSON_LD, (_, open, json, close) => {
            const data = JSON.parse(json);
            data['@graph'].push(...papers.map(toScholarlyArticle));
            return `${open}\n${JSON.stringify(data, null, 1).replaceAll('<', '\\u003c')}\n${close}`;
          });
      },
    },
  };
}

function renderPaper(paper, index) {
  const doi = escapeHtml(paper.doi);
  const doiUrl = escapeHtml(doiLink(paper));
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${paper.date}T00:00:00Z`));
  const authors = paper.authors.map(({ given, family }) => `${given} ${family}`).join(', ');
  const tags = paper.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join('');

  return `        <li class="paper rv" data-doi="${doi}">
          <div class="p-main">
            <div class="p-meta"><span class="p-type">${escapeHtml(paper.type)}</span><span>${escapeHtml(paper.venue)}</span><time datetime="${paper.date}">${month}</time></div>
            <h3 class="p-title"><a href="${doiUrl}" target="_blank" rel="noopener">${escapeHtml(paper.title)}</a></h3>
            <p class="p-authors">${escapeHtml(authors)}</p>
            <p class="p-sum">${escapeHtml(paper.summary)}</p>
            <ul class="p-tags" aria-label="Keywords">${tags}</ul>
          </div>
          <div class="p-side">
            <div class="p-stats">
              <div><b class="p-cites" aria-live="polite">&ndash;</b><span>Citations, OpenAlex</span></div>${
                paper.pages ? `\n              <div><b>${paper.pages}</b><span>Pages</span></div>` : ''
              }
            </div>
            <div class="p-actions">
              <a href="${escapeHtml(paper.paperUrl ?? doiLink(paper))}" target="_blank" rel="noopener"><span>Read the paper <small>${escapeHtml(paper.venue)}</small></span>${ARROW}</a>${
                paper.researchGateUrl
                  ? `\n              <a href="${escapeHtml(paper.researchGateUrl)}" target="_blank" rel="noopener"><span>ResearchGate</span>${ARROW}</a>`
                  : ''
              }
              <a class="p-oa" href="https://api.openalex.org/works/doi:${escapeHtml(encodeURI(paper.doi))}" target="_blank" rel="noopener"><span>OpenAlex record <small class="p-oa-note">DOI ${doi}</small></span>${ARROW}</a>
              <button type="button" class="p-cite-btn" aria-expanded="false" aria-controls="cite-${index}"><span>Cite this paper</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
            </div>
          </div>
          <div class="p-cite" id="cite-${index}" hidden>
            <div class="cite-tabs" role="group" aria-label="Citation format">
              <button type="button" data-fmt="apa" aria-pressed="true">APA</button>
              <button type="button" data-fmt="bibtex" aria-pressed="false">BibTeX</button>
            </div>
            <pre class="cite-text" tabindex="0"></pre>
            <div class="cite-row"><button type="button" class="btn btn-ghost cite-copy"><span>Copy citation</span></button><span class="cite-msg" role="status"></span></div>
          </div>
        </li>`;
}

function toScholarlyArticle(paper) {
  const sameAs = [paper.paperUrl, paper.researchGateUrl].filter(Boolean);
  return {
    '@type': 'ScholarlyArticle',
    '@id': doiLink(paper),
    headline: paper.title,
    name: paper.title,
    author: paper.authors.map(({ given, family }) => ({
      '@type': 'Person',
      name: `${given} ${family}`,
    })),
    datePublished: paper.date,
    identifier: { '@type': 'PropertyValue', propertyID: 'DOI', value: paper.doi },
    url: doiLink(paper),
    ...(sameAs.length > 0 && { sameAs }),
    ...(paper.tags.length > 0 && { keywords: paper.tags.join(', ') }),
    publisher: { '@type': 'Organization', name: paper.venue },
    isPartOf: { '@id': WEBSITE_ID },
  };
}

function doiLink({ doi }) {
  return `https://doi.org/${encodeURI(doi)}`;
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
