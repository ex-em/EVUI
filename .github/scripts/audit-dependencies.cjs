const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// npm ships these dependencies inside its tarball. npm overrides cannot replace
// them. Each exception is tied to one advisory ID, the exact bundled path, and
// the exact severity; unrelated packages, future advisories, and severity
// changes must fail. Remove an entry once npm bundles a patched version.
// Review history: docs/security/dependency-review-3.4-2026-11-17.md,
// docs/security/audit-bundled-npm-3.4-2026-12-03.md,
// docs/security/audit-bundled-npm-3.4-2026-12-08.md,
// docs/security/audit-bundled-npm-3.4-2026-12-22.md,
// docs/security/audit-3.4-2026-12-23.md
const bundled = (name, severity, ids) =>
  ids.map((id) => [
    `https://github.com/advisories/${id}`,
    { name, severity, node: `node_modules/npm/node_modules/${name}` },
  ]);

const knownBundledAdvisories = new Map([
  ...bundled('glob', 'moderate', [
    'GHSA-3g3m-2fjr-6pw4',
    'GHSA-qxr8-q827-836c',
    'GHSA-c6wh-w8c3-cv3g',
  ]),
  ...bundled('minimatch', 'moderate', ['GHSA-g3hv-75wg-m249', 'GHSA-c859-jr93-m5j4']),
  // npm <=12.2.3 bundles tar 7.5.22. Fixes land in tar >=8.0.2.
  ...bundled('tar', 'moderate', ['GHSA-p96f-8xj2-g85p']),
  ...bundled('tar', 'high', [
    'GHSA-25mm-r35j-6hgm',
    'GHSA-343g-5v7x-x325',
    'GHSA-3wwj-8j6r-q339',
    'GHSA-4pf9-5fpx-xmr6',
    'GHSA-5qxq-cgm8-6j7r',
    'GHSA-6wwr-g865-f46r',
    'GHSA-72fp-85cc-g945',
    'GHSA-7c32-79xj-j3jp',
    'GHSA-9239-v992-p74f',
    'GHSA-98v3-7xjr-fg83',
    'GHSA-9hmx-4f52-v64x',
    'GHSA-ffhw-4r4q-5cwv',
    'GHSA-gvrf-jx37-rjv5',
    'GHSA-hqgx-p3r3-2cfg',
    'GHSA-jmj2-9c5q-vw73',
    'GHSA-mhqm-9wj8-w7r4',
    'GHSA-mpg7-vg3p-wc3m',
    'GHSA-ph3c-p786-j4rp',
    'GHSA-qv2w-fc3h-pm27',
    'GHSA-rgjp-p5j7-w36x',
    'GHSA-wpwg-r92p-fjjh',
    'GHSA-xm6h-2993-3ch9',
  ]),
  // npm 11.21.2 bundles promzard 3.0.1 for `npm init` only. No patched promzard exists yet.
  ...bundled('promzard', 'high', ['GHSA-fc4x-77cm-c82f']),
  // npm <=12.2.3 bundles postcss-selector-parser 7.1.6 for `npm query`/`npm sbom` only.
  ...bundled('postcss-selector-parser', 'moderate', ['GHSA-67xj-gfww-g738']),
]);

// Dev-only packages outside the npm bundle that have no patched version reachable through
// their parent. Same matching rules: advisory ID, exact path, exact severity. In addition the
// dependency chain in package-lock.json must match `chain` exactly: for each package, the set of
// lock entries that depend on it. A new dependent (which may call the vulnerable code) fails.
// Keep this list short and remove an entry once the parent can take a patched version.
const devOnly = (name, severity, chain, ids) =>
  ids.map((id) => [
    `https://github.com/advisories/${id}`,
    { name, severity, node: `node_modules/${name}`, chain },
  ]);

// root (devDependency) -> postcss-html 2.0.1 -> htmlparser2 9.1.0 -> domutils 3.2.2.
// domutils is fixed in >=4.1.0 and htmlparser2 >=11 accepts it, but postcss-html 2.0.1 (latest)
// pins htmlparser2 ^9.1.0. postcss-html uses only the streaming Parser/Tokenizer, not the
// affected domutils helpers.
const domutilsChain = [
  ['domutils', ['node_modules/htmlparser2']],
  ['htmlparser2', ['node_modules/postcss-html']],
  ['postcss-html', ['']],
];

const knownDevOnlyAdvisories = new Map([
  ...devOnly('domutils', 'high', domutilsChain, ['GHSA-42h4-gpjh-8xhf', 'GHSA-67qx-9g9r-35qr']),
  ...devOnly('domutils', 'moderate', domutilsChain, [
    'GHSA-qx47-vpjg-465w',
    'GHSA-f3vc-4w2g-4762',
    'GHSA-5pwf-qwq7-cwxj',
    'GHSA-pvqx-4ghw-x6gp',
  ]),
]);

const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
];

// Lock entries (outside the npm bundle) that declare `name` as a dependency, sorted.
function findDependents(lock, name) {
  return Object.entries(lock.packages)
    .filter(([key]) => !key.startsWith('node_modules/npm/'))
    .filter(([, pkg]) => DEPENDENCY_FIELDS.some((field) => pkg[field] && name in pkg[field]))
    .map(([key]) => key)
    .sort();
}

function matchesChain(lock, chain) {
  if (!lock || !lock.packages) {
    return false;
  }
  return chain.every(([name, expected]) => {
    const actual = findDependents(lock, name);
    return actual.length === expected.length && actual.every((key, i) => key === expected[i]);
  });
}

const knownAdvisories = new Map([...knownBundledAdvisories, ...knownDevOnlyAdvisories]);

/**
 * @param {object} report  `npm audit --json` result
 * @param {object} [lock]  package-lock.json (required for exceptions that declare a `chain`)
 */
function evaluateAudit(report, lock) {
  if (report.error || !report.metadata || !report.vulnerabilities) {
    throw new Error('npm audit did not return a complete vulnerability report');
  }
  const known = [];
  const unexpected = [];
  for (const [name, entry] of Object.entries(report.vulnerabilities)) {
    for (const advisory of entry.via.filter((via) => typeof via !== 'string')) {
      const exception = knownAdvisories.get(advisory.url);
      const allowed =
        exception &&
        exception.name === name &&
        advisory.severity === exception.severity &&
        entry.nodes.length > 0 &&
        entry.nodes.every((node) => node === exception.node) &&
        (!exception.chain || matchesChain(lock, exception.chain));
      (allowed ? known : unexpected).push({
        name,
        severity: advisory.severity,
        url: advisory.url,
        nodes: entry.nodes,
      });
    }
  }
  // A malformed or changed npm report must not silently bypass the gate.
  if (Object.keys(report.vulnerabilities).length && !known.length && !unexpected.length) {
    throw new Error('npm audit returned vulnerable packages without advisory details');
  }
  return { known, unexpected };
}

if (require.main === module) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath || require.resolve('npm/bin/npm-cli.js'), 'audit', '--json'],
    {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
    },
  );
  try {
    if (result.error || ![0, 1].includes(result.status)) {
      throw result.error || new Error(result.stderr || `npm audit exited with ${result.status}`);
    }
    const report = JSON.parse(result.stdout);
    const lock = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'package-lock.json'), 'utf8'),
    );
    const { known, unexpected } = evaluateAudit(report, lock);
    console.log('Full npm audit totals:', report.metadata.vulnerabilities);
    for (const entry of known) console.warn('Known unresolved advisory:', entry);
    for (const entry of unexpected) console.error('Unexpected dependency advisory:', entry);
    process.exitCode = unexpected.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  evaluateAudit,
  findDependents,
  knownBundledAdvisories,
  knownDevOnlyAdvisories,
};
