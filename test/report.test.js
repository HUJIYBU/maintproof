import assert from 'node:assert/strict';
import test from 'node:test';

import { buildReport } from '../src/report.js';
import { makeSnapshot } from '../test-support/fixtures.js';

test('builds a supported, honest report from a healthy snapshot', () => {
  const report = buildReport(makeSnapshot());

  assert.equal(report.schemaVersion, 1);
  assert.equal(report.generatedAt, '2026-12-21T12:00:00.000Z');
  assert.equal(report.metrics.daysSinceLastPush, 3);
  assert.deepEqual(report.assessment.publicChecks, {
    supported: 3,
    partial: 0,
    limited: 0,
    total: 3,
  });
  assert.equal(report.assessment.applicantInputItems, 3);
  assert.equal(
    report.assessment.summary,
    '3 of 3 public-data checks supported; 3 items need applicant evidence.',
  );
  assert.equal(report.assessment.signals.length, 6);
  assert.equal(report.assessment.signals.filter((s) => s.status === 'applicant-input').length, 3);
  assert.equal(report.program.url, 'https://developers.openai.com/community/codex-for-oss');
  assert.equal(report.program.applicationUrl, 'https://openai.com/form/codex-for-oss/');
  assert.match(report.program.independenceNotice, /not affiliated/i);
  assert.equal(report.metrics.releasesAnnual, 4);
  assert.equal(report.metrics.stableReleasesAnnual, 3);
  assert.equal(report.draftSummary.characterCount, [...report.draftSummary.text].length);
  assert.equal(report.draftSummary.characterCount <= 500, true);
  assert.equal(report.draftSummary.containsPlaceholders, true);
});

test('does not convert thin public evidence into a positive assessment', () => {
  const report = buildReport(
    makeSnapshot({
      repository: {
        archived: true,
        fork: true,
        license: null,
        pushedAt: '2024-01-01T00:00:00.000Z',
      },
      activity: {
        commitsRecent: 0,
        mergedPullRequestsRecent: 0,
        mergedPullRequestsAnnual: 0,
        issuesOpenedRecent: 0,
        issuesClosedRecent: 0,
      },
      releases: { publishedAnnual: 0, stableAnnual: 0, latest: null, latestStable: null },
      contributors: { count: 0, available: true, reason: null },
      community: {
        healthPercentage: 10,
        readme: false,
        contributing: false,
        codeOfConduct: false,
        issueTemplate: false,
        pullRequestTemplate: false,
        workflowsCount: 0,
      },
    }),
  );

  assert.deepEqual(report.assessment.publicChecks, {
    supported: 0,
    partial: 0,
    limited: 3,
    total: 3,
  });
  assert.equal(
    report.assessment.summary,
    '0 of 3 public-data checks supported; 3 limited; 3 items need applicant evidence.',
  );
  assert.equal(report.assessment.signals.find((s) => s.id === 'open-source').status, 'limited');
  const steps = report.nextSteps.join('\n');
  assert.match(steps, /archived/);
  assert.match(steps, /fork/);
  assert.match(steps, /license/);
  assert.match(steps, /No default-branch commits/);
  assert.match(steps, /No merged pull requests/);
  assert.match(steps, /No GitHub Releases/);
  assert.match(steps, /workflow/);
  assert.match(steps, /verifiable adoption/);
});

test('downgrades a fork, missing license, stale push, and thin workflow to partial/limited', () => {
  const fork = buildReport(makeSnapshot({ repository: { fork: true } }));
  const forkCheck = fork.assessment.signals.find((s) => s.id === 'open-source');
  assert.equal(forkCheck.status, 'partial');
  assert.match(forkCheck.finding, /fork/);

  const unlicensed = buildReport(makeSnapshot({ repository: { license: null } }));
  assert.equal(unlicensed.assessment.signals.find((s) => s.id === 'open-source').status, 'partial');
  assert.match(unlicensed.nextSteps.join(' '), /Add a recognized open-source license/);

  const stale = buildReport(
    makeSnapshot({ repository: { pushedAt: '2026-05-01T00:00:00.000Z' } }),
  );
  assert.equal(stale.assessment.signals.find((s) => s.id === 'recent-activity').status, 'partial');
  assert.match(stale.nextSteps.join(' '), /last push was/);

  const thin = buildReport(
    makeSnapshot({
      activity: { mergedPullRequestsAnnual: 1, issuesClosedRecent: 0 },
      releases: { publishedAnnual: 0, stableAnnual: 0, latest: null, latestStable: null },
    }),
  );
  assert.equal(
    thin.assessment.signals.find((s) => s.id === 'maintenance-workflow').status,
    'partial',
  );
  assert.match(thin.nextSteps.join(' '), /No GitHub Releases/);
  assert.match(thin.nextSteps.join(' '), /none were closed/);
});

test('does not call a NOASSERTION license recognized', () => {
  const report = buildReport(
    makeSnapshot({ repository: { license: { spdxId: 'NOASSERTION', name: 'Other' } } }),
  );
  const check = report.assessment.signals.find((s) => s.id === 'open-source');
  assert.equal(check.status, 'partial');
  assert.match(check.finding, /did not identify a standard/);
  assert.equal(report.draftSummary.text.includes('NOASSERTION-licensed'), false);
});

test('keeps large contributor counts exact and handles unavailable counts honestly', () => {
  const report = buildReport(
    makeSnapshot({
      contributors: { count: 781, available: true, reason: null },
      repository: { stars: 1_234_567, forks: 12_345 },
    }),
  );
  const signal = report.assessment.signals.find((s) => s.id === 'usage-adoption');
  assert.match(signal.finding, /781 contributors/);
  assert.match(signal.finding, /1,234,567 stars/);
  assert.equal(report.metrics.contributors, 781);

  const unavailable = buildReport(
    makeSnapshot({
      contributors: {
        count: null,
        available: false,
        reason: 'GitHub could not list contributors because the repository history is too large.',
      },
    }),
  );
  const unavailableSignal = unavailable.assessment.signals.find((s) => s.id === 'usage-adoption');
  assert.equal(unavailable.metrics.contributors, null);
  assert.match(unavailableSignal.finding, /120 stars and 15 forks/);
  assert.match(unavailableSignal.finding, /could not list contributors/);
  assert.equal(
    unavailableSignal.evidence.find((item) => item.label === 'Contributors').value,
    'Unavailable (GitHub could not list contributors)',
  );
  assert.equal(unavailable.draftSummary.text.includes('contributors'), false);
  assert.match(unavailable.draftSummary.text, /120 stars and 15 forks/);
});

test('keeps the draft under 500 characters even for very long repository names', () => {
  const owner = 'a'.repeat(39);
  const repo = 'r'.repeat(100);
  const report = buildReport(
    makeSnapshot({
      repository: {
        fullName: `${owner}/${repo}`,
        stars: 9_999_999,
        forks: 9_999_999,
        license: { spdxId: 'MIT', name: 'MIT License' },
      },
      contributors: { count: 999_999, available: true, reason: null },
      activity: {
        commitsRecent: 9_999_999,
        mergedPullRequestsRecent: 9_999_999,
        mergedPullRequestsAnnual: 9_999_999,
        issuesClosedRecent: 9_999_999,
      },
      releases: { publishedAnnual: 9_999_999 },
    }),
  );
  assert.ok(report.draftSummary.characterCount <= 500);
  assert.equal(report.draftSummary.characterCount, [...report.draftSummary.text].length);
  assert.match(report.draftSummary.text, /\[Add one verified use case or dependency, with a link\.\]/);
});

test('omits a truncated release count from the draft summary and keeps lower-bound flags', () => {
  const report = buildReport(
    makeSnapshot({
      releases: {
        publishedAnnual: 500,
        stableAnnual: 57,
        truncated: true,
        checkedCount: 1000,
      },
    }),
  );
  assert.equal(report.metrics.releasesTruncated, true);
  assert.equal(report.metrics.releasesChecked, 1000);
  assert.equal(report.draftSummary.text.includes('published'), false);
  assert.equal(report.draftSummary.text.includes('1000 releases'), false);
  const workflow = report.assessment.signals.find((signal) => signal.id === 'maintenance-workflow');
  assert.match(workflow.finding, /release list truncated after 1,000 published entries \(500\+ in 365 days among checked\)/);
  assert.equal(
    workflow.evidence.find((item) => item.label === 'GitHub Releases in last 365 days').value,
    '500+ (lower bound)',
  );
  assert.doesNotMatch(workflow.finding, /; 500 GitHub releases/);
  assert.match(report.nextSteps.join(' '), /Confirm your primary or core maintainer role/);
});

test('treats releases in a truncated list as unknown rather than as a confirmed zero', () => {
  const report = buildReport(
    makeSnapshot({
      activity: {
        mergedPullRequestsRecent: 0,
        mergedPullRequestsAnnual: 0,
        issuesOpenedRecent: 0,
        issuesClosedRecent: 0,
      },
      releases: {
        publishedAnnual: 0,
        stableAnnual: 0,
        latest: null,
        latestStable: null,
        truncated: true,
        checkedCount: 1000,
      },
    }),
  );
  const workflow = report.assessment.signals.find((signal) => signal.id === 'maintenance-workflow');
  assert.equal(workflow.status, 'partial');
  assert.match(workflow.finding, /0\+ in 365 days among checked/);
  assert.match(report.nextSteps.join(' '), /truncated before any releases from the last 12 months were counted/);
  assert.equal(report.nextSteps.join(' ').includes('No GitHub Releases were found'), false);
});

test('uses singular wording when counts are exactly one', () => {
  const report = buildReport(
    makeSnapshot({
      repository: { stars: 1, forks: 1 },
      contributors: { count: 1, available: true, reason: null },
      activity: {
        commitsRecent: 1,
        mergedPullRequestsRecent: 1,
        issuesClosedRecent: 1,
        issuesOpenedRecent: 1,
      },
      releases: { publishedAnnual: 1, stableAnnual: 1 },
    }),
  );
  const usage = report.assessment.signals.find((signal) => signal.id === 'usage-adoption');
  assert.match(usage.finding, /1 star, 1 fork, and 1 contributor are public context/);
  assert.match(report.draftSummary.text, /it has 1 star, 1 fork, and 1 contributor\./);
  assert.match(report.draftSummary.text, /1 commit, 1 merged PR, and 1 issue closed\./);
  assert.match(report.draftSummary.text, /We published 1 release in the last 12 months\./);
});

test('reports zero issue activity without inventing missing issue closures', () => {
  const report = buildReport(
    makeSnapshot({
      activity: { issuesOpenedRecent: 0, issuesClosedRecent: 0 },
      releases: { publishedAnnual: 0, stableAnnual: 0, latest: null, latestStable: null },
    }),
  );
  assert.match(report.nextSteps.join(' '), /No issue activity/);
  assert.equal(report.metrics.latestRelease, null);
});
