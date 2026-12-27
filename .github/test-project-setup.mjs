// Exercise only the public installer in a clean home and checkout per case.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const installer = resolve('bin/knowz-mcp.mjs');
for (const platform of ['claude', 'codex', 'gemini', 'all']) {
  test(platform + ' offers optional project setup without installing hooks', (t) => {
    const base = mkdtempSync(join(tmpdir(), 'knowz install '));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const home = join(base, 'home');
    const project = join(base, 'checkout');
    mkdirSync(home);
    mkdirSync(project);
    const rules = join(project, 'AGENTS.md');
    writeFileSync(rules, 'Keep existing rules\n');
    function run(...args) {
      const child = spawnSync(process.execPath, [installer, ...args, '--target', project, '--force'], {
        cwd: project, input: '3\n', encoding: 'utf8', timeout: 20000,
        env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH, XDG_CONFIG_HOME: join(home, '.config') },
      });
      assert.equal(child.status, 0, child.stdout + child.stderr);
      assert.equal(readFileSync(rules, 'utf8'), 'Keep existing rules\n');
      for (const path of ['.codex/hooks.json', '.agents/hooks.json', '.cursor/hooks.json', '.knowz/repo.json']) {
        assert.equal(existsSync(join(project, path)), false, path);
      }
      for (const path of ['.claude/settings.json', '.gemini/settings.json']) {
        const settings = join(project, path);
        if (existsSync(settings)) assert.equal(JSON.parse(readFileSync(settings, 'utf8')).hooks, undefined);
      }
      return child.stdout;
    }
    const message = run('install', '--platforms', platform);
    assert.match(message, /knowz repo agents doctor/);
    assert.match(message, /knowz hybrid status/);
    assert.match(message, /knowz search "retry policy" --explain/);
    assert.match(message, /plaintext SQLite/);
    assert.equal(existsSync(join(home, '.knowz', 'hybrid-v1')), false);
    const skill = platform === 'claude' ? '.claude/skills/knowz/SKILL.md' : '.agents/skills/knowz-setup/SKILL.md';
    assert.match(readFileSync(join(project, skill), 'utf8'), /knowz repo agents verify/);
    if (platform === 'gemini' || platform === 'all') {
      assert.match(message, /\/knowz:setup/);
      assert.match(readFileSync(join(project, '.gemini/commands/knowz/setup.toml'), 'utf8'), /knowz repo agents doctor/);
    }
    const helper = join(project, platform === 'claude' ? '.claude' : '.agents', 'skills', 'knowz-auto');
    const secretSkills = (platform === 'all' ? ['.agents', '.claude'] :
      [platform === 'claude' ? '.claude' : '.agents']).map(root =>
        join(project, root, 'skills', 'knowz-secrets', 'SKILL.md'));
    const verifyAssets = () => {
      for (const path of secretSkills) {
        const session = readFileSync(join(path, '../..', 'knowz-session', 'SKILL.md'), 'utf8');
        assert.ok(session.includes('knowz brief') && session.includes('explicit reporting permission'));
        for (const [skillName, names] of [
          ['knowz-auto', ['scripts/lookup.mjs', 'scripts/portable.mjs', 'scripts/portable-hook.mjs', 'scripts/portable-store.mjs',
            'scripts/portable-reader.py', 'references/portable.md']],
          ['knowz-secrets', ['scripts/managed.mjs', 'references/managed-api.md']],
        ]) {
          for (const name of names) {
            assert.deepEqual(readFileSync(join(path, '../..', skillName, name)),
              readFileSync(join('skills', skillName, name)));
          }
        }
        const content = readFileSync(path, 'utf8');
        assert.match(content, /generate_personal_secret/);
        assert.match(content, /deliver_personal_secret/);
        assert.match(content, /never retry/);
        assert.doesNotMatch(content, /allowed-tools|--clipboard|pbpaste/);
      }
      for (const name of ['scripts/lookup.mjs', 'scripts/guidance.mjs', 'scripts/memory.mjs', 'scripts/context.mjs', 'scripts/imports.mjs', 'scripts/rules.mjs', 'references/memory.md', 'references/guidance.md']) {
        assert.deepEqual(readFileSync(join(helper, name)), readFileSync(join('skills/knowz-auto', name)));
      }
    };
    verifyAssets();
    run('detect');
    const upgrade = run('upgrade');
    assert.match(upgrade, /knowz repo agents doctor/);
    assert.match(upgrade, /knowz hybrid status/);
    assert.equal(existsSync(join(home, '.knowz', 'hybrid-v1')), false);
    assert.match(readFileSync(join(project, skill), 'utf8'), /knowz repo agents remove/);
    verifyAssets();
    run('uninstall');
    for (const path of secretSkills) {
      assert.equal(existsSync(path), false);
      assert.equal(existsSync(join(path, '../..', 'knowz-session', 'SKILL.md')), false);
    }
    assert.equal(existsSync(helper), false);
    assert.equal(existsSync(join(project, skill)), false);
  });
}
