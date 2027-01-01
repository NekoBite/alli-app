/**
 * Takes a walk with ALLI Walk on an iPhone simulator, on a Mac with Maestro (maestro.mobile.dev):
 *
 *   node walk/iphone-check.mjs <ALLIWalk.app> <folder for pictures> [walk | moving]
 *
 * `moving`: whether the buttons work while the pictures move. `walk`, without moving pictures: first run, steps that count by themselves, and a recorded route that goes on while the app is in the background
 * and is still there after it was closed. The way walked and the steps are made up (EXPO_PUBLIC_MOCK_SENSORS=steps).
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [app, folder, part = 'walk'] = process.argv.slice(2);
const APP = 'io.alliapp.walk';
const out = resolve(folder);
mkdirSync(out, { recursive: true });
const say = (line) => console.warn(`• ${line}`);
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 1e8 });

const phones = Object.entries(JSON.parse(simctl('list', 'devices', 'available', '--json')).devices)
  .filter(([system]) => system.includes('iOS'))
  .sort(([a], [b]) => b.localeCompare(a, 'en', { numeric: true }))
  .flatMap(([system, list]) => list.map((d) => ({ ...d, system: system.split('.').at(-1) })));
const phone = phones.find((d) => d.name === 'iPhone 17') ?? phones.find((d) => d.name.startsWith('iPhone'));
say(`${phone.name}, ${phone.system}`);
simctl('boot', phone.udid);
simctl('bootstatus', phone.udid, '-b');
simctl('install', phone.udid, app);

process.on('exit', () => {
  const log = spawnSync('xcrun', ['simctl', 'spawn', phone.udid, 'log', 'show', '--last', '25m', '--style', 'compact', '--predicate', 'processImagePath CONTAINS "ALLIWalk" AND (messageType == error OR messageType == fault OR subsystem CONTAINS "react")'], { encoding: 'utf8', maxBuffer: 1e9 });
  writeFileSync(join(out, 'app.log'), log.stdout ?? '');
});
const picture = (name) => simctl('io', phone.udid, 'screenshot', join(out, `${name}.png`));
/** Does the steps of a Maestro flow and returns what it heard. */
function flow(name, steps) {
  const file = join(out, `${name}.yaml`);
  const debug = join(out, 'maestro', name);
  writeFileSync(file, `appId: ${APP}\n---\n${steps.trim()}\n`);
  const run = spawnSync('maestro', ['--device', phone.udid, 'test', '--debug-output', debug, file], { encoding: 'utf8', timeout: 420_000, cwd: out });
  if (run.status !== 0) {
    picture(`failed-${name}`);
    throw new Error(`${name} stopped:\n${`${run.stdout}${run.stderr}`.split('\n').slice(-40).join('\n')}`);
  }
  // Only the log has the text itself.
  const files = readdirSync(debug, { recursive: true }).map(String);
  for (const f of files.filter((f) => /^\d\w*-[\w-]+\.png$/.test(basename(f)))) copyFileSync(join(debug, f), join(out, basename(f)));
  const log = files.find((f) => /(^|[\\/])maestro\.log$/.test(f));
  const heard = [...readFileSync(join(debug, log), 'utf8').matchAll(/JsConsole: HEARD ([^\n]*)/g)].map((m) => m[1].trim());
  rmSync(file);
  rmSync(debug, { recursive: true });
  return heard;
}
const hear = (text) => `
- copyTextFrom: '${text}'
- evalScript: \${console.log('HEARD ' + maestro.copiedText)}`;
const number = (text) => {
  const n = Number(String(text).replaceAll(',', ''));
  if (!Number.isFinite(n)) throw new Error(`Not a number: ${text}`);
  return n;
};
/** Every position the recording has kept, as "seconds: metres from the one before". */
function positions() {
  const home = simctl('get_app_container', phone.udid, APP, 'data').trim();
  const at = readdirSync(home, { recursive: true }).map(String).find((f) => f.endsWith('RCTAsyncLocalStorage_V1/manifest.json'));
  const manifest = JSON.parse(readFileSync(join(home, at), 'utf8'));
  const draft = manifest['alli.run.draft'] ?? readFileSync(join(home, at, '..', createHash('md5').update('alli.run.draft').digest('hex')), 'utf8');
  const { track, startedAt } = JSON.parse(draft);
  writeFileSync(join(out, 'track.json'), JSON.stringify(track));
  const metres = (a, b) => 111_195 * Math.hypot(a.latitude - b.latitude, (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180));
  return `${track.length}: ${track.map((p, i) => `${Math.round((p.timestamp - startedAt) / 1000)}s ${i ? Math.round(metres(p, track[i - 1])) : 0}m`).join(', ')}`;
}
/** Pictures that move, or stand still. */
const moving = (on) => simctl('spawn', phone.udid, 'defaults', 'write', 'com.apple.Accessibility', 'ReduceMotionEnabled', '-bool', String(!on));
/** How much of the time the app's main thread had nothing to do. Without such moments no touch arrives. */
function idle(name) {
  try {
    return `${measureIdle(name)} % idle`;
  } catch (error) {
    return `not measured (${error.message})`;
  }
}
function measureIdle(name) {
  const pid = simctl('spawn', phone.udid, 'launchctl', 'list').split('\n').find((l) => l.includes(APP))?.split('\t')[0];
  const file = join(out, `${name}.txt`);
  spawnSync('sample', [pid, '1', '-file', file], { encoding: 'utf8', timeout: 240_000 });
  const main = readFileSync(file, 'utf8').split('\n').slice(0, 4000);
  const from = main.findIndex((l) => /^ +\d+ Thread_.*main-thread/.test(l));
  const to = main.findIndex((l, i) => i > from && /^ +\d+ Thread_/.test(l));
  const count = (l) => Number(/(\d+) /.exec(l)?.[1] ?? 0);
  const part = main.slice(from, to < 0 ? undefined : to);
  const waiting = part.filter((l) => l.includes('__CFRunLoopServiceMachPort')).reduce((sum, l) => sum + count(l), 0);
  return Math.round((100 * waiting) / count(part[0]));
}

/** About 6 m apart, bending like a park path. */
const way = Array.from({ length: 600 }, (_, i) => i * 0.09).reduce(
  (path, heading) => {
    const [lat, lng] = path.at(-1);
    return [...path, [lat + 0.000054 * Math.cos(heading / 2), lng + 0.000056 * Math.sin(heading / 2)]];
  },
  [[13.7306, 100.5418]],
);

/** What went wrong, told at the end: the rest is looked at too. */
const problems = [];
const problem = (text) => {
  say(`PROBLEM: ${text}`);
  problems.push(text);
};

const tryFlow = (name, steps) => {
  try {
    flow(name, steps);
  } catch (error) {
    problem(error.message);
  }
};

/** Presses a button until `then` shows. Once has to be enough; the further ones are for the touch diary in app.log. */
function press(name, then) {
  const [times] = flow(`press-${name.toLowerCase().replaceAll(' ', '-')}`, `
- evalScript: \${output.presses = 0}
- repeat:
    times: 6
    while: { notVisible: '${then}' }
    commands:
      - tapOn: { text: '${name}', retryTapIfNoChange: false }
      - evalScript: \${output.presses += 1}
      - extendedWaitUntil: { visible: '${then}', timeout: 5000, optional: true }
- evalScript: \${console.log('HEARD ' + output.presses)}
- assertVisible: '${then}'`);
  say(`"${name}" pressed ${times}x`);
  if (times !== '1') problem(`"${name}" had to be pressed ${times} times.`);
}

const firstRun = `
- launchApp:
    clearState: true
    permissions: { all: deny, location: inuse }
- extendedWaitUntil: { visible: 'Get started', timeout: 90000 }
- takeScreenshot: 1-intro`;
const start = `
- tapOn: 'Get started'
- extendedWaitUntil: { visible: 'Counting', timeout: 30000 }`;

async function takeWalk() {
  say('First run, and steps count with nothing pressed');
  moving(false);
  const [first, second] = flow('first-run', `${firstRun}${start}
${hear('[0-9,]+')}
- takeScreenshot: 2-today
- extendedWaitUntil: { visible: 'never', timeout: 6000, optional: true }
${hear('[0-9,]+')}`);
  say(`${first} steps, then ${second}`);
  if (!(number(second) > number(first))) problem('The steps stand still.');

  say('Record a route');
  // Place by place, from a process of its own: `simctl location start` stops when Maestro leaves.
  writeFileSync(join(out, 'way.txt'), `${way.map((p) => p.map((n) => n.toFixed(6)).join(',')).join('\n')}\n`);
  const walker = spawn('sh', ['-c', `while read -r place; do xcrun simctl location ${phone.udid} set "$place"; sleep 1.5; done < way.txt`], { cwd: out, stdio: 'ignore' });
  walker.unref();
  process.on('exit', () => walker.kill());
  press('Record a route', 'Start');
  flow('record', `
- tapOn: 'Start'
- extendedWaitUntil: { visible: 'Recording your route', timeout: 60000 }`);
  await sleep(15_000);
  picture('3-recording');
  const [before] = flow('distance', hear('[0-9]+[.][0-9][0-9]'));

  say('In the background');
  flow('leave', '- pressKey: Home');
  await sleep(45_000);
  picture('4-in-the-background');
  const [after] = flow('return', `
- launchApp: { stopApp: false }
- extendedWaitUntil: { visible: 'Recording your route', timeout: 30000 }
${hear('[0-9]+[.][0-9][0-9]')}`);
  picture('5-back');
  say(`${before} km, then ${after} km`);
  say(`Positions ${positions()}`);
  if (number(after) - number(before) < 0.1) problem('The route stood still in the background; about 0.15 km were walked.');

  say('Finish, close, open again, and look around');
  tryFlow('finish', `
- tapOn: 'Finish'
- extendedWaitUntil: { visible: 'Nice walk', timeout: 30000 }
- waitForAnimationToEnd: { timeout: 4000 }
- takeScreenshot: 6-summary
- stopApp
- launchApp: { stopApp: true }
- tapOn: 'Walks.*'
- extendedWaitUntil: { visible: '.*kilometres. Open', timeout: 30000 }
- takeScreenshot: 7-walks
- launchApp: { stopApp: true }
- tapOn: 'Settings'
- waitForAnimationToEnd: { timeout: 4000 }
- takeScreenshot: 8-settings
- scrollUntilVisible: { element: 'Step check', timeout: 20000 }
- tapOn: 'Step check'
- extendedWaitUntil: { visible: 'Today in ALLI Walk', timeout: 20000 }
- takeScreenshot: 9-step-check`);
}

async function movingPictures() {
  say('With moving pictures');
  moving(true);
  flow('first-run', firstRun);
  say(`First screen: ${idle('busy-first-screen')}`);
  const film = spawn('xcrun', ['simctl', 'io', phone.udid, 'recordVideo', '--codec=h264', '--force', join(out, 'tap.mp4')], { stdio: 'ignore' });
  await sleep(2000);
  press('Get started', 'Counting');
  press('Record a route', 'Start');
  press('Back', 'Counting');
  press('Settings', 'Only while open');
  film.kill('SIGINT');
  await sleep(4000);
}

await (part === 'moving' ? movingPictures() : takeWalk());

const crashes = execFileSync('sh', ['-c', 'ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i alli || true'], { encoding: 'utf8' }).trim();
if (crashes) problem(`The app crashed: ${crashes}`);
if (problems.length) throw new Error(problems.join('\n'));
say('Everything worked.');
