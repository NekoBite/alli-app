/**
 * Takes a walk with ALLI Walk on an iPhone simulator, on a Mac with Maestro (maestro.mobile.dev):
 *
 *   node walk/iphone-check.mjs <ALLIWalk.app> <folder for pictures>
 *
 * First run, steps that count by themselves, and a recorded route that goes on while the app is in the background
 * and is still there after it was closed. The way walked and the steps are made up (EXPO_PUBLIC_MOCK_SENSORS=steps).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [app, folder] = process.argv.slice(2);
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
/** Does the steps of a Maestro flow and returns the lines they logged. */
function flow(name, steps) {
  const file = join(out, `${name}.yaml`);
  writeFileSync(file, `appId: ${APP}\n---\n${steps.trim()}\n`);
  const run = spawnSync('maestro', ['--device', phone.udid, 'test', '--debug-output', join(out, 'maestro'), file], { encoding: 'utf8', timeout: 420_000 });
  const said = `${run.stdout}${run.stderr}`;
  if (run.status !== 0) {
    picture('failed');
    throw new Error(`${name} stopped:\n${said.split('\n').slice(-40).join('\n')}`);
  }
  rmSync(file);
  return [...said.matchAll(/HEARD ([^\n]*)/g)].map((m) => m[1].trim());
}
const hear = (text) => `
- copyTextFrom: '${text}'
- evalScript: \${console.log('HEARD ' + maestro.copiedText)}`;
/** Whether the flow got to its end. */
function works(name, steps) {
  try {
    flow(name, steps);
    return true;
  } catch (error) {
    say(error.message.split('\n').filter((l) => /FAILED|COMPLETED/.test(l)).join(' / '));
    return false;
  }
}
const number = (text) => Number(String(text).replaceAll(',', ''));

/** About 3 m a second, bending like a park path. */
const way = Array.from({ length: 200 }, (_, i) => i * 0.09).reduce(
  (path, heading) => {
    const [lat, lng] = path.at(-1);
    return [...path, [lat + 0.000054 * Math.cos(heading / 2), lng + 0.000056 * Math.sin(heading / 2)]];
  },
  [[13.7306, 100.5418]],
);

say('First run, and steps count with nothing pressed');
flow('first-run', `
- launchApp:
    clearState: true
    permissions: { all: deny, location: inuse }
- extendedWaitUntil: { visible: 'Get started', timeout: 90000 }`);
picture('1-intro');
const shown = "- extendedWaitUntil: { visible: 'Counting', timeout: 15000 }";
let stuck = '';
if (!works('get-started', `- tapOn: 'Get started'\n${shown}`)) {
  // Was the tap not heard, or did the screen not change? Opened again, the app knows.
  writeFileSync(join(out, 'hierarchy.json'), spawnSync('maestro', ['--device', phone.udid, 'hierarchy'], { encoding: 'utf8', timeout: 120_000, maxBuffer: 1e8 }).stdout ?? '');
  if (works('open-again', `- launchApp: { stopApp: true }\n${shown}`)) stuck = 'Get started was heard, but the first screen stayed.';
  else {
    say('The tap was not heard. Once more, without moving pictures.');
    simctl('spawn', phone.udid, 'defaults', 'write', 'com.apple.Accessibility', 'ReduceMotionEnabled', '-bool', 'true');
    picture('1b-opened-again');
    if (!works('tap-again', `- launchApp: { stopApp: true }\n- waitForAnimationToEnd: { timeout: 5000 }\n- tapOn: 'Get started'\n${shown}`)) {
      const privacy = works('privacy', "- tapOn: 'Privacy'\n- extendedWaitUntil: { visible: 'What is recorded', timeout: 15000 }");
      picture('1c-privacy');
      throw new Error(`Get started does nothing. Privacy ${privacy ? 'works' : 'neither'}.`);
    }
  }
}
const [first] = flow('today', hear('[0-9,]+'));
await sleep(4000);
picture('2-today');
const [second] = flow('today-again', hear('[0-9,]+'));
say(`${first} steps, then ${second}`);
if (!(number(second) > number(first))) throw new Error('The steps stand still.');

say('Record a route');
simctl('location', phone.udid, 'start', '--speed=3', '--interval=1', ...way.map((p) => p.map((n) => n.toFixed(6)).join(',')));
flow('record', `
- tapOn: 'Record a route'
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
if (number(after) - number(before) < 0.1) throw new Error('The route stood still in the background; about 0.15 km were walked.');

say('Finish, close, open again');
flow('finish', `
- tapOn: 'Finish'
- extendedWaitUntil: { visible: 'Nice walk', timeout: 30000 }`);
await sleep(3000);
picture('6-summary');
flow('again', `
- stopApp
- launchApp: { stopApp: true }
- tapOn: 'Walks.*'
- extendedWaitUntil: { visible: '.*kilometres. Open', timeout: 30000 }`);
picture('7-walks');
flow('settings', `
- tapOn: 'Today.*'
- tapOn: 'Settings'
- extendedWaitUntil: { visible: 'Step check', timeout: 20000 }`);
picture('8-settings');
flow('check', `
- tapOn: 'Step check'
- extendedWaitUntil: { visible: 'Today in ALLI Walk', timeout: 20000 }`);
picture('9-step-check');

if (stuck) throw new Error(stuck);
const crashes = execFileSync('sh', ['-c', 'ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i alli || true'], { encoding: 'utf8' }).trim();
if (crashes) throw new Error(`The app crashed: ${crashes}`);
say('Everything worked.');
