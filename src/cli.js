import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { collectRepository, RepositoryVisibilityError } from './collect.js';
import { VERSION } from './constants.js';
import { GitHubApiError, GitHubClient } from './github.js';
import { renderMarkdown } from './render-markdown.js';
import { buildReport } from './report.js';
import { parseRepository, RepositoryInputError } from './repository.js';

const HELP = `MaintProof v${VERSION} — evidence-backed maintainer briefs

Usage:
  maintproof <owner/repo | GitHub URL> [options]

Options:
  -f, --format <markdown|json>  Output format (default: markdown)
  -o, --output <file>            Write to a file instead of stdout
  -h, --help                     Show this help
  -v, --version                  Show version

Environment:
  GITHUB_TOKEN or GH_TOKEN       Optional token for higher API rate limits
  GITHUB_API_URL                 Optional GitHub REST API base URL

Examples:
  maintproof pallets/click
  maintproof https://github.com/pallets/click --format json -o brief.json
  GITHUB_TOKEN=... maintproof owner/repo --output brief.md

MaintProof only performs read-only GET requests to the public GitHub API.
It never submits an application or modifies a repository.
`;

const OPTIONS = {
  format: { type: 'string', short: 'f' },
  output: { type: 'string', short: 'o' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

/**
 * Run the CLI without terminating the process, so it can be tested and embedded.
 *
 * @param {string[]} argv Arguments after the executable and script name.
 * @param {{ env?: Record<string, string | undefined>, fetchImpl?: typeof fetch, now?: () => Date, stdout?: (text: string) => void, stderr?: (text: string) => void }} [context]
 * @returns {Promise<number>} Process exit code.
 */
export async function main(argv = process.argv.slice(2), context = {}) {
  const {
    env = process.env,
    fetchImpl = globalThis.fetch,
    now = () => new Date(),
    stdout = (text) => process.stdout.write(text),
    stderr = (text) => process.stderr.write(text),
  } = context;

  let parsedArgs;
  try {
    parsedArgs = parseArgs({
      args: argv,
      options: OPTIONS,
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    stderr(`maintproof: ${error.message}\nRun "maintproof --help" for usage.\n`);
    return 2;
  }

  const { values, positionals } = parsedArgs;
  if (values.help) {
    stdout(HELP);
    return 0;
  }
  if (values.version) {
    stdout(`${VERSION}\n`);
    return 0;
  }
  if (positionals.length !== 1) {
    stderr('maintproof: provide exactly one public GitHub repository (owner/repo or URL).\nRun "maintproof --help" for usage.\n');
    return 2;
  }

  const format = (values.format || 'markdown').toLowerCase();
  if (!['markdown', 'md', 'json'].includes(format)) {
    stderr(`maintproof: unsupported format "${values.format}". Use "markdown" or "json".\n`);
    return 2;
  }

  let repositoryInput;
  try {
    repositoryInput = parseRepository(positionals[0]);
  } catch (error) {
    if (error instanceof RepositoryInputError) {
      stderr(`maintproof: ${error.message}\n`);
      return 2;
    }
    throw error;
  }

  const token = [env.GITHUB_TOKEN, env.GH_TOKEN]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .find(Boolean);
  const client = new GitHubClient({
    token,
    apiBase: env.GITHUB_API_URL || 'https://api.github.com',
    fetchImpl,
  });

  try {
    const asOf = now();
    if (!(asOf instanceof Date) || Number.isNaN(asOf.getTime())) {
      throw new Error('The current clock did not return a valid date.');
    }
    const snapshot = await collectRepository(client, {
      owner: repositoryInput.owner,
      repo: repositoryInput.repo,
      fullName: repositoryInput.fullName,
      asOf,
    });
    const report = buildReport(snapshot);
    const output = format === 'json'
      ? `${JSON.stringify(report, null, 2)}\n`
      : renderMarkdown(report);

    if (values.output) {
      await writeFile(values.output, output, 'utf8');
      stderr(`maintproof: wrote ${format === 'json' ? 'JSON' : 'Markdown'} brief to ${values.output}\n`);
    } else {
      stdout(output);
    }
    return 0;
  } catch (error) {
    if (error instanceof GitHubApiError || error instanceof RepositoryVisibilityError) {
      stderr(`maintproof: ${error.message}\n`);
      if (error instanceof GitHubApiError && error.kind === 'rate-limit') {
        stderr('maintproof: use a read-only GITHUB_TOKEN/GH_TOKEN for higher limits; never paste a token into a report or issue.\n');
      }
      return 1;
    }
    stderr(`maintproof: ${error?.message || String(error)}\n`);
    return 1;
  }
}
