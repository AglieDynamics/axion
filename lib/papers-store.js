const FILE = 'src/data/papers.json';
const TIMEOUT_MS = 8_000;

/** Reads the catalogue from the live branch, which can be ahead of this deployment. */
export async function readPapers() {
  const branch = encodeURIComponent(branchName());
  const response = await github(`?ref=${branch}`);
  if (!response.ok) throw await githubError(response);
  const { content, sha } = await response.json();
  return { papers: JSON.parse(Buffer.from(content, 'base64').toString('utf8')), sha };
}

/**
 * Applies `change(papers)` and commits the result. If someone else committed in
 * between, GitHub answers 409 and the change is reapplied to their version.
 */
export async function updatePapers(change, message) {
  for (let attempt = 1; ; attempt += 1) {
    const { papers, sha } = await readPapers();
    const next = change(papers);
    const response = await github('', {
      method: 'PUT',
      body: JSON.stringify({
        message,
        sha,
        branch: branchName(),
        content: Buffer.from(`${JSON.stringify(next, null, 2)}\n`).toString('base64'),
      }),
    });
    if (response.ok) return next;
    if (response.status !== 409 || attempt === 2) throw await githubError(response);
  }
}

function branchName() {
  return process.env.GITHUB_BRANCH || 'main';
}

function github(query, options = {}) {
  const repo = process.env.GITHUB_REPO || 'AglieDynamics/axion';
  return fetch(`https://api.github.com/repos/${repo}/contents/${FILE}${query}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'axion-admin',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function githubError(response) {
  return new Error(`GitHub responded ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
