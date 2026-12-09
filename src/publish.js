// publish.js — publish the generated site to GitHub (main process only).
// No token is ever hard-coded or logged here. The token is passed in by the
// caller (main.js reads it from userData) and only sent as an Authorization
// header to api.github.com.
//
// Flow: GET contents/index.html?ref=main (to get the file SHA), then PUT the
// same endpoint with base64 content + sha + branch "main".

const REPO_OWNER = 'zikranqureshi22';
const REPO_NAME = 'rara-website';
const BRANCH = 'main';
const FILE_PATH = 'index.html';

function apiUrl() {
  return `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}?ref=${BRANCH}`;
}

function headers(token) {
  return {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'RARA-Website-Editor'
  };
}

function githubErrorMessage(status, bodyText) {
  try {
    const body = JSON.parse(bodyText);
    if (body && body.message) return `GitHub ${status}: ${body.message}`;
  } catch (e) { /* fall through */ }
  return `GitHub ${status}: ${bodyText.slice(0, 300)}`;
}

// onProgress(msg) is called with short human-readable status lines.
async function publishWebsite(html, token, onProgress) {
  if (!token) throw new Error('No GitHub token saved. Add one in Settings, or use Export instead.');
  if (!html) throw new Error('Nothing to publish — the generated website is empty.');
  const log = onProgress || (() => {});

  log('Connecting to GitHub…');
  const getRes = await fetch(apiUrl(), { headers: headers(token) });
  if (!getRes.ok) {
    throw new Error(githubErrorMessage(getRes.status, await getRes.text()) +
      (getRes.status === 404 ? ' (index.html not found on branch main)' : '') +
      (getRes.status === 401 ? ' (token is wrong or expired)' : '') +
      (getRes.status === 403 ? ' (token needs Contents read+write on zikranqureshi22/rara-website)' : ''));
  }
  const current = await getRes.json();
  if (!current.sha) throw new Error('GitHub did not return a file SHA for index.html.');
  log('Found live index.html, uploading new version…');

  const putRes = await fetch(apiUrl(), {
    method: 'PUT',
    headers: headers(token),
    body: JSON.stringify({
      message: 'Update website via RARA Website Editor',
      content: Buffer.from(html, 'utf8').toString('base64'),
      sha: current.sha,
      branch: BRANCH
    })
  });
  if (!putRes.ok) {
    throw new Error(githubErrorMessage(putRes.status, await putRes.text()));
  }
  const result = await putRes.json();
  log('Published.');
  return { ok: true, commitSha: result.commit && result.commit.sha, url: `https://rara.pk` };
}

module.exports = { publishWebsite, REPO_OWNER, REPO_NAME, BRANCH };
