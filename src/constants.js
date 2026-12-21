import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

export const VERSION = packageJson.version;
export const USER_AGENT = `maintproof/${VERSION}`;
export const PROGRAM_URL = 'https://developers.openai.com/community/codex-for-oss';
export const APPLICATION_URL = 'https://openai.com/form/codex-for-oss/';
export const REPOSITORY_URL = packageJson.repository?.url
  ? packageJson.repository.url.replace(/^git\+/, '').replace(/\.git$/, '')
  : 'https://github.com/maintproof/maintproof';
