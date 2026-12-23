const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluateAudit,
  findDependents,
  knownBundledAdvisories,
  knownDevOnlyAdvisories,
} = require('./audit-dependencies.cjs');
const committedLock = require('../../package-lock.json');

const url = 'https://github.com/advisories/GHSA-g3hv-75wg-m249';
const report = (nodes, advisory = { url, severity: 'moderate' }) => ({
  metadata: {},
  vulnerabilities: {
    minimatch: { nodes, via: [advisory] },
  },
});

test('accepts a clean report', () => {
  assert.deepEqual(evaluateAudit({ metadata: {}, vulnerabilities: {} }), {
    known: [],
    unexpected: [],
  });
});
test('reports the exact upstream npm bundle exception', () => {
  const result = evaluateAudit(report(['node_modules/npm/node_modules/minimatch']));
  assert.equal(result.known.length, 1);
  assert.equal(result.unexpected.length, 0);
});
test('fails the same advisory outside the npm bundle', () => {
  const result = evaluateAudit(report(['node_modules/minimatch']));
  assert.equal(result.unexpected.length, 1);
});
test('fails a listed advisory when a non-bundled copy shares the package entry', () => {
  // npm audit groups nodes per package, so one vulnerable regular copy taints the entry.
  const result = evaluateAudit(
    report(['node_modules/glob/node_modules/minimatch', 'node_modules/npm/node_modules/minimatch']),
  );
  assert.equal(result.unexpected.length, 1);
});
test('fails a new advisory on the same bundled package', () => {
  const result = evaluateAudit(
    report(['node_modules/npm/node_modules/minimatch'], {
      url: 'https://github.com/advisories/GHSA-new',
      severity: 'moderate',
    }),
  );
  assert.equal(result.unexpected.length, 1);
});
test('fails if severity increases', () => {
  const result = evaluateAudit(
    report(['node_modules/npm/node_modules/minimatch'], { url, severity: 'high' }),
  );
  assert.equal(result.unexpected.length, 1);
});
test('accepts a listed high-severity advisory in the bundled tar', () => {
  const result = evaluateAudit({
    metadata: {},
    vulnerabilities: {
      tar: {
        nodes: ['node_modules/npm/node_modules/tar'],
        via: [{ url: 'https://github.com/advisories/GHSA-mpg7-vg3p-wc3m', severity: 'high' }],
      },
    },
  });
  assert.equal(result.known.length, 1);
  assert.equal(result.unexpected.length, 0);
});
test('fails a bundled tar advisory whose severity becomes critical', () => {
  const result = evaluateAudit({
    metadata: {},
    vulnerabilities: {
      tar: {
        nodes: ['node_modules/npm/node_modules/tar'],
        via: [{ url: 'https://github.com/advisories/GHSA-mpg7-vg3p-wc3m', severity: 'critical' }],
      },
    },
  });
  assert.equal(result.unexpected.length, 1);
});
test('fails a listed tar advisory under a different package name', () => {
  const result = evaluateAudit({
    metadata: {},
    vulnerabilities: {
      'cross-spawn': {
        nodes: ['node_modules/npm/node_modules/tar'],
        via: [{ url: 'https://github.com/advisories/GHSA-mpg7-vg3p-wc3m', severity: 'high' }],
      },
    },
  });
  assert.equal(result.unexpected.length, 1);
});
test('accepts the listed promzard advisory only inside the npm bundle', () => {
  const promzard = (nodes) =>
    evaluateAudit({
      metadata: {},
      vulnerabilities: {
        promzard: {
          nodes,
          via: [{ url: 'https://github.com/advisories/GHSA-fc4x-77cm-c82f', severity: 'high' }],
        },
      },
    });
  assert.equal(promzard(['node_modules/npm/node_modules/promzard']).unexpected.length, 0);
  assert.equal(promzard(['node_modules/promzard']).unexpected.length, 1);
});
test('accepts the listed postcss-selector-parser advisory only inside the npm bundle', () => {
  const parser = (nodes) =>
    evaluateAudit({
      metadata: {},
      vulnerabilities: {
        'postcss-selector-parser': {
          nodes,
          via: [{ url: 'https://github.com/advisories/GHSA-67xj-gfww-g738', severity: 'moderate' }],
        },
      },
    });
  const bundledPath = 'node_modules/npm/node_modules/postcss-selector-parser';
  assert.equal(parser([bundledPath]).unexpected.length, 0);
  assert.equal(parser(['node_modules/postcss-selector-parser']).unexpected.length, 1);
});
// package-lock.json shape for the allowed chain: root -> postcss-html -> htmlparser2 -> domutils
const domutilsLock = (extra = {}) => ({
  packages: {
    '': { devDependencies: { 'postcss-html': '^2.0.1' } },
    'node_modules/postcss-html': { version: '2.0.1', dependencies: { htmlparser2: '^9.1.0' } },
    'node_modules/htmlparser2': { version: '9.1.0', dependencies: { domutils: '^3.1.0' } },
    'node_modules/domutils': { version: '3.2.2' },
    ...extra,
  },
});
const domutilsReport = (nodes, severity = 'high') => ({
  metadata: {},
  vulnerabilities: {
    domutils: {
      nodes,
      via: [{ url: 'https://github.com/advisories/GHSA-42h4-gpjh-8xhf', severity }],
    },
  },
});
test('accepts the listed domutils advisories only at the top-level dev path', () => {
  const domutils = (nodes, severity) =>
    evaluateAudit(domutilsReport(nodes, severity), domutilsLock());
  assert.equal(domutils(['node_modules/domutils']).known.length, 1);
  assert.equal(domutils(['node_modules/domutils']).unexpected.length, 0);
  // nested copy, npm bundle path, or severity change must still fail
  assert.equal(domutils(['node_modules/foo/node_modules/domutils']).unexpected.length, 1);
  assert.equal(domutils(['node_modules/npm/node_modules/domutils']).unexpected.length, 1);
  assert.equal(domutils(['node_modules/domutils'], 'critical').unexpected.length, 1);
});
test('fails domutils when its dependency chain in package-lock.json changes', () => {
  const run = (lock) => evaluateAudit(domutilsReport(['node_modules/domutils']), lock);
  // another package starts using domutils directly
  const newDirect = domutilsLock({
    'node_modules/css-select': { dependencies: { domutils: '^3.0.1' } },
  });
  assert.equal(run(newDirect).unexpected.length, 1);
  // another package starts using htmlparser2 (and so domutils)
  const newParser = domutilsLock({
    'node_modules/cheerio': { dependencies: { htmlparser2: '^9.1.0' } },
  });
  assert.equal(run(newParser).unexpected.length, 1);
  // postcss-html gets a new consumer besides the root project
  const newConsumer = domutilsLock({
    'node_modules/some-plugin': { dependencies: { 'postcss-html': '^2.0.1' } },
  });
  assert.equal(run(newConsumer).unexpected.length, 1);
  // missing lock data must not bypass the chain check
  assert.equal(run(undefined).unexpected.length, 1);
  assert.equal(run({}).unexpected.length, 1);
});
test('the domutils chain matches the committed package-lock.json', () => {
  const lock = committedLock;
  assert.deepEqual(findDependents(lock, 'domutils'), ['node_modules/htmlparser2']);
  assert.deepEqual(findDependents(lock, 'htmlparser2'), ['node_modules/postcss-html']);
  assert.deepEqual(findDependents(lock, 'postcss-html'), ['']);
});
test('dev-only exceptions are limited to top-level domutils', () => {
  for (const [, exception] of knownDevOnlyAdvisories) {
    assert.equal(exception.name, 'domutils');
    assert.equal(exception.node, 'node_modules/domutils');
    assert.ok(Array.isArray(exception.chain) && exception.chain.length > 0);
    assert.ok(['moderate', 'high'].includes(exception.severity));
  }
  assert.equal(knownDevOnlyAdvisories.size, 6);
});
test('every exception targets a path inside the npm bundle', () => {
  for (const [, exception] of knownBundledAdvisories) {
    assert.equal(exception.node, `node_modules/npm/node_modules/${exception.name}`);
    assert.ok(['low', 'moderate', 'high'].includes(exception.severity));
  }
});
test('fails incomplete reports and unexplained vulnerable package chains', () => {
  assert.throws(() => evaluateAudit({ error: { code: 'ENOTFOUND' } }));
  assert.throws(() =>
    evaluateAudit({ metadata: {}, vulnerabilities: { x: { nodes: [], via: ['x'] } } }),
  );
});
