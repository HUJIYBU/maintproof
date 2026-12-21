import assert from 'node:assert/strict';
import test from 'node:test';

import { parseRepository, RepositoryInputError } from '../src/repository.js';

test('parses owner/repo shorthand', () => {
  assert.deepEqual(parseRepository('acme/widget'), {
    owner: 'acme',
    repo: 'widget',
    fullName: 'acme/widget',
    url: 'https://github.com/acme/widget',
  });
});

test('parses https, www, trailing slash, .git, query, and fragment forms', () => {
  for (const input of [
    'https://github.com/acme/widget',
    'https://github.com/acme/widget/',
    'https://github.com/acme/widget.git',
    'https://www.github.com/acme/widget?tab=readme-ov-file#usage',
    'http://github.com/acme/widget',
    'git@github.com:acme/widget.git',
    'acme/widget.git',
    '  acme/widget/  ',
  ]) {
    const parsed = parseRepository(input);
    assert.equal(parsed.fullName, 'acme/widget', input);
    assert.equal(parsed.url, 'https://github.com/acme/widget', input);
  }
});

test('preserves dots, underscores, and hyphens in names', () => {
  const parsed = parseRepository('my-org/my.repo_name-2');
  assert.equal(parsed.fullName, 'my-org/my.repo_name-2');
});

test('rejects non-GitHub hosts', () => {
  assert.throws(
    () => parseRepository('https://gitlab.com/acme/widget'),
    (error) => error instanceof RepositoryInputError && /Only github\.com/.test(error.message),
  );
});

test('rejects nested repository paths and malformed shorthand', () => {
  for (const input of ['acme/widget/issues', 'https://github.com/acme/widget/pulls', 'just-a-name', 'a/b/c', '', '   ']) {
    assert.throws(() => parseRepository(input), RepositoryInputError, input);
  }
});

test('rejects credentials in a repository URL', () => {
  assert.throws(
    () => parseRepository('https://user:secret@github.com/acme/widget'),
    /Do not put credentials/,
  );
});

test('rejects invalid owner and traversal-like repository names', () => {
  for (const input of ['-acme/widget', 'acme-', 'acme/..', 'acme/.', 'acme/widget name']) {
    assert.throws(() => parseRepository(input), RepositoryInputError, input);
  }
});
