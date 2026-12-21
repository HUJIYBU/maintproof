import { USER_AGENT } from './constants.js';

export class GitHubApiError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, kind?: string, resetAt?: Date | null }} [details]
   */
  constructor(message, { status = 0, kind = 'http', resetAt = null } = {}) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.kind = kind;
    this.resetAt = resetAt;
  }
}

/**
 * Extract the page number of the rel="last" entry from a GitHub Link header.
 *
 * @param {string | null | undefined} linkHeader
 * @returns {number | null}
 */
export function parseLastPage(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = part.match(/<([^>]+)>;\s*rel="last"/i);
    if (!match) continue;
    try {
      const page = Number(new URL(match[1]).searchParams.get('page'));
      if (Number.isInteger(page) && page > 0) return page;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Whether a GitHub Link header contains a rel="next" entry.
 *
 * @param {string | null | undefined} linkHeader
 * @returns {boolean}
 */
export function hasNextPage(linkHeader) {
  if (!linkHeader) return false;
  return linkHeader
    .split(',')
    .some((part) => /<([^>]+)>;\s*rel="next"/i.test(part));
}

function resetDescription(headers) {
  // Secondary rate limits use Retry-After, which can be seconds or an HTTP date.
  // Prefer it over the primary limit's reset timestamp when both are present.
  const retryAfter = headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const date = Number.isFinite(seconds)
      ? new Date(Date.now() + Math.max(0, seconds) * 1000)
      : new Date(retryAfter);
    if (!Number.isNaN(date.getTime())) {
      return { date, text: date.toISOString() };
    }
  }
  const epoch = Number(headers.get('x-ratelimit-reset'));
  if (Number.isFinite(epoch) && epoch > 0) {
    return { date: new Date(epoch * 1000), text: new Date(epoch * 1000).toISOString() };
  }
  return { date: null, text: null };
}

/**
 * A deliberately small, read-only GitHub REST client.
 */
export class GitHubClient {
  /**
   * @param {{ token?: string, apiBase?: string, fetchImpl?: typeof fetch, userAgent?: string }} [options]
   */
  constructor({
    token,
    apiBase = 'https://api.github.com',
    fetchImpl = globalThis.fetch,
    userAgent = USER_AGENT,
  } = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new TypeError('A fetch implementation is required (Node.js 22 or newer).');
    }
    this.token = typeof token === 'string' && token.trim() ? token.trim() : null;
    this.apiBase = apiBase.replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
    this.userAgent = userAgent;
  }

  /**
   * GET a GitHub REST path. Returns parsed JSON and response metadata.
   * GET is the only HTTP method this client exposes.
   *
   * @param {string} path
   * @param {{ allow404?: boolean, allow409?: boolean }} [options]
   */
  async get(path, { allow404 = false, allow409 = false } = {}) {
    const url = `${this.apiBase}/${path.replace(/^\/+/, '')}`;
    /** @type {Record<string, string>} */
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': this.userAgent,
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    let response;
    try {
      response = await this.fetchImpl(url, { method: 'GET', headers });
    } catch (error) {
      const reason = error?.cause?.message || error?.message || String(error);
      throw new GitHubApiError(`Could not reach the GitHub API: ${reason}`, { kind: 'network' });
    }

    if (response.status === 404 && allow404) {
      return { data: null, headers: response.headers, status: 404 };
    }
    if (response.status === 409 && allow409) {
      return { data: null, headers: response.headers, status: 409 };
    }
    if (response.status === 204) {
      return { data: null, headers: response.headers, status: 204 };
    }

    let body = null;
    let invalidJson = false;
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
        invalidJson = true;
      }
    }

    if (!response.ok) {
      throw this.#errorFor(response, body, url);
    }
    if (invalidJson) {
      throw new GitHubApiError(
        `GitHub returned a non-JSON response (HTTP ${response.status}). Wait briefly and try again.`,
        { status: response.status, kind: 'response' },
      );
    }

    return { data: body, headers: response.headers, status: response.status };
  }

  #errorFor(response, body, url) {
    const status = response.status;
    const apiMessage = typeof body?.message === 'string' ? body.message : response.statusText || 'Request failed';
    const remaining = response.headers.get('x-ratelimit-remaining');
    const isRateLimit =
      status === 429 ||
      (status === 403 &&
        (remaining === '0' ||
          Boolean(response.headers.get('retry-after')) ||
          /rate limit|secondary rate/i.test(apiMessage)));

    if (isRateLimit) {
      const reset = resetDescription(response.headers);
      const scope = response.headers.get('x-ratelimit-resource');
      const scopeNote = scope === 'search' ? ' The search API has a separate, lower limit.' : '';
      const advice = this.token
        ? 'Wait for that time before retrying.'
        : 'Set GITHUB_TOKEN or GH_TOKEN to a read-only token for a higher limit, or wait for the reset.';
      const timing = reset.date
        ? `it resets at ${reset.text}`
        : 'no reset time was provided; wait briefly before retrying';
      return new GitHubApiError(
        `GitHub API rate limit reached; ${timing}.${scopeNote} ${advice}`,
        { status, kind: 'rate-limit', resetAt: reset.date },
      );
    }

    if (status === 401) {
      return new GitHubApiError(
        'GitHub rejected the supplied token (HTTP 401). Check GITHUB_TOKEN/GH_TOKEN, or unset it for public read-only access.',
        { status, kind: 'auth' },
      );
    }

    if (status === 404) {
      return new GitHubApiError(
        `GitHub returned 404. The repository may be private, missing, or unavailable (${url}).`,
        { status, kind: 'not-found' },
      );
    }

    return new GitHubApiError(
      `GitHub API request failed (HTTP ${status}): ${apiMessage}${status >= 500 ? ' Try again later.' : ''}`,
      { status, kind: 'http' },
    );
  }

  /**
   * Count items in a paginated list resource with a single request.
   * GitHub's rel="last" page number is the item count when per_page=1.
   *
   * @param {string} path Path without per_page.
   * @param {{ allow409?: boolean }} [options]
   */
  async countPages(path, { allow409 = false } = {}) {
    const separator = path.includes('?') ? '&' : '?';
    const { data, headers, status } = await this.get(
      `${path}${separator}per_page=1`,
      { allow409 },
    );
    if (status === 204 || status === 409) return 0;
    if (!Array.isArray(data)) {
      throw new GitHubApiError(
        'GitHub returned an unexpected response while counting a paginated list.',
        { kind: 'response' },
      );
    }
    const lastPage = parseLastPage(headers.get('link'));
    return lastPage ?? data.length;
  }

  /**
   * @param {string} query GitHub issue/PR search query.
   * @returns {Promise<number>}
   */
  async searchCount(query) {
    const { data } = await this.get(
      `/search/issues?q=${encodeURIComponent(query)}&per_page=1`,
    );
    if (!data || !Number.isFinite(data.total_count)) {
      throw new GitHubApiError('GitHub returned an unexpected search response.', { kind: 'response' });
    }
    return data.total_count;
  }
}
