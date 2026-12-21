import assert from 'node:assert/strict';
import test from 'node:test';

import { GitHubApiError, GitHubClient, hasNextPage, parseLastPage } from '../src/github.js';

test('parseLastPage handles GitHub Link headers', () => {
  const link =
    '<https://api.github.com/repositories/1/contributors?anon=1&per_page=1&page=2>; rel="next", ' +
    '<https://api.github.com/repositories/1/contributors?anon=1&per_page=1&page=42>; rel="last"';
  assert.equal(parseLastPage(link), 42);
  assert.equal(parseLastPage(null), null);
  assert.equal(parseLastPage('<https://api.github.com/x?page=3>; rel="next"'), null);
  assert.equal(parseLastPage('not a link header'), null);
});

test('hasNextPage detects rel=next without treating rel=last as next', () => {
  assert.equal(
    hasNextPage('<https://api.github.com/repos/x/releases?page=2>; rel="next", <https://api.github.com/repos/x/releases?page=9>; rel="last"'),
    true,
  );
  assert.equal(hasNextPage('<https://api.github.com/repos/x/releases?page=1>; rel="last"'), false);
  assert.equal(hasNextPage(null), false);
});

test('get performs a read-only GET with expected headers and bearer token', async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, init };
    return new Response(JSON.stringify({ full_name: 'acme/widget' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const client = new GitHubClient({ token: 'secret-token', fetchImpl });
  const result = await client.get('repos/acme/widget');

  assert.deepEqual(result.data, { full_name: 'acme/widget' });
  assert.equal(seen.url, 'https://api.github.com/repos/acme/widget');
  assert.equal(seen.init.method, 'GET');
  assert.equal(seen.init.headers.Authorization, 'Bearer secret-token');
  assert.equal(seen.init.headers.Accept, 'application/vnd.github+json');
  assert.equal(seen.init.headers['X-GitHub-Api-Version'], '2022-11-28');
  assert.match(seen.init.headers['User-Agent'], /^maintproof\//);
});

test('get omits Authorization when no token is configured', async () => {
  let headers;
  const client = new GitHubClient({
    fetchImpl: async (_url, init) => {
      headers = init.headers;
      return new Response('{}', { status: 200 });
    },
  });
  await client.get('/repos/acme/widget');
  assert.equal('Authorization' in headers, false);
});

test('countPages reads the last page when per_page=1', async () => {
  let requestedUrl;
  const client = new GitHubClient({
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response(JSON.stringify([{ login: 'maintainer' }]), {
        status: 200,
        headers: {
          Link:
            '<https://api.github.com/repos/acme/widget/contributors?per_page=1&page=2>; rel="next", ' +
            '<https://api.github.com/repos/acme/widget/contributors?per_page=1&page=42>; rel="last"',
        },
      });
    },
  });
  assert.equal(await client.countPages('/repos/acme/widget/contributors?anon=1'), 42);
  assert.match(requestedUrl, /contributors\?anon=1&per_page=1$/);
});

test('countPages handles no Link header, 204, and 409', async () => {
  let response;
  const client = new GitHubClient({ fetchImpl: async () => response });

  response = new Response('[]', { status: 200 });
  assert.equal(await client.countPages('/empty'), 0);

  response = new Response(null, { status: 204 });
  assert.equal(await client.countPages('/empty/contributors'), 0);

  const allowed409 = new GitHubClient({
    fetchImpl: async () => new Response('{"message":"Git Repository is empty."}', { status: 409 }),
  });
  assert.equal(await client.countPages('/repos/acme/empty/commits', { allow409: true }), 0);
});

test('searchCount encodes the query and returns total_count', async () => {
  let requestedUrl;
  const client = new GitHubClient({
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response(JSON.stringify({ total_count: 7, items: [] }), { status: 200 });
    },
  });
  assert.equal(await client.searchCount('repo:acme/widget is:pr is:merged merged:>=2026-09-22'), 7);
  const url = new URL(requestedUrl);
  assert.equal(url.pathname, '/search/issues');
  assert.equal(url.searchParams.get('q'), 'repo:acme/widget is:pr is:merged merged:>=2026-09-22');
});

test('rejects non-JSON success bodies instead of treating them as empty data', async () => {
  const client = new GitHubClient({
    fetchImpl: async () => new Response('<html>gateway hiccup</html>', { status: 200 }),
  });
  await assert.rejects(() => client.get('/repos/acme/widget'), {
    kind: 'response',
    status: 200,
  });
});

test('countPages rejects an unexpected non-list success body', async () => {
  const client = new GitHubClient({
    fetchImpl: async () => new Response(JSON.stringify({ message: 'not a list' }), { status: 200 }),
  });
  await assert.rejects(() => client.countPages('/repos/acme/widget/commits'), {
    kind: 'response',
  });
});

test('rate limit errors explain reset and token advice without leaking a token', async () => {
  const resetEpoch = 1797850000;
  const fetchImpl = async () =>
    new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
      status: 403,
      headers: {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(resetEpoch),
        'x-ratelimit-resource': 'search',
      },
    });
  const client = new GitHubClient({ fetchImpl });
  await assert.rejects(
    () => client.searchCount('anything'),
    (error) => {
      assert.ok(error instanceof GitHubApiError);
      assert.equal(error.kind, 'rate-limit');
      assert.equal(error.status, 403);
      assert.equal(error.resetAt.getTime(), resetEpoch * 1000);
      assert.match(error.message, /search API has a separate, lower limit/);
      assert.match(error.message, /GITHUB_TOKEN/);
      return true;
    },
  );
});

test('429 and secondary limits use Retry-After instead of a stale primary reset', async () => {
  const before = Date.now();
  const fetchImpl = async () =>
    new Response(JSON.stringify({ message: 'You have exceeded a secondary rate limit' }), {
      status: 403,
      headers: {
        'retry-after': '30',
        'x-ratelimit-remaining': '4999',
        'x-ratelimit-reset': '1999999999',
      },
    });
  const client = new GitHubClient({ fetchImpl, token: 'secret' });
  await assert.rejects(
    () => client.get('/repos/acme/widget'),
    (error) => {
      assert.equal(error.kind, 'rate-limit');
      assert.equal(error.status, 403);
      assert.ok(error.resetAt.getTime() >= before + 29_000);
      assert.ok(error.resetAt.getTime() <= Date.now() + 31_000);
      assert.match(error.message, /Wait for that time before retrying/);
      assert.equal(error.message.includes('secret'), false);
      return true;
    },
  );

  const tooManyRequests = new GitHubClient({
    token: 'secret',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Too many requests' }), {
        status: 429,
        headers: { 'retry-after': '60' },
      }),
  });
  await assert.rejects(
    () => tooManyRequests.get('/repos/acme/widget'),
    (error) => {
      assert.equal(error.kind, 'rate-limit');
      assert.equal(error.status, 429);
      assert.ok(error.resetAt instanceof Date);
      return true;
    },
  );

  const noTiming = new GitHubClient({
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'slow down' }), {
        status: 429,
        headers: {},
      }),
  });
  await assert.rejects(
    () => noTiming.get('/x'),
    (error) => {
      assert.equal(error.kind, 'rate-limit');
      assert.equal(error.resetAt, null);
      assert.match(error.message, /no reset time was provided/);
      return true;
    },
  );
});

test('maps 404, 401, unexpected statuses, and network failures', async () => {
  const notFound = new GitHubClient({
    fetchImpl: async () => new Response('{"message":"Not Found"}', { status: 404 }),
  });
  await assert.rejects(() => notFound.get('/repos/acme/private'), { kind: 'not-found', status: 404 });
  assert.equal((await notFound.get('/optional', { allow404: true })).data, null);

  const unauthorized = new GitHubClient({
    fetchImpl: async () => new Response('{}', { status: 401 }),
  });
  await assert.rejects(() => unauthorized.get('/x'), { kind: 'auth', status: 401 });

  const serverError = new GitHubClient({
    fetchImpl: async () => new Response('{"message":"Server exploded"}', { status: 500 }),
  });
  await assert.rejects(
    () => serverError.get('/x'),
    (error) => error.kind === 'http' && /Server exploded/.test(error.message),
  );

  const offline = new GitHubClient({
    fetchImpl: async () => {
      throw new TypeError('fetch failed', { cause: new Error('offline') });
    },
  });
  await assert.rejects(
    () => offline.get('/x'),
    (error) => error.kind === 'network' && /offline/.test(error.message),
  );
});
