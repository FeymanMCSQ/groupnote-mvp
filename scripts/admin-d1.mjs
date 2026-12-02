import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export function validD1Target(mode, extra) {
  return (mode === '--remote' || mode === '--local') &&
    (!extra.length || (mode === '--local' && extra.length === 1 && /^--persist-to=.+$/.test(extra[0])));
}

export function runAdminQuery(sql, mode, extra) {
  const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  const output = execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'groupnote-db', mode, '--json', ...extra, `--command=${sql}`], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    env: {...process.env, WRANGLER_SEND_METRICS: 'false'}
  });
  const [result] = JSON.parse(output);
  if (!result?.success) throw new Error('D1 did not confirm the result.');
  return result;
}
