const path = require('path');

const ROOT = path.dirname(require.resolve('../package.json'));
const at = (...p) => path.join(ROOT, ...p);

/** Shared modules whose member-app version reaches the account or money code, and what ALLI Walk uses instead. */
const REPLACED = new Map([
  [at('src', 'components', 'index.ts'), at('walk', 'src', 'ui.ts')],
  [at('src', 'config', 'env.ts'), at('walk', 'src', 'env.ts')],
  [at('src', 'services', 'api', 'allirun.ts'), at('walk', 'src', 'noServer.ts')],
]);

/** Nothing in here may be part of ALLI Walk. The build stops instead of shipping it unused. */
const FORBIDDEN = [
  at('app') + path.sep,
  at('contracts') + path.sep,
  at('server') + path.sep,
  at('src', 'services', 'api') + path.sep,
  at('src', 'services', 'chain') + path.sep,
  ...['account', 'auth', 'garden', 'legacy', 'market', 'membership', 'notifications', 'quests', 'referrals', 'support', 'wallet'].map(
    (f) => at('src', 'features', f) + path.sep,
  ),
  at('node_modules', 'ethers') + path.sep,
];

function walkResolver(context, moduleName, platform) {
  const found = context.resolveRequest(context, moduleName, platform);
  if (found.type !== 'sourceFile') return found;
  const replacement = REPLACED.get(found.filePath);
  if (replacement) return { type: 'sourceFile', filePath: replacement };
  if (FORBIDDEN.some((dir) => found.filePath.startsWith(dir))) {
    throw new Error(
      `ALLI Walk must not contain ${path.relative(ROOT, found.filePath)} (imported by ${path.relative(ROOT, context.originModulePath)})`,
    );
  }
  return found;
}

module.exports = { walkResolver };
