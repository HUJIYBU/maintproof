import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { main } from '../src/cli.js';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const fixedNow = () => new Date('2026-12-21T12:00:00.000Z');

function json(data, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function linkHeader(lastPage) {
  return `<https://api.github.com/mock?per_page=1&page=2>; rel="next", <https://api.github.com/mock?per_page=1&page=${lastPage}>; rel="last"`;
}

function mockGitHub(options = {}) {
  const {
    contributorsLastPage = 3,
    contributorsTooLarge = false,
    issueTemplateEntries = [{ type: 'file', name: 'bug.yml' }],
  } = options;
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    const query = parsed.searchParams.get('q') || '';

    if (pathname === '/repos/acme/widget') {
      return json({
        full_name: 'acme/widget',
        html_url: 'https://github.com/acme/widget',
        description: 'A small, useful widget.',
        homepage: 'https://example.org/widget',
        language: 'JavaScript',
        topics: ['widget', 'cli'],
        private: false,
        visibility: 'public',
        stargazers_count: 120,
        forks_count: 15,
        subscribers_count: 8,
        open_issues_count: 4,
        created_at: '2023-01-01T00:00:00.000Z',
        pushed_at: '2026-12-18T00:00:00.000Z',
        default_branch: 'main',
        archived: false,
        fork: false,
        license: { spdx_id: 'MIT', name: 'MIT License' },
      });
    }
    if (pathname === '/repos/acme/widget/commits') {
      assert.equal(parsed.searchParams.get('per_page'), '1');
      assert.equal(parsed.searchParams.get('sha'), 'main');
      assert.equal(parsed.searchParams.get('since'), '2026-09-22T12:00:00.000Z');
      assert.equal(parsed.searchParams.get('until'), '2026-12-21T12:00:00.000Z');
      return json([{ sha: 'abc' }], { headers: { Link: linkHeader(12) } });
    }
    if (pathname === '/repos/acme/widget/contributors') {
      assert.equal(parsed.searchParams.get('anon'), '1');
      if (contributorsTooLarge) {
        return json(
          { message: 'The history or contributor list is too large to list contributors for this repository via the API.' },
          { status: 403 },
        );
      }
      return json([{ login: 'maintainer' }], { headers: { Link: linkHeader(contributorsLastPage) } });
    }
    if (pathname === '/search/issues') {
      const recentRange = '2026-09-22T12:00:00Z..2026-12-21T12:00:00Z';
      const annualRange = '2025-12-21T12:00:00Z..2026-12-21T12:00:00Z';
      if (query === `repo:acme/widget is:pr is:merged merged:${recentRange}`) {
        return json({ total_count: 3, items: [] });
      }
      if (query === `repo:acme/widget is:pr is:merged merged:${annualRange}`) {
        return json({ total_count: 21, items: [] });
      }
      if (query === `repo:acme/widget is:issue created:${recentRange}`) {
        return json({ total_count: 8, items: [] });
      }
      if (query === `repo:acme/widget is:issue is:closed closed:${recentRange}`) {
        return json({ total_count: 6, items: [] });
      }
      throw new Error(`Unexpected search query: ${query}`);
    }
    if (pathname === '/repos/acme/widget/releases') {
      assert.equal(parsed.searchParams.get('per_page'), '100');
      return json([
        {
          tag_name: 'v2.2.0',
          name: 'v2.2.0',
          published_at: '2026-12-22T00:00:00.000Z',
          html_url: 'https://github.com/acme/widget/releases/tag/v2.2.0',
          draft: false,
          prerelease: false,
        },
        {
          tag_name: 'v2.1.0',
          name: 'v2.1.0',
          published_at: '2026-11-02T00:00:00.000Z',
          html_url: 'https://github.com/acme/widget/releases/tag/v2.1.0',
          draft: false,
          prerelease: false,
        },
        {
          tag_name: 'v2.0.0',
          name: 'v2.0.0',
          published_at: '2025-11-01T00:00:00.000Z',
          html_url: 'https://github.com/acme/widget/releases/tag/v2.0.0',
          draft: false,
          prerelease: false,
        },
      ]);
    }
    if (pathname === '/repos/acme/widget/community/profile') {
      return json({
        health_percentage: 88,
        files: {
          readme: { name: 'README.md' },
          contributing: { name: 'CONTRIBUTING.md' },
          code_of_conduct: { name: 'Contributor Covenant' },
          pull_request_template: { name: 'PULL_REQUEST_TEMPLATE.md' },
          license: { name: 'MIT License' },
          issue_template: null,
        },
      });
    }
    if (pathname === '/repos/acme/widget/contents/.github/workflows') {
      return json([
        { type: 'file', name: 'ci.yml' },
        { type: 'file', name: 'release.yaml' },
        { type: 'dir', name: 'nested' },
      ]);
    }
    if (pathname === '/repos/acme/widget/contents/.github/ISSUE_TEMPLATE') {
      return json(issueTemplateEntries);
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  return { fetchImpl, requests };
}

function capture() {
  let stdout = '';
  let stderr = '';
  return {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    get output() {
      return stdout;
    },
    get error() {
      return stderr;
    },
  };
}

test('main runs the full pipeline with read-only requests and JSON output', async () => {
  const { fetchImpl, requests } = mockGitHub();
  const io = capture();

  const code = await main(['https://github.com/acme/widget', '--format', 'json'], {
    env: { GH_TOKEN: 'test-secret-token' },
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });

  assert.equal(code, 0);
  assert.equal(io.error, '');
  const report = JSON.parse(io.output);
  assert.equal(report.repository.fullName, 'acme/widget');
  assert.equal(report.repository.visibility, 'public');
  assert.equal(report.generatedAt, '2026-12-21T12:00:00.000Z');
  assert.equal(report.metrics.commitsRecent, 12);
  assert.equal(report.metrics.contributors, 3);
  assert.equal(report.metrics.mergedPullRequestsRecent, 3);
  assert.equal(report.metrics.mergedPullRequestsAnnual, 21);
  assert.equal(report.metrics.issuesOpenedRecent, 8);
  assert.equal(report.metrics.issuesClosedRecent, 6);
  assert.equal(report.metrics.releasesAnnual, 1);
  assert.equal(report.metrics.releasesChecked, 3);
  assert.equal(report.metrics.latestRelease.tagName, 'v2.1.0');
  assert.equal(report.community.issueTemplate, true, 'directory-based issue templates must count');
  assert.equal(report.community.workflowsCount, 2);
  assert.equal(report.assessment.publicChecks.supported, 3);
  assert.equal(io.output.includes('test-secret-token'), false);
  assert.equal(requests.every((request) => request.init.method === 'GET'), true);
  assert.equal(requests.every((request) => request.init.headers.Authorization === 'Bearer test-secret-token'), true);
  assert.equal(requests.length, 11);
});

test('main ignores a whitespace GITHUB_TOKEN and falls back to GH_TOKEN', async () => {
  const { fetchImpl, requests } = mockGitHub();
  const io = capture();
  const code = await main(['acme/widget', '--format', 'json'], {
    env: { GITHUB_TOKEN: '   \t', GH_TOKEN: '  fallback-token  ' },
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });
  assert.equal(code, 0);
  assert.equal(requests.length, 11);
  assert.equal(
    requests.every((request) => request.init.headers.Authorization === 'Bearer fallback-token'),
    true,
  );
  assert.equal(io.output.includes('fallback-token'), false);
});

test('main refuses a private repository before fetching other data', async () => {
  const io = capture();
  let calls = 0;
  const code = await main(['acme/private-widget', '--format', 'json'], {
    env: { GH_TOKEN: 'read-token' },
    fetchImpl: async () => {
      calls += 1;
      return json({
        full_name: 'acme/private-widget',
        private: true,
        visibility: 'private',
        html_url: 'https://github.com/acme/private-widget',
      });
    },
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });
  assert.equal(code, 1);
  assert.equal(calls, 1);
  assert.equal(io.output, '');
  assert.match(io.error, /only reports on public repositories/);
  assert.match(io.error, /private-widget is private/);
  assert.equal(io.error.includes('read-token'), false);
});

test('main keeps working when GitHub refuses the optional contributor list as too large', async () => {
  const { fetchImpl, requests } = mockGitHub({ contributorsTooLarge: true });
  const io = capture();
  const code = await main(['acme/widget', '--format', 'json'], {
    env: {},
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });
  assert.equal(code, 0);
  assert.equal(io.error, '');
  const report = JSON.parse(io.output);
  assert.equal(report.metrics.contributors, null);
  assert.equal(report.metrics.commitsRecent, 12);
  assert.equal(report.community.issueTemplate, true);
  const usage = report.assessment.signals.find((signal) => signal.id === 'usage-adoption');
  assert.match(usage.finding, /could not list contributors/);
  assert.equal(usage.evidence.find((item) => item.label === 'Contributors').value, 'Unavailable (GitHub could not list contributors)');
  assert.equal(requests.length, 11);
});

test('main counts contributor totals above 500 exactly when GitHub lists them', async () => {
  const { fetchImpl } = mockGitHub({ contributorsLastPage: 781 });
  const io = capture();
  const code = await main(['acme/widget', '--format', 'json'], {
    env: {},
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });
  assert.equal(code, 0);
  const report = JSON.parse(io.output);
  assert.equal(report.metrics.contributors, 781);
  const usage = report.assessment.signals.find((signal) => signal.id === 'usage-adoption');
  assert.match(usage.finding, /781 contributors/);
  assert.equal(usage.finding.includes('781+'), false);
});

test('main does not count a config-only ISSUE_TEMPLATE directory as an issue template', async () => {
  const { fetchImpl } = mockGitHub({
    issueTemplateEntries: [
      { type: 'file', name: 'config.yml' },
      { type: 'file', name: 'config.yaml' },
      { type: 'dir', name: 'nested' },
    ],
  });
  const io = capture();
  const code = await main(['acme/widget', '--format', 'json'], {
    env: {},
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });
  assert.equal(code, 0);
  const report = JSON.parse(io.output);
  assert.equal(report.community.issueTemplate, false);
  assert.match(report.nextSteps.join(' '), /issue template/);
});

test('main writes Markdown to a file with -o and leaves stdout empty', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'maintproof-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const outputPath = path.join(directory, 'brief.md');
  const { fetchImpl } = mockGitHub();
  const io = capture();

  const code = await main(['acme/widget', '--output', outputPath], {
    env: {},
    fetchImpl,
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  });

  assert.equal(code, 0);
  assert.equal(io.output, '');
  assert.match(io.error, /wrote Markdown brief/);
  const markdown = await readFile(outputPath, 'utf8');
  assert.match(markdown, /# MaintProof brief: acme\/widget/);
  assert.match(markdown, /3 of 3 public-data checks supported/);
  assert.match(markdown, /issue template yes/);
  assert.equal(markdown.includes('test-secret-token'), false);
});

test('main rejects unknown formats and missing repositories with exit code 2', async () => {
  const io = capture();
  let called = false;
  const context = {
    env: {},
    fetchImpl: async () => {
      called = true;
      return json({});
    },
    now: fixedNow,
    stdout: io.stdout,
    stderr: io.stderr,
  };

  assert.equal(await main(['acme/widget', '--format', 'yaml'], context), 2);
  assert.match(io.error, /unsupported format/);
  assert.equal(called, false);

  const missing = capture();
  assert.equal(await main([], { ...context, stdout: missing.stdout, stderr: missing.stderr }), 2);
  assert.match(missing.error, /provide exactly one public GitHub repository/);

  const invalid = capture();
  assert.equal(
    await main(['https://gitlab.com/acme/widget'], { ...context, stdout: invalid.stdout, stderr: invalid.stderr }),
    2,
  );
  assert.match(invalid.error, /Only github\.com/);
});

test('main maps repository 404 and rate-limit responses to actionable exit code 1', async () => {
  const notFound = capture();
  const code404 = await main(['acme/private'], {
    env: {},
    fetchImpl: async () => json({ message: 'Not Found' }, { status: 404 }),
    now: fixedNow,
    stdout: notFound.stdout,
    stderr: notFound.stderr,
  });
  assert.equal(code404, 1);
  assert.match(notFound.error, /404/);
  assert.equal(notFound.output, '');

  const limited = capture();
  const code403 = await main(['acme/widget'], {
    env: {},
    fetchImpl: async () =>
      json(
        { message: 'API rate limit exceeded' },
        {
          status: 403,
          headers: {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': '1797850000',
            'x-ratelimit-resource': 'core',
          },
        },
      ),
    now: fixedNow,
    stdout: limited.stdout,
    stderr: limited.stderr,
  });
  assert.equal(code403, 1);
  assert.match(limited.error, /rate limit reached/);
  assert.match(limited.error, /GITHUB_TOKEN/);
});

test('the executable wrapper exits cleanly for --version and --help', () => {
  const version = spawnSync(process.execPath, ['bin/maintproof.js', '--version'], {
    cwd: projectRoot,
    stdio: 'ignore',
  });
  assert.equal(version.status, 0);

  const help = spawnSync(process.execPath, ['bin/maintproof.js', '--help'], {
    cwd: projectRoot,
    stdio: 'ignore',
  });
  assert.equal(help.status, 0);
});
