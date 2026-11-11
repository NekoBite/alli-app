import fs from 'fs';
import path from 'path';

/**
 * The theme switch reaches a screen only through `useTheme()` (src/theme/runtime.ts): the route
 * re-renders, and its children read the new colours as they draw. A route that forgets the call
 * keeps the old theme until something else re-renders it. A colour copied into a module constant
 * never changes at all.
 */
const APP = path.join(__dirname, '../../app');
const SRC = path.join(__dirname, '..');

function files(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files(full, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(full);
  }
  return out;
}

describe('theme switching', () => {
  const routes = files(APP).filter((f) => f.endsWith('.tsx'));

  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(25);
  });

  for (const route of routes) {
    it(`${path.relative(APP, route)} subscribes with useTheme()`, () => {
      expect(fs.readFileSync(route, 'utf8')).toMatch(/\buseTheme\(\)/);
    });
  }

  it('never copies a colour into a module-level constant', () => {
    const offenders = [...routes, ...files(SRC)]
      .filter((f) => !f.includes(`${path.sep}theme${path.sep}`))
      .flatMap((f) =>
        fs
          .readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ line, at: `${path.relative(SRC, f)}:${i + 1}` }))
          .filter(({ line }) => /^(export )?const \w+ = colors\.\w+/.test(line)),
      )
      .map(({ at }) => at);
    expect(offenders).toEqual([]);
  });
});
