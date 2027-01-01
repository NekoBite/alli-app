/**
 * Takes a walk with ALLI Walk on the Android connected to adb, an emulator in CI:
 *
 *   node walk/device-check.mjs <app.apk> <folder for pictures>
 *
 * First run, a recorded walk that goes on with the screen off, its route, the same walk still there after
 * the app was killed, and a walk the app was killed on. Steps that count by themselves, also after the app is
 * closed. Every position is made up, and so are the steps (-PalliMadeUpSteps, see walk/README.md).
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [apk, out] = process.argv.slice(2);
const APP = 'io.alliapp.walk';
mkdirSync(out, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1e8 });
const shell = (command) => adb('shell', command);
const picture = (name) => writeFileSync(join(out, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
const say = (line) => console.warn(`• ${line}`);

/**
 * What is on the screen: every text and label with the middle of its box. Android only reads a screen that
 * holds still for a second, so never one with the clock of a walk running: pause the walk first.
 */
function onScreen() {
  let xml;
  try {
    // The last reading goes first, or a failed one would return it again.
    shell('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml');
    xml = shell('cat /sdcard/ui.xml');
  } catch {
    return [];
  }
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const [x0, y0, x1, y1] = (node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) ?? []).slice(1).map(Number);
    return [node.match(/ text="([^"]*)"/)?.[1], node.match(/content-desc="([^"]*)"/)?.[1]]
      .filter(Boolean)
      .map((text) => ({ text, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }));
  });
}

async function find(text, seconds = 40) {
  let seen = [];
  for (const until = Date.now() + seconds * 1000; Date.now() < until; await sleep(700)) {
    seen = onScreen();
    const hit = seen.find((n) => (text instanceof RegExp ? text.test(n.text) : n.text === text));
    if (hit) return hit;
  }
  picture('failed');
  throw new Error(`"${text}" never appeared. On screen: ${seen.map((n) => n.text).join(' | ') || 'nothing'}`);
}
const press = ({ x, y }) => shell(`input tap ${Math.round(x)} ${Math.round(y)}`);
async function tap(text) {
  const at = await find(text);
  press(at);
  return at;
}

let step = 0;
/** About 3 m a second, bending like a park path. */
async function walk(seconds) {
  for (let i = 0; i < seconds; i += 1, step += 1) {
    const heading = step * 0.09;
    position.latitude += 0.000027 * Math.cos(heading);
    position.longitude += 0.000028 * Math.sin(heading);
    adb('emu', 'geo', 'fix', position.longitude.toFixed(6), position.latitude.toFixed(6));
    await sleep(1000);
  }
}
const position = { latitude: 13.7306, longitude: 100.5418 };
/** The number in the ring on Today, the first one on that screen. */
const steps = async () => Number((await find(/^[\d,]+$/)).text.replaceAll(',', ''));
const km = async () => Number((await find(/^\d+\.\d\d$/)).text);
const launch = () => shell(`am start -W -n ${APP}/.MainActivity`);

/** Closes it as a swipe does. Android then treats it at once as an app nobody uses, not only after a minute. */
const close = () => {
  const task = shell('dumpsys activity recents').match(new RegExp(`#(\\d+) type=standard[^\\n]*${APP.replaceAll('.', '\\.')}`))?.[1];
  shell('input keyevent KEYCODE_HOME');
  if (task) shell(`am stack remove ${task}`);
  shell('input keyevent KEYCODE_SLEEP');
  shell(`am make-uid-idle ${APP}`);
};
const reopen = async () => {
  shell('input keyevent KEYCODE_WAKEUP');
  shell('wm dismiss-keyguard');
  launch();
  await find('Counting');
  await sleep(1000);
  return steps();
};
const running = () => /StepCounterService[\s\S]*?isForeground=true/.test(shell(`dumpsys activity services ${APP}`));

async function check() {
  say('Install');
  adb('install', '-r', '-g', apk);
  // Still pictures: the reader of the screen waits for it to stop moving.
  for (const scale of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) shell(`settings put global ${scale} 0`);
  shell('settings put secure location_mode 3');
  adb('logcat', '-c');
  adb('emu', 'geo', 'fix', position.longitude.toFixed(6), position.latitude.toFixed(6));

  say('First run');
  launch();
  await find('Get started', 90);
  picture('1-intro');
  await tap('Get started');
  await find('Record a route');
  picture('1b-today');

  say('Steps count with nothing pressed');
  await find('Counting');
  const first = await steps();
  await sleep(10_000);
  const second = await steps();
  say(`${first} steps, then ${second}`);
  if (second <= first) throw new Error('The steps stand still.');

  say('Close the app, screen off');
  close();
  await sleep(40_000);
  const window = shell('dumpsys activity activities').includes(`${APP}/.MainActivity`);
  const ran = running();
  const third = await reopen();
  say(`${third} steps after 40 s closed (window ${window ? 'still there' : 'gone'}, service ${ran ? 'running' : 'gone'})`);
  picture('1c-after-closed');
  if (!ran || third - second < 35) throw new Error('The steps did not go on while the app was closed; about 50 were taken.');

  say('The same with "Only while open", which has to stand still');
  await tap('Settings');
  await tap('Only while open');
  await sleep(1000);
  picture('1d-settings');
  if (running()) throw new Error('The service goes on although it was turned off.');
  shell('input keyevent KEYCODE_BACK');
  await find('Counting');
  const alone = await steps();
  close();
  await sleep(30_000);
  const fourth = await reopen();
  say(`${alone} steps, then ${fourth} after 30 s closed`);
  if (fourth - alone > 20) throw new Error('The steps went on. Then this does not show what keeps them going.');
  await tap('Settings');
  await tap('All day');
  await sleep(1000);
  if (!running()) throw new Error('The service did not come back.');

  say('Steps felt in the movement of the phone');
  await tap('Step check');
  const felt = async () => {
    await find('Felt');
    const seen = onScreen().map((n) => n.text);
    return Number(seen[seen.indexOf('Felt') + 1]);
  };
  const still = await felt();
  // A gentle stroll, up and down with each step: two steps a second, by the clock, because steps are felt by their rhythm.
  for (let half = 0, from = Date.now(); half < 60; half += 1) {
    adb('emu', 'sensor', 'set', 'acceleration', `0:${half % 2 ? 8.9 : 10.7}:0`);
    await sleep(Math.max(0, from + (half + 1) * 250 - Date.now()));
  }
  adb('emu', 'sensor', 'set', 'acceleration', '0:9.8:0');
  await sleep(3500);
  const moved = await felt();
  picture('1e-step-check');
  say(`${still} felt lying still, ${moved} after shaking it. On screen: ${onScreen().map((n) => n.text).join(' | ')}`);
  if (still !== 0 || moved < 6) throw new Error('Steps are not felt, or felt when there are none.');
  shell('input keyevent KEYCODE_BACK');
  await find('Step check');
  shell('input keyevent KEYCODE_BACK');

  await tap('Record a route');
  await find('Start');
  // Pause, and later Resume, take the place of Back.
  const pause = onScreen().filter((n) => n.text === 'Back').at(-1);
  await tap('Start');
  await sleep(5000);

  say('Walk with the screen on');
  await walk(20);
  picture('2-recording');
  press(pause);
  await find('Resume');
  const before = await km();
  say(`${before} km`);
  if (before < 0.03) throw new Error(`Only ${before} km were recorded with the screen on; about 0.06 were walked.`);
  await tap('Resume');
  await sleep(3000);

  say('Walk with the screen off');
  shell('input keyevent KEYCODE_SLEEP');
  await walk(40);
  const service = shell(`dumpsys activity services ${APP}`);
  shell('input keyevent KEYCODE_WAKEUP');
  shell('wm dismiss-keyguard');
  await sleep(3000);
  picture('3-after-screen-off');
  press(pause);
  await find('Resume');
  const after = await km();
  say(`${after} km`);
  if (!/LocationTaskService[\s\S]*?isForeground=true/.test(service)) throw new Error('No foreground service while the screen was off.');
  if (after - before < 0.06) throw new Error(`Only ${(after - before).toFixed(2)} km were added while the screen was off; about 0.12 were walked.`);

  say('Finish');
  shell('input keyevent KEYCODE_BACK');
  await tap('Finish');
  await find('Nice walk');
  await sleep(1000);
  picture('4-summary');

  say('Kill the app, and open it again');
  shell(`am force-stop ${APP}`);
  launch();
  const tab = await find('Walks', 60);
  await tap('Walks');
  const line = await find(/kilometres\. Open$/, 20);
  picture('5-walks');
  say(`Still there: ${line.text}`);

  say('Kill the app in the middle of a walk');
  shell(`am force-stop ${APP}`);
  launch();
  await tap('Record a route');
  await tap('Start');
  await sleep(5000);
  await walk(18);
  shell(`am force-stop ${APP}`);
  launch();
  await find('Open it', 60);
  picture('6-unfinished');
  await tap('Open it');
  await find('Resume');
  picture('7-paused');
  await tap('Finish');
  await find('Nice walk');

  say('Film the route drawing itself');
  for (const scale of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) shell(`settings put global ${scale} 1`);
  shell(`am force-stop ${APP}`);
  launch();
  await sleep(6000);
  press(tab);
  await sleep(2000);
  const film = spawn('adb', ['shell', 'screenrecord --time-limit 7 --size 720x1600 /sdcard/replay.mp4']);
  await sleep(1500);
  press(line);
  await new Promise((done) => film.on('exit', done));
  adb('pull', '/sdcard/replay.mp4', join(out, '8-replay.mp4'));
}

/** Last, because the phone forgets its log. */
async function checkRestart() {
  say('After an update and after a restart of the phone');
  for (const scale of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) shell(`settings put global ${scale} 0`);
  shell(`am force-stop ${APP}`);
  const before = await reopen();
  adb('install', '-r', '-g', apk);
  await sleep(25_000);
  if (!running()) throw new Error('The service did not start again after an update.');
  adb('reboot');
  await sleep(5000);
  adb('wait-for-device');
  // While it starts, Android does not answer every question.
  const isBack = () => {
    try {
      return running();
    } catch {
      return false;
    }
  };
  for (const until = Date.now() + 180_000; !isBack(); await sleep(2000)) if (Date.now() > until) throw new Error('The service did not start again after a restart.');
  await sleep(10_000);
  const after = await reopen();
  say(`${before} steps, then ${after}`);
  if (after - before < 25) throw new Error('Steps from before the restart are gone.');
  picture('9-after-restart');
}

/** Keeps the phone's log, and fails if the app crashed in it. */
function readLog(name) {
  const log = adb('logcat', '-d');
  writeFileSync(join(out, name), log);
  const lines = log.split('\n');
  const crash = lines.findIndex((l) => l.includes('FATAL EXCEPTION') || l.includes('ReactNativeJS: Error'));
  if (crash >= 0) throw new Error(`The app logged a crash:\n${lines.slice(crash, crash + 12).join('\n')}`);
}

for (const [part, log] of [
  [check, 'logcat.txt'],
  [checkRestart, 'logcat-restart.txt'],
]) {
  try {
    await part();
  } catch (error) {
    try {
      readLog(log);
    } catch (crash) {
      say(crash.message);
    }
    throw error;
  }
  readLog(log);
}
say('Everything worked.');
