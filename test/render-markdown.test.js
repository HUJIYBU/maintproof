import assert from 'node:assert/strict';
import test from 'node:test';

import { renderMarkdown } from '../src/render-markdown.js';
import { buildReport } from '../src/report.js';
import { makeSnapshot } from '../test-support/fixtures.js';

test('renders the core sections and official links', () => {
  const markdown = renderMarkdown(buildReport(makeSnapshot()));
  for (const heading of [
    '# MaintProof brief: acme/widget',
    '## Program context',
    '## Evidence checklist',
    '## Public record',
    '### Activity: last 90 days (since 2026-09-22T12:00:00Z)',
    '### Annual maintenance: last 365 days (since 2025-12-21T12:00:00Z)',
    '## Short evidence summary (edit before reuse)',
    '## Gaps and next steps',
    '## What public data cannot establish',
    '## Method, sources, and limits',
  ]) {
    assert.ok(markdown.includes(heading), `missing heading: ${heading}`);
  }
  assert.ok(markdown.includes('https://developers.openai.com/community/codex-for-oss'));
  assert.ok(markdown.includes('https://openai.com/form/codex-for-oss/'));
  assert.match(markdown, /not\*\* an OpenAI eligibility decision/);
  assert.match(markdown, /\[primary\/core\] maintainer/);
  assert.match(markdown, /335|characters/);
  assert.match(markdown, /Independent, read-only brief/);
});

test('escapes untrusted repository metadata in inline and table output', () => {
  const report = buildReport(
    makeSnapshot({
      repository: {
        description: 'Bad | *bold* <script>alert(1)</script>',
        homepage: 'https://example.org/a|b',
        topics: ['x|y', '*topic*'],
      },
      releases: {
        latest: {
          tagName: 'v1.0_*bad*|x',
          name: 'v1.0_*bad*|x',
          publishedAt: '2026-12-01T00:00:00.000Z',
          url: 'https://github.com/acme/widget/releases/tag/v1.0',
          prerelease: false,
        },
      },
    }),
  );
  const markdown = renderMarkdown(report);
  assert.equal(markdown.includes('<script>'), false);
  assert.ok(markdown.includes('\\*bold\\*'));
  assert.ok(markdown.includes('\\<script\\>'));
  // Table rows must keep exactly three unescaped separators for the three columns.
  const checklistRow = markdown.split('\n').find((line) => line.startsWith('| Meaningful usage'));
  assert.ok(checklistRow);
  assert.equal(checklistRow.replace(/\\\|/g, '').split('|').length - 2, 3);
});

test('normalizes CR, CRLF, and LF in untrusted metadata and cannot open a new block', () => {
  const report = buildReport(
    makeSnapshot({
      repository: {
        description: 'safe\r=== title\r\n# heading\n- injected',
      },
    }),
  );
  const markdown = renderMarkdown(report);
  const descriptionLine = markdown.split('\n').find((line) => line.includes('safe'));
  assert.ok(descriptionLine);
  assert.ok(descriptionLine.startsWith('> **Repository:**'));
  assert.ok(descriptionLine.includes('safe === title \\# heading - injected'));
  assert.equal(markdown.includes('\n==='), false);
  assert.equal(markdown.includes('\n# heading'), false);
});

test('shows release truncation and unavailable last-push honestly', () => {
  const report = buildReport(
    makeSnapshot({
      repository: { pushedAt: null },
      releases: {
        publishedAnnual: 500,
        truncated: true,
        stableAnnual: 450,
        checkedCount: 1000,
      },
    }),
  );
  const markdown = renderMarkdown(report);
  assert.match(markdown, /500\+ \(450\+ stable\)/);
  assert.match(markdown, /\*\*Newest checked release:\*\*/);
  assert.match(markdown, /\*\*Newest checked stable release:\*\*/);
  assert.match(markdown, /truncated after checking 1000 published releases/);
  assert.equal(markdown.includes('**Latest release:**'), false);
  assert.match(markdown, /Days since last push:\*\* unavailable/);
});

test('renders unavailable contributor counts without inventing a number', () => {
  const markdown = renderMarkdown(
    buildReport(
      makeSnapshot({
        contributors: {
          count: null,
          available: false,
          reason: 'GitHub could not list contributors because the repository history is too large.',
        },
      }),
    ),
  );
  assert.match(markdown, /\| 120 \| 15 \| 8 \| unavailable \|/);
  assert.match(markdown, /shown as "unavailable", never estimated/);
  assert.equal(markdown.includes('caps this figure at 500'), false);
});
