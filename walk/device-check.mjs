/**
 * Takes a walk with ALLI Walk on the Android connected to adb, an emulator in CI:
 *
 *   node walk/device-check.mjs <app.apk> <folder for pictures>
 *
 * First run, a recorded walk that goes on with the screen off, its route, the same walk still there after
 * the app was killed, and a walk the app was killed on. Every position is made up. An emulator has no step
 * sensor, so steps are the one thing this cannot check.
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
const km = async () => Number((await find(/^\d+\.\d\d$/)).text);
const launch = () => shell(`am start -W -n ${APP}/.MainActivity`);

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
  if (!service.includes('isForeground=true')) throw new Error('No foreground service while the screen was off.');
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

try {
  await check();
} finally {
  writeFileSync(join(out, 'logcat.txt'), adb('logcat', '-d'));
}

const log = adb('logcat', '-d');
const crash = log.split('\n').findIndex((l) => l.includes('FATAL EXCEPTION') || l.includes('ReactNativeJS: Error'));
if (crash >= 0) throw new Error(`The app logged a crash:\n${log.split('\n').slice(crash, crash + 12).join('\n')}`);
say('Everything worked.');
