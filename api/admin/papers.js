import { adminConfigProblems, isSignedIn, json } from '../../lib/admin-auth.js';
import { normalizePaper, PaperError, sortPapers } from '../../lib/papers.js';
import { readPapers, updatePapers } from '../../lib/papers-store.js';

/** GET /api/admin/papers: the current catalogue. */
export const GET = signedIn(async () => (await readPapers()).papers);

/** POST /api/admin/papers: add `{ paper }`. */
export const POST = signedIn(async ({ paper: input }) => {
  const paper = normalizePaper(input);
  return updatePapers((papers) => {
    assertNewDoi(papers, paper.doi);
    return [...papers, paper];
  }, `Add research: ${paper.title}`);
});

/** PUT /api/admin/papers: replace the paper whose DOI is `doi` with `{ paper }`. */
export const PUT = signedIn(async ({ doi, paper: input }) => {
  const paper = normalizePaper(input);
  return updatePapers((papers) => {
    const index = findPaper(papers, doi);
    if (paper.doi !== doi) assertNewDoi(papers, paper.doi);
    return papers.with(index, paper);
  }, `Update research: ${paper.title}`);
});

/** DELETE /api/admin/papers: remove the paper whose DOI is `doi`. */
export const DELETE = signedIn(async ({ doi }) =>
  updatePapers((papers) => papers.toSpliced(findPaper(papers, doi), 1), `Remove research: ${doi}`),
);

function findPaper(papers, doi) {
  const index = papers.findIndex((paper) => paper.doi === doi);
  if (index === -1) {
    throw new PaperError(null, 'That paper is no longer in the library. Reload the page.');
  }
  return index;
}

function assertNewDoi(papers, doi) {
  if (papers.some((paper) => paper.doi === doi)) {
    throw new PaperError('doi', 'A paper with this DOI is already in the library.');
  }
}

/** Requires a session, then answers with the catalogue that `action` resolves to. */
function signedIn(action) {
  return async (request) => {
    if (adminConfigProblems().length > 0 || !isSignedIn(request)) {
      return json(401, { error: 'Sign in to continue.' });
    }
    try {
      const body = request.method === 'GET' ? {} : await request.json().catch(() => null);
      if (!body) return json(400, { error: 'We could not read that request. Please try again.' });
      return json(200, { papers: sortPapers(await action(body)) });
    } catch (error) {
      if (error instanceof PaperError) {
        return json(400, { error: error.message, field: error.field });
      }
      console.error('admin: papers request failed', error);
      return json(502, { error: 'GitHub did not accept the request. Nothing was confirmed as saved; reload to check, then try again.' });
    }
  };
}
