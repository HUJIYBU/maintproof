export class RepositoryInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RepositoryInputError';
  }
}

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPOSITORY_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

/**
 * Accept the common ways people refer to a GitHub repository and return a
 * canonical owner/repository pair. Only github.com is accepted.
 *
 * @param {string} input
 * @returns {{ owner: string, repo: string, fullName: string, url: string }}
 */
export function parseRepository(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new RepositoryInputError(
      'Provide a public GitHub repository as "owner/repo" or a github.com URL.',
    );
  }

  const raw = input.trim();
  let path;

  const sshMatch = raw.match(/^git@github\.com:(.+)$/i);
  if (sshMatch) {
    path = sshMatch[1];
  } else if (/^https?:\/\//i.test(raw)) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new RepositoryInputError(`Not a valid URL: ${raw}`);
    }
    if (!GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new RepositoryInputError(
        'Only github.com repositories are supported. Pass "owner/repo" or a github.com URL.',
      );
    }
    if (parsed.username || parsed.password) {
      throw new RepositoryInputError(
        'Do not put credentials in the repository URL. Use GITHUB_TOKEN for API access.',
      );
    }
    path = parsed.pathname;
  } else {
    path = raw;
  }

  path = path.replace(/^\/+|\/+$/g, '').replace(/\/+$/g, '');
  const parts = path.split('/');
  if (parts.length !== 2) {
    throw new RepositoryInputError(
      `Expected a repository like "owner/repo", received "${raw}".`,
    );
  }

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!OWNER_PATTERN.test(owner) || !REPOSITORY_PATTERN.test(repo) || repo === '.' || repo === '..') {
    throw new RepositoryInputError(
      `"${raw}" does not look like a GitHub owner/repository pair.`,
    );
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    url: `https://github.com/${owner}/${repo}`,
  };
}
