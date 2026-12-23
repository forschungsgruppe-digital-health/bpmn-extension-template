// Guard for the publish jobs of the release workflow.
//
// release-please.yml publishes in four jobs (see its comments and
// CONTRIBUTING.md, Publishing to npm and GitHub Packages): `pack` runs the
// publish check and packs each package once, `attest` signs the tarballs,
// `publish-npm` and `publish-github-packages` hand those tarballs to npm. A
// mistake there shows only in a release run, after Release Please has tagged
// the release, so this test checks offline what the layout promises:
//   - no job that can publish (id-token: write or packages: write) checks out
//     more than .nvmrc, installs dependencies or runs a script of the
//     repository or from elsewhere, and each publishes only the files of the
//     `packages` artifact, never a workspace;
//   - `pack` runs the publish check with --pack, from the variables, holds
//     no write scope, and passes the sha256 of the plan on as a job output;
//   - the npmjs.com job runs in the environment `npm`, which its trusted
//     publisher names, and only it has id-token besides `attest`; the GitHub
//     Packages job runs in `github-packages`;
//   - every step of a publish job runs in `shell: bash` (pipefail), and the
//     plan reader the jobs after `pack` share fails on a plan or tarball pack
//     did not write and on a plan it cannot use, instead of signing or
//     publishing it: it is run here, on good and broken plans;
//   - the run steps of `attest` and of the publish jobs, run here as the
//     runner would (each with its own env: and if:) with a stand-in for npm:
//     a stable version gets no --tag (npm guards `latest`), a prerelease its
//     tag, npm is upgraded only when too old, a version already there is
//     skipped, a failing package does not stop the other but fails the job,
//     the npmjs.com job stops before publishing when a first publish has no
//     token or the registry does not answer, and the summaries say what
//     happened;
//   - every job is gated on a created release and on the variables the
//     publish check accepts, the publish jobs wait for `attest`, and the gate
//     in validate.yml runs the check whenever one of them is set.
//
// The workflows are read line by line, without a YAML parser: jobs are the
// keys indented by two spaces under `jobs:`, their fields by four.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/config.mjs';

const RELEASE = '.github/workflows/release-please.yml';
const VALIDATE = '.github/workflows/validate.yml';

// { name: { code, text, permissions: { scope: level }, environment, if } }
function jobs(file) {
  const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  assert.ok(start >= 0, `${file} has no jobs:`);
  const out = {};
  let current;
  for (const line of lines.slice(start + 1)) {
    const header = /^ {2}([\w-]+):\s*$/.exec(line);
    if (header) {
      current = out[header[1]] = { lines: [] };
      continue;
    }
    if (/^\S/.test(line)) break;
    if (current) current.lines.push(line);
  }
  for (const job of Object.values(out)) {
    // Comments explain what a job does not do; only the YAML counts.
    job.code = job.lines.filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/\s+#.*$/, ''));
    job.text = job.code.join('\n');
    job.permissions = {};
    const at = job.code.findIndex((l) => /^ {4}permissions:/.test(l));
    if (at >= 0) {
      for (const l of job.code.slice(at + 1)) {
        const m = /^ {6}([\w-]+):\s*(\S+)/.exec(l);
        if (!m) break;
        job.permissions[m[1]] = m[2];
      }
    }
    job.environment = /^ {4}environment:\s*(\S+)/m.exec(job.text)?.[1];
    job.if = /^ {4}if:\s*(.*)$/m.exec(job.text)?.[1] ?? '';
  }
  return out;
}

// The steps of a job, each as its text from "- " to the next step.
const steps = (job) => job.text.split(/\n(?= {6}- )/).slice(1);

// The literal `run: |` block of a step, dedented.
function runBlock(step) {
  const lines = step.split('\n');
  const at = lines.findIndex((l) => /^ {8}run: \|\s*$/.test(l));
  assert.ok(at >= 0, `no run: | block in:\n${step}`);
  const body = [];
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith(' '.repeat(10))) break;
    body.push(l.slice(10));
  }
  return body.join('\n').trimEnd();
}

const release = jobs(RELEASE);
const PUBLISHERS = ['publish-npm', 'publish-github-packages'];

test(`${RELEASE} has the publish jobs`, () => {
  for (const name of ['verify', 'release-please', 'pack', 'attest', ...PUBLISHERS, 'publish-disabled']) {
    assert.ok(release[name], `${RELEASE} has no job "${name}"`);
  }
});

test('no job that can publish runs repository code or installs dependencies', () => {
  const canPublish = Object.entries(release)
    .filter(([, job]) => job.permissions['id-token'] === 'write' || job.permissions.packages === 'write');
  assert.deepEqual(canPublish.map(([name]) => name).sort(), ['attest', ...PUBLISHERS].sort());
  for (const [name, job] of canPublish) {
    assert.doesNotMatch(job.text,
      /\bnpm (ci|clean-install|ic|install-test|install-ci-test|it|cit|test|tst|t|run|run-script|rum|urn|exec|x|pack|rebuild|rb|explore|update|up|upgrade|udpate|init|create|innit|start|restart|stop|audit|link|ln|dedupe|ddp|prune)\b|\b(npx|yarn|pnpm|bun|corepack|deno|curl|wget)\b|\bnode[ \t]+(?!-e ')|\b(bash|sh|zsh|source)[ \t]+(?!-)\S|(^|\s)\.\/\S|\bgit (clone|fetch|checkout|pull|submodule)\b/m,
      `${name} runs repository code`);
    // The one install allowed: a newer npm itself, in the npmjs.com job.
    for (const m of job.text.matchAll(/\bnpm (?:install|i|add|in|ins|inst|insta|instal|isnt|isntall)\b[^\n]*/g)) {
      assert.match(m[0], /^npm install --global "npm@\^\$need" --ignore-scripts /, `${name}: ${m[0]}`);
      assert.equal(name, 'publish-npm', `${name} installs packages: ${m[0]}`);
    }
    for (const step of steps(job).filter((s) => /^ {8}run:/m.test(s))) {
      assert.match(step, /^ {8}shell: bash$/m, `${name}: a run step without shell: bash (no pipefail):\n${step}`);
    }
    for (const step of steps(job).filter((s) => /uses:\s*actions\/checkout@/.test(s))) {
      assert.match(step, /sparse-checkout:\s*\.nvmrc/, `${name} checks out more than .nvmrc`);
      assert.match(step, /sparse-checkout-cone-mode:\s*false/, `${name}: a sparse checkout in cone mode takes the root files`);
      assert.match(step, /persist-credentials:\s*false/, `${name} leaves the token on disk`);
    }
    assert.ok(
      steps(job).some((s) => /uses:\s*actions\/download-artifact@[0-9a-f]{40}/.test(s) && /\bname: packages\b/.test(s)),
      `${name} does not take the tarballs from the packages artifact`
    );
  }
});

test('the publish jobs publish the packed tarballs, nothing else', () => {
  for (const name of PUBLISHERS) {
    const { text } = release[name];
    // Commands only, not the messages that name them.
    const commands = [...text.matchAll(/^\s*(?:(?:if|elif)\s+(?:!\s+)?)?(npm (?:stage )?publish\b[^\n]*)/gm)]
      .map((m) => m[1]);
    assert.equal(commands.length, name === 'publish-npm' ? 2 : 1, `${name}: ${commands.join('\n')}`);
    assert.ok(commands.length, `${name} has no npm publish`);
    for (const command of commands) {
      // No --tag for a stable version: npm then guards `latest` itself.
      assert.match(command, /^npm (?:stage )?publish "\$DIR\/\$file" "\$\{tag\[@\]\}"/, `${name}: ${command}`);
      assert.doesNotMatch(command, /--workspace|--registry/, `${name}: ${command}`);
    }
    assert.match(text, /tag=\(\)\n\s+if \[ "\$TAG" != latest \]; then tag=\(--tag "\$TAG"\); fi/, `${name}: the dist-tag`);
  }
  assert.match(release['publish-npm'].text, /registry-url: 'https:\/\/registry\.npmjs\.org'/);
  assert.match(release['publish-npm'].text, /--access public --provenance/);
  assert.match(release['publish-github-packages'].text, /registry-url: 'https:\/\/npm\.pkg\.github\.com'/);
  assert.match(release['publish-github-packages'].text, /NODE_AUTH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
});

const sha512 = (data) => `sha512-${createHash('sha512').update(data).digest('base64')}`;
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

// Writes what `pack` uploads into dir: a tarball for each file the plan
// names, even one outside dir (its sha512 in the plan, unless the plan gives
// one), and the plan. Returns the plan's sha256, the output plan-sha256 of
// `pack`.
function writePack(dir, plan) {
  if (typeof plan === 'string') {
    writeFileSync(join(dir, 'publish-plan.json'), plan);
    return sha256(plan);
  }
  const packages = plan.packages?.map((p) => {
    if (typeof p.file !== 'string') return p;
    const data = `the tarball of ${p.name}@${p.version}`;
    writeFileSync(join(dir, p.file), data);
    return { integrity: sha512(data), ...p };
  });
  const text = JSON.stringify({ ...plan, packages });
  writeFileSync(join(dir, 'publish-plan.json'), text);
  return sha256(text);
}

// The jobs after `pack` and the step in each that reads the plan, with the
// registry it passes.
const READERS = {
  attest: ['Check the tarballs against the plan', 'all'],
  'publish-npm': ['Read the publish plan', 'npm'],
  'publish-github-packages': ['Read the publish plan', 'github-packages']
};

test('every job after pack reads the plan with one script, which fails on what pack did not write', () => {
  const scripts = Object.entries(READERS).map(([job, [title, registry]]) => {
    const step = steps(release[job]).find((s) => s.includes(`- name: ${title}\n`));
    assert.ok(step, `${job} has no "${title}" step`);
    assert.match(step, /^ {10}PLAN_SHA256: \$\{\{ needs\.pack\.outputs\.plan-sha256 \}\}$/m, `${job}: PLAN_SHA256`);
    const script = runBlock(step);
    assert.ok(script.endsWith(` ${registry} "$LIST"`), `${job}: the reader does not end with ${registry} "$LIST"`);
    return script.slice(0, -` ${registry} "$LIST"`.length);
  });
  for (const script of scripts) assert.equal(script, scripts[0], 'the jobs read the plan differently');

  const read = (registry, plan, { sha } = {}) => {
    const root = mkdtempSync(join(tmpdir(), 'release-plan-'));
    const dir = join(root, 'packages');
    try {
      mkdirSync(dir);
      const planSha = writePack(dir, plan);
      writeFileSync(join(dir, 'out'), '');
      const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', `${scripts[0]} ${registry} "$LIST"`], {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH, PLAN: join(dir, 'publish-plan.json'), PLAN_SHA256: sha ?? planSha,
          LIST: join(dir, 'list.tsv'), GITHUB_OUTPUT: join(dir, 'out')
        }
      });
      return { code: r.status, out: `${r.stdout}${r.stderr}`, output: readFileSync(join(dir, 'out'), 'utf8'),
        list: r.status === 0 ? readFileSync(join(dir, 'list.tsv'), 'utf8') : '' };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  const plan = {
    version: '1.2.3', tag: 'rc', npm: 'stage', githubPackages: true, repository: 'acme-org/bpmn-js-acme',
    packages: [
      { name: '@acme-org/bpmn-js-acme', version: '1.2.3', file: 'acme-org-bpmn-js-acme-1.2.3.tgz', registries: ['npm', 'github-packages'] },
      { name: 'bpmnlint-plugin-acme', version: '1.2.3', file: 'bpmnlint-plugin-acme-1.2.3.tgz', registries: ['npm'] }
    ]
  };
  const both = 'acme-org-bpmn-js-acme-1.2.3.tgz\t@acme-org/bpmn-js-acme\t1.2.3\n' +
    'bpmnlint-plugin-acme-1.2.3.tgz\tbpmnlint-plugin-acme\t1.2.3\n';
  let r = read('npm', plan);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.output, 'tag=rc\nmode=stage\n');
  assert.equal(r.list, both);
  r = read('github-packages', plan);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.list, 'acme-org-bpmn-js-acme-1.2.3.tgz\t@acme-org/bpmn-js-acme\t1.2.3\n');
  r = read('all', plan);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.list, both);
  assert.equal(read('github-packages', { ...plan, packages: [plan.packages[1]] }).code, 1, 'none for GitHub Packages');

  const broken = {
    'no JSON': ['{'],
    'no packages': [{ ...plan, packages: undefined }],
    'no tag': [{ ...plan, tag: undefined }],
    'a tag that is a version': [{ ...plan, tag: '1' }],
    'the tag x': [{ ...plan, tag: 'x' }],
    'npmjs.com off': [{ ...plan, npm: 'off', githubPackages: false }],
    'an entry without a file': [{ ...plan, packages: [{ ...plan.packages[0], file: undefined }] }],
    'a file outside the artifact': [{ ...plan, packages: [{ ...plan.packages[0], file: '../main.tgz' }] }],
    'a tarball pack did not write': [{ ...plan, packages: [{ ...plan.packages[0], integrity: sha512('another') }] }],
    'a plan pack did not write': [plan, { sha: '0'.repeat(64) }],
    'no plan-sha256 from pack': [plan, { sha: '' }]
  };
  for (const [why, [bad, options]] of Object.entries(broken)) {
    r = read('npm', bad, options);
    assert.equal(r.code, 1, `${why}: ${r.out}`);
    assert.equal(r.output, '', `${why}: wrote outputs`);
  }
  assert.equal(read('npmjs', plan).code, 1, 'an unknown registry');
});

// A stand-in for npm: logs each call. `--version` prints NPM_VERSION; `view
// name@version version` finds the versions in PUBLISHED; `view name
// repository.url` answers by VIEW: missing (E404), down (another error),
// placeholder (a staged placeholder, which names no repository), mine or
// other (a repository URL). publish and stage fail for the files in FAIL.
const FAKE_NPM = `#!/usr/bin/env bash
echo "npm $*" >> "$NPM_LOG"
case "$1" in
  --version) echo "$NPM_VERSION" ;;
  view)
    if [ "$3" = version ]; then
      case " $PUBLISHED " in *" $2 "*) echo "\${2##*@}"; exit 0 ;; esac
      exit 1
    fi
    case "$VIEW" in
      missing) echo "npm error code E404" >&2; exit 1 ;;
      down) echo "npm error code ETIMEDOUT" >&2; exit 1 ;;
      placeholder) echo "" ;;
      mine) echo "git+https://github.com/acme-org/bpmn-js-acme.git" ;;
      other) echo "git+https://github.com/someone/else.git" ;;
    esac ;;
  publish|stage)
    for a in "$@"; do case " $FAIL " in *" \${a##*/} "*) echo "npm error 403" >&2; exit 1 ;; esac; done
    if [ "$1" = stage ]; then echo '{"id":"staged"}'; fi ;;
esac
`;

// The env: block of a step, each ${{ }} replaced by value(expression).
function stepEnv(step, value) {
  const lines = step.split('\n');
  const at = lines.findIndex((l) => /^ {8}env:\s*$/.test(l));
  const env = {};
  if (at < 0) return env;
  for (const l of lines.slice(at + 1)) {
    const m = /^ {10}([A-Za-z_]\w*):\s*(.*)$/.exec(l);
    if (!m) break;
    env[m[1]] = m[2].replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_, expr) => value(expr));
  }
  return env;
}

// Whether a step runs, from its if: as GitHub evaluates it (success() is
// implied without a status function). Only the forms the workflows use: an
// expression with anything else fails the test.
function runs(step, ok, outputs) {
  const cond = /^ {8}if:\s*\$\{\{\s*(.*?)\s*\}\}\s*$/m.exec(step)?.[1];
  if (cond === undefined) {
    assert.doesNotMatch(step, /^ {8}if:/m, `an if: without \${{ }}:\n${step}`);
    return ok;
  }
  const status = { 'always()': 'true', 'cancelled()': 'false', 'success()': String(ok), 'failure()': String(!ok) };
  let js = cond.replace(/\b(?:always|cancelled|success|failure)\(\)/g, (f) => status[f]);
  if (js === cond) js = `${ok} && (${js})`;
  js = js.replace(/\bsteps\.([\w-]+)\.outputs\.([\w-]+)/g, (_, id, key) => `'${outputs[id]?.[key] ?? ''}'`)
    .replace(/([!=])=/g, '$1==');
  assert.match(js, /^(?:true|false|'[\w-]*'|[\s!=&|()])*$/, `an if: the simulation cannot evaluate: ${cond}`);
  return Function(`return (${js});`)();
}

// Runs the run: steps of a job as the runner would, after `pack` wrote the
// plan: each step only if its if: holds, with the runner's variables and the
// env its own env: block maps (an expression the simulation does not know
// fails the test). uses: steps are left out: the artifact is in place.
function simulate(jobName, { plan, view = 'mine', token = false, published = '', fail = '', npmVersion = '11.20.0',
  tamper, planSha } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'release-publish-'));
  try {
    mkdirSync(join(dir, 'bin'));
    mkdirSync(join(dir, 'packages'));
    writeFileSync(join(dir, 'bin', 'npm'), FAKE_NPM);
    chmodSync(join(dir, 'bin', 'npm'), 0o755);
    const sha = writePack(join(dir, 'packages'), plan);
    if (tamper) writeFileSync(join(dir, 'packages', tamper), 'another tarball');
    for (const f of ['summary', 'npm.log']) writeFileSync(join(dir, f), '');
    const known = {
      'runner.temp': dir,
      'needs.pack.outputs.plan-sha256': planSha ?? sha,
      "secrets.NPM_TOKEN != ''": String(token),
      'secrets.NPM_TOKEN': token ? 'an-npm-token' : '',
      'secrets.GITHUB_TOKEN': 'a-github-token',
      'github.server_url': 'https://github.com',
      'github.repository': 'acme-org/bpmn-js-acme'
    };
    const outputs = {};
    const results = [];
    let ok = true;
    for (const step of steps(release[jobName]).filter((s) => /^ {8}run: \|/m.test(s))) {
      const name = /- name: (.*)/.exec(step)?.[1];
      if (!runs(step, ok, outputs)) {
        results.push({ name, skipped: true });
        continue;
      }
      const env = stepEnv(step, (expr) => {
        const m = /^steps\.([\w-]+)\.outputs\.([\w-]+)$/.exec(expr);
        if (m) return outputs[m[1]]?.[m[2]] ?? '';
        assert.ok(Object.hasOwn(known, expr), `${jobName}: the simulation does not know \${{ ${expr} }} in:\n${step}`);
        return known[expr];
      });
      const output = join(dir, `output-${results.length}`);
      writeFileSync(output, '');
      const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', runBlock(step)], {
        encoding: 'utf8',
        env: {
          PATH: `${join(dir, 'bin')}:${process.env.PATH}`, HOME: dir, RUNNER_TEMP: dir,
          GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(dir, 'summary'),
          GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'acme-org/bpmn-js-acme',
          NPM_LOG: join(dir, 'npm.log'), NPM_VERSION: npmVersion, VIEW: view, PUBLISHED: published, FAIL: fail,
          ...env
        }
      });
      const id = /^ {8}id: (\S+)/m.exec(step)?.[1];
      if (id) {
        outputs[id] = Object.fromEntries(readFileSync(output, 'utf8').split('\n').filter(Boolean)
          .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
      }
      results.push({ name, code: r.status, out: `${r.stdout}${r.stderr}` });
      if (r.status !== 0) ok = false;
    }
    const calls = readFileSync(join(dir, 'npm.log'), 'utf8').split('\n').filter(Boolean)
      .map((l) => l.replaceAll(`${join(dir, 'packages')}/`, ''));
    const failed = results.find((s) => s.code > 0);
    return { ok, results, failed, out: results.map((s) => s.out ?? '').join(''), calls,
      summary: readFileSync(join(dir, 'summary'), 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const releasePlan = (tag, npm = 'publish') => ({
  version: '1.2.3', tag, npm, githubPackages: true, repository: 'acme-org/bpmn-js-acme',
  packages: [
    { name: '@acme-org/bpmn-js-acme', version: '1.2.3', file: 'main.tgz', registries: ['npm', 'github-packages'] },
    { name: '@acme-org/bpmnlint-plugin-acme', version: '1.2.3', file: 'plugin.tgz', registries: ['npm', 'github-packages'] }
  ]
});
const publishCalls = (r) => r.calls.filter((c) => /^npm (stage )?publish /.test(c));
const installs = (r) => r.calls.filter((c) => /^npm install /.test(c));

test('the npmjs.com job publishes each tarball once, with the right tag and npm, and fails without stopping', () => {
  // Stable: no --tag, so npm gives `latest` and guards it.
  let r = simulate('publish-npm', { plan: releasePlan('latest') });
  assert.ok(r.ok, r.out);
  assert.deepEqual(publishCalls(r), [
    'npm publish main.tgz --access public --provenance',
    'npm publish plugin.tgz --access public --provenance'
  ]);
  assert.deepEqual(installs(r), []);
  assert.equal(r.summary, '', 'a summary of staged versions without stage');
  // A prerelease names its tag; stage stages and lists what it staged.
  r = simulate('publish-npm', { plan: releasePlan('rc', 'stage') });
  assert.ok(r.ok, r.out);
  assert.deepEqual(publishCalls(r), [
    'npm stage publish main.tgz --tag rc --access public --provenance --json',
    'npm stage publish plugin.tgz --tag rc --access public --provenance --json'
  ]);
  assert.match(r.summary, /^## Staged on npmjs\.com, not public yet$/m);
  assert.match(r.summary, /\{"id":"staged"\}\n\{"id":"staged"\}/);
  // npm is upgraded only when it is too old for the mode.
  r = simulate('publish-npm', { plan: releasePlan('latest'), npmVersion: '11.10.0' });
  assert.deepEqual(installs(r), []);
  r = simulate('publish-npm', { plan: releasePlan('latest'), npmVersion: '11.4.2' });
  assert.deepEqual(installs(r), ['npm install --global npm@^11.5.1 --ignore-scripts --no-audit --no-fund']);
  r = simulate('publish-npm', { plan: releasePlan('latest', 'stage'), npmVersion: '11.10.0' });
  assert.deepEqual(installs(r), ['npm install --global npm@^11.15.0 --ignore-scripts --no-audit --no-fund']);

  // Already there: skipped. A failing package: the other still goes, the job fails.
  r = simulate('publish-npm', { plan: releasePlan('latest'), published: '@acme-org/bpmn-js-acme@1.2.3', fail: 'plugin.tgz' });
  assert.equal(r.failed?.name, 'Publish or stage on npmjs.com', r.out);
  assert.match(r.out, /already on npmjs\.com, not publishing it again/);
  assert.match(r.out, /::error::npm could not publish @acme-org\/bpmnlint-plugin-acme@1\.2\.3/);
  assert.deepEqual(publishCalls(r), ['npm publish plugin.tgz --access public --provenance']);
  r = simulate('publish-npm', { plan: releasePlan('latest'), fail: 'main.tgz' });
  assert.equal(r.failed?.name, 'Publish or stage on npmjs.com', r.out);
  assert.deepEqual(publishCalls(r).map((c) => c.split(' ')[2]), ['main.tgz', 'plugin.tgz']);
  // Staged before, or nothing new: the summary says nothing was staged.
  r = simulate('publish-npm', {
    plan: releasePlan('latest', 'stage'), published: '@acme-org/bpmn-js-acme@1.2.3 @acme-org/bpmnlint-plugin-acme@1.2.3'
  });
  assert.ok(r.ok, r.out);
  assert.deepEqual(publishCalls(r), []);
  assert.equal(r.summary, 'Nothing was staged on npmjs.com in this run.\n');

  // Before anything is published: no token for a first publish, or no
  // answer from the registry, stops the job; with stage the summary says so.
  for (const [view, why] of [['missing', /is not on npmjs\.com yet/], ['down', /npm view @acme-org\/bpmn-js-acme failed: npm error code ETIMEDOUT/]]) {
    r = simulate('publish-npm', { plan: releasePlan('latest', 'stage'), view });
    assert.equal(r.failed?.name, 'Check that every package can be published', r.out);
    assert.match(r.out, why);
    assert.deepEqual(publishCalls(r), []);
    assert.equal(r.summary, 'Nothing was staged on npmjs.com in this run.\n');
  }
  r = simulate('publish-npm', { plan: releasePlan('latest'), view: 'missing', token: true });
  assert.ok(r.ok, r.out);
  // A latest version from another repository (a rename or transfer, or
  // someone else's name, which npm refuses itself) warns; a staged
  // placeholder names none and passes.
  r = simulate('publish-npm', { plan: releasePlan('latest'), view: 'other' });
  assert.ok(r.ok, r.out);
  assert.match(r.out, /::warning::@acme-org\/bpmn-js-acme is on npmjs\.com already, and its latest version names the repository https:\/\/github\.com\/someone\/else, not https:\/\/github\.com\/acme-org\/bpmn-js-acme/);
  assert.equal(publishCalls(r).length, 2);
  r = simulate('publish-npm', { plan: releasePlan('latest'), view: 'placeholder' });
  assert.ok(r.ok, r.out);
  assert.doesNotMatch(r.out, /::warning::/);

  // A plan or tarball pack did not write: nothing reaches npm.
  for (const options of [{ tamper: 'plugin.tgz' }, { planSha: sha256('another plan') }]) {
    r = simulate('publish-npm', { plan: releasePlan('latest'), ...options });
    assert.equal(r.failed?.name, 'Read the publish plan', r.out);
    assert.deepEqual(r.calls, []);
  }
});

test('the GitHub Packages job publishes each tarball once, with the right tag, and fails without stopping', () => {
  let r = simulate('publish-github-packages', { plan: releasePlan('beta'), fail: 'main.tgz' });
  assert.equal(r.failed?.name, 'Publish to GitHub Packages', r.out);
  assert.deepEqual(publishCalls(r), ['npm publish main.tgz --tag beta', 'npm publish plugin.tgz --tag beta']);
  assert.equal(r.summary, '- `@acme-org/bpmnlint-plugin-acme@1.2.3` (dist-tag `beta`): ' +
    'https://github.com/acme-org/bpmn-js-acme/pkgs/npm/bpmnlint-plugin-acme\n' +
    'A new package on GitHub Packages may start private. Check its visibility (CONTRIBUTING.md, Setting up GitHub Packages).\n');
  r = simulate('publish-github-packages', { plan: releasePlan('latest') });
  assert.ok(r.ok, r.out);
  assert.deepEqual(publishCalls(r), ['npm publish main.tgz', 'npm publish plugin.tgz']);
  r = simulate('publish-github-packages', {
    plan: releasePlan('latest'), published: '@acme-org/bpmn-js-acme@1.2.3 @acme-org/bpmnlint-plugin-acme@1.2.3'
  });
  assert.ok(r.ok, r.out);
  assert.deepEqual(publishCalls(r), []);
  assert.equal(r.summary, '', 'a visibility reminder although nothing was published');
  r = simulate('publish-github-packages', { plan: releasePlan('latest'), tamper: 'main.tgz' });
  assert.equal(r.failed?.name, 'Read the publish plan', r.out);
  assert.deepEqual(r.calls, []);
});

test('attest signs only the tarballs pack wrote', () => {
  const s = steps(release.attest);
  const check = s.findIndex((x) => x.includes('- name: Check the tarballs against the plan\n'));
  const sign = s.findIndex((x) => /uses:\s*actions\/attest@[0-9a-f]{40}/.test(x));
  assert.ok(check >= 0 && sign > check, 'attest signs before it checks the tarballs');
  assert.match(s[sign], /^ {10}subject-path: \$\{\{ runner\.temp \}\}\/packages\/\*\.tgz$/m);
  assert.ok(simulate('attest', { plan: releasePlan('latest') }).ok);
  let r = simulate('attest', { plan: releasePlan('latest'), tamper: 'main.tgz' });
  assert.match(r.out, /main\.tgz is not the tarball pack wrote/);
  r = simulate('attest', { plan: releasePlan('latest'), planSha: sha256('another plan') });
  assert.match(r.out, /but pack wrote/);
  assert.equal(r.ok, false);
});

test('pack runs the publish check, passes its outputs on and holds no write scope', () => {
  const job = release.pack;
  assert.deepEqual(job.permissions, { contents: 'read' });
  const step = steps(job).find((s) => /^ {8}run: node tools\/check-publish\.mjs --pack "\$RUNNER_TEMP\/packages"$/m.test(s));
  assert.ok(step, 'pack does not run node tools/check-publish.mjs --pack "$RUNNER_TEMP/packages"');
  assert.match(step, /^ {8}id: pack$/m);
  assert.deepEqual(stepEnv(step, (expr) => `<${expr}>`), {
    NPM_PUBLISH: '<vars.NPM_PUBLISH>',
    GITHUB_PACKAGES_PUBLISH: '<vars.GITHUB_PACKAGES_PUBLISH>',
    REPO_PRIVATE: '<github.event.repository.private>'
  });
  assert.match(job.text, /^ {4}outputs:\n {6}plan-sha256: \$\{\{ steps\.pack\.outputs\.plan-sha256 \}\}$/m);
  assert.ok(
    steps(job).some((s) => /uses:\s*actions\/upload-artifact@[0-9a-f]{40}/.test(s) && /\bname: packages\b/.test(s)),
    'pack does not upload the packages artifact'
  );
  assert.doesNotMatch(job.text, /\bnpm (ci|clean-install|ic|i|install|add)\b/, 'pack installs dependencies');
  assert.match(job.text, /package-manager-cache: false/, 'pack restores an npm cache');
});

test('every checkout leaves no token on disk', () => {
  for (const [name, job] of Object.entries(release)) {
    for (const step of steps(job).filter((s) => /uses:\s*actions\/checkout@/.test(s))) {
      assert.match(step, /persist-credentials:\s*false/, `${name} leaves the token on disk`);
    }
  }
});

test('only the npmjs.com job runs in the environment npm', () => {
  assert.equal(release['publish-npm'].environment, 'npm');
  assert.equal(release['publish-github-packages'].environment, 'github-packages');
  assert.deepEqual(release['publish-npm'].permissions, { contents: 'read', 'id-token': 'write' });
  assert.deepEqual(release['publish-github-packages'].permissions, { contents: 'read', packages: 'write' });
  assert.deepEqual(release.attest.permissions, { contents: 'read', 'id-token': 'write', attestations: 'write' });
  for (const [name, job] of Object.entries(release)) {
    if (name !== 'publish-npm') assert.notEqual(job.environment, 'npm', `${name} runs in the environment npm`);
  }
});

test('each publish job is gated on a created release and on the values the publish check accepts', () => {
  const created = "needs.release-please.outputs.release_created == 'true'";
  const ghOn = "vars.GITHUB_PACKAGES_PUBLISH == 'true'";
  // The publish jobs wait for attest, which a private repository skips.
  const afterAttest = `!cancelled() && ${created} && needs.pack.result == 'success' && needs.attest.result != 'failure'`;
  assert.equal(release.pack.if,
    `\${{ ${created} && (vars.NPM_PUBLISH == 'true' || vars.NPM_PUBLISH == 'stage' || ${ghOn}) }}`);
  assert.equal(release['publish-npm'].if,
    `\${{ ${afterAttest} && (vars.NPM_PUBLISH == 'true' || vars.NPM_PUBLISH == 'stage') }}`);
  assert.equal(release['publish-github-packages'].if, `\${{ ${afterAttest} && ${ghOn} }}`);
  assert.equal(release['publish-disabled'].if,
    `\${{ ${created} && vars.NPM_PUBLISH != 'true' && vars.NPM_PUBLISH != 'stage' && vars.GITHUB_PACKAGES_PUBLISH != 'true' }}`);
  for (const name of ['attest', ...PUBLISHERS]) {
    assert.match(release[name].code.find((l) => /^ {4}needs:/.test(l)) ?? '', /\bpack\b/, `${name} does not need pack`);
  }
  for (const name of PUBLISHERS) {
    assert.match(release[name].code.find((l) => /^ {4}needs:/.test(l)), /\battest\b/, `${name} does not wait for attest`);
  }
});

test(`the gate in ${VALIDATE} runs the publish check whenever a variable is set`, () => {
  const { gate } = jobs(VALIDATE);
  const step = steps(gate).find((s) => /run: npm run publish:check/.test(s));
  assert.ok(step, `${VALIDATE}: the gate does not run npm run publish:check`);
  assert.match(step, /vars\.NPM_PUBLISH != '' \|\| vars\.GITHUB_PACKAGES_PUBLISH != ''/);
  assert.match(step, /NPM_PUBLISH: \$\{\{ vars\.NPM_PUBLISH \}\}/);
  assert.match(step, /GITHUB_PACKAGES_PUBLISH: \$\{\{ vars\.GITHUB_PACKAGES_PUBLISH \}\}/);
  assert.match(step, /REPO_PRIVATE: \$\{\{ github\.event\.repository\.private \}\}/);
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['publish:check'], 'node tools/check-publish.mjs');
});
