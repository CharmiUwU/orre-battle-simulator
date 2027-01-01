// Checks the simulator's game source with Orre Launcher's own code: how it finds the source, checks it out and starts the build and the game.
// The launcher's settings are not touched.
//
//     node tests/check_source.cjs LAUNCHER-SOURCE BATTLE-SIMULATOR [NEW-CHECKOUT LOCAL-DECOMP]
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const [launcher, simulator, checkout, decomp] = process.argv.slice(2).map(p => path.resolve(p));
const code = file => require(path.join(launcher, 'src', file));
const game = code('game-version');
const port = code('port');
const resolver = code('game-source');
const release = code('xd-release.json');
const repository = path.join(simulator, 'Battle-Simulator.git');
const branch = 'battle-simulator';
const capture = async (cmd, args, cwd, env) =>
  cp.execFileSync(cmd, args, {cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
const run = async (cmd, args, options) => capture(cmd, args, options.cwd, options.env);
const battles = async ref => Number(/^#define COLO_BATTLE_VERSION (\d+)$/m.exec(await capture('git', ['-C', repository, 'show', `${ref}:host/battleversion.h`]))[1]);

async function check() {
  const override = resolver.normalizeOverride({port: {repository, ref: branch}}, release);
  const source = await resolver.resolve(override, {capture, release});
  assert.equal(source.game, 'xd');
  assert.equal(source.repository, repository);
  assert.equal(source.decomp, '919b71308ac76bf788b5ad8b67c8f7830793eaf1');
  assert.equal(source.commit, await capture('git', ['-C', repository, 'rev-parse', branch]));
  // (the launcher lets two games meet online if they have the same number, so ours must not be the one of the normal XD)
  assert.notEqual(await battles(branch), await battles(`${branch}~3`), 'host/battleversion.h still has the number of the normal XD');
  const cleared = resolver.normalizeOverride({port: null, decomp: null}, release);
  assert.equal(cleared, null);
  const restored = await resolver.resolve(cleared, {capture, release});
  assert.deepEqual(restored, release);
  assert.notEqual(restored.repository, repository);
  if (checkout) {
    assert(decomp && !fs.existsSync(checkout), 'Give a new folder for the checkout and a local copy of the decomp');
    const snapshot = {...source, decompRepository: decomp};
    await game.checkout(checkout, {source: snapshot, capture, run, env: process.env});
    assert(game.matchesSource(checkout, snapshot));
    assert.equal(port.buildCommand(checkout, process.platform, {}, 'xd').env.COLO_GAME, 'xd');
    const play = port.gameRunCommand(checkout, 'test.iso', process.platform, {}, undefined, 'xd');
    assert.deepEqual([play.command, play.cwd, play.args], [path.join(checkout, 'build', 'xd'), checkout, ['test.iso']]);
  }
  const version = require(path.join(launcher, 'package.json')).version;
  console.log(`Orre Launcher ${version} takes ${source.version} as XD's game source and finds its own source again without it`);
}
check().catch(error => { console.error(error.message); process.exitCode = 1; });
