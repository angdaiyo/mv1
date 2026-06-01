import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const scriptPath = resolve(dirname(fileURLToPath(import.meta.url)), 'make-admin-seed.mjs');

function runScript(args) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: 'utf8',
    windowsHide: true,
  });

  return {
    stdout: result.stdout?.toString() ?? '',
    stderr: result.stderr?.toString() ?? '',
    status: result.status ?? 1,
  };
}

describe('make-admin-seed', () => {
  it('generates a random password when only username is provided', () => {
    const result = runScript(['admin']);

    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(
      /^INSERT INTO admin_users \(username, password_hash, created_at\) VALUES \('admin', 'pbkdf2-sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+', '.+'\);\r?\n$/,
    );
    expect(result.stderr).toMatch(/Generated admin credentials/);
    expect(result.stderr).toMatch(/Username: admin/);
    expect(result.stderr).toMatch(/Password: [A-Za-z0-9_-]{32,}/);
  });

  it('uses an explicit password without printing it', () => {
    const result = runScript(['admin', 'known-password']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("VALUES ('admin', 'pbkdf2-sha256$100000$");
    expect(result.stderr).not.toContain('known-password');
  });
});
