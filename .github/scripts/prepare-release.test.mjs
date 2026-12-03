import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertPackageVersions,
  assertVersionFilesOnly,
  bumpVersion,
  compareVersions,
  formatReleasePullRequest,
  parseReleaseVersion,
  pullsInRange,
  releaseBranchName,
  releaseCommitMessage,
  releasePullTitle,
  remoteHasRef,
  resolveNextVersion,
  runPrepareRelease,
  selectLatestTag,
} from './prepare-release.mjs'

test('bumps a semantic version by patch, minor, or major', () => {
  assert.equal(bumpVersion('1.4.0', 'patch'), '1.4.1')
  assert.equal(bumpVersion('1.4.9', 'patch'), '1.4.10')
  assert.equal(bumpVersion('1.4.0', 'minor'), '1.5.0')
  assert.equal(bumpVersion('1.9.2', 'minor'), '1.10.0')
  assert.equal(bumpVersion('1.4.9', 'major'), '2.0.0')
  assert.equal(bumpVersion('0.9.9', 'major'), '1.0.0')
  assert.equal(bumpVersion('0.0.0', 'patch'), '0.0.1')
  assert.throws(() => bumpVersion('1.4.0', 'PATCH'), /Invalid bump "PATCH"/)
  assert.throws(() => bumpVersion('1.4', 'patch'), /Invalid version "1.4". Expected X.Y.Z./)
  assert.throws(() => bumpVersion('v1.4.0', 'patch'), /Invalid version "v1.4.0"/)
})

test('compares numeric versions and ignores leading v only on tags', () => {
  assert.equal(compareVersions('1.4.0', '1.4.0'), 0)
  assert.ok(compareVersions('1.4.1', '1.4.0') > 0)
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.ok(compareVersions('2.0.0', '1.9.9') > 0)
  assert.ok(compareVersions('1.4.0', '1.4.1') < 0)
  assert.throws(() => compareVersions('1.4.0', '1.4'), /Expected X.Y.Z/)
})

test('an explicit version overrides the bump and must be greater', () => {
  assert.equal(
    resolveNextVersion({ current: '1.4.0', bump: 'minor', version: '1.4.2' }),
    '1.4.2'
  )
  assert.equal(resolveNextVersion({ current: '1.4.0', bump: 'major', version: '  2.1.0  ' }), '2.1.0')
  assert.equal(resolveNextVersion({ current: '1.4.0', bump: 'major', version: '   ' }), '2.0.0')
  assert.equal(resolveNextVersion({ current: '1.4.0', bump: '', version: '' }), '1.4.1')
  assert.equal(resolveNextVersion({ current: '1.4.0' }), '1.4.1')

  assert.throws(
    () => resolveNextVersion({ current: '1.4.0', bump: 'minor', version: '1.4.0' }),
    /Version 1\.4\.0 is not greater than the current version 1\.4\.0/
  )
  assert.throws(
    () => resolveNextVersion({ current: '1.4.0', bump: 'major', version: '1.3.9' }),
    /Version 1\.3\.9 is not greater than the current version 1\.4\.0/
  )
  assert.throws(
    () => resolveNextVersion({ current: '1.4.0', version: 'v1.5.0' }),
    /Invalid version "v1.5.0". Expected X.Y.Z./
  )
  assert.throws(
    () => resolveNextVersion({ current: '1.4.0', version: '1.5' }),
    /Invalid version "1.5". Expected X.Y.Z./
  )
  assert.throws(
    () => resolveNextVersion({ current: '1.4.0-beta.1', bump: 'patch' }),
    /Invalid version "1.4.0-beta.1"/
  )
})

test('package versions must both be the same X.Y.Z', () => {
  assert.equal(assertPackageVersions('1.4.0', '1.4.0'), '1.4.0')
  assert.throws(
    () => assertPackageVersions('1.4.0', '1.3.1'),
    /Version mismatch: backend\/package.json is 1\.4\.0 and frontend\/package.json is 1\.3\.1\./
  )
  assert.throws(
    () => assertPackageVersions('1.4.0-beta.1', '1.4.0-beta.1'),
    /Invalid version in backend\/package.json.*Expected X\.Y\.Z/
  )
  assert.throws(
    () => assertPackageVersions('1.4.0', 'v1.4.0'),
    /Invalid version in frontend\/package.json/
  )
})

test('the latest tag is the greatest stable vX.Y.Z tag', () => {
  assert.equal(
    selectLatestTag(['v1.3.0', 'v1.9.0', 'v1.10.0', 'v1.4.0', 'v1.10.0-beta', 'nightly', 'v1.2']),
    'v1.10.0'
  )
  assert.equal(selectLatestTag(['v1.4.0-rc.1', '']), null)
  assert.equal(selectLatestTag('v1.4.0'), null)
  assert.equal(parseReleaseVersion('1.10.0').minor, 10)
})

test('release names are derived only from X.Y.Z', () => {
  assert.equal(releaseBranchName('1.4.1'), 'chore/release-v1.4.1')
  assert.equal(releaseCommitMessage('1.4.1'), 'chore: release v1.4.1')
  assert.equal(releasePullTitle('1.4.1'), 'Release: v1.4.1')
  assert.throws(() => releaseBranchName('v1.4.1'), /Expected X.Y.Z/)
})

test('remote ref checks accept only the exact tag or branch', () => {
  const output = [
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\trefs/tags/v1.4.1',
    'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\trefs/tags/v1.4.1^{}',
    'cccccccccccccccccccccccccccccccccccccccc\trefs/tags/v1.4.10',
  ].join('\n')
  assert.equal(remoteHasRef(output, 'refs/tags/v1.4.1'), true)
  assert.equal(remoteHasRef(output, 'refs/tags/v1.4.10'), true)
  assert.equal(remoteHasRef(output, 'refs/tags/v1.4.2'), false)
  assert.equal(remoteHasRef('', 'refs/tags/v1.4.1'), false)
})

test('only the two package.json files may change', () => {
  assert.doesNotThrow(() =>
    assertVersionFilesOnly(' M backend/package.json\n M frontend/package.json\n')
  )
  assert.doesNotThrow(() =>
    assertVersionFilesOnly('M  frontend/package.json\nM  backend/package.json')
  )
  assert.throws(
    () => assertVersionFilesOnly(' M backend/package.json\n M frontend/pnpm-lock.yaml\n'),
    /lockfiles stay unchanged/
  )
  assert.throws(() => assertVersionFilesOnly(''), /lockfiles stay unchanged/)
  assert.throws(
    () => assertVersionFilesOnly(' M backend/package.json\n'),
    /Got: backend\/package.json/
  )
})

test('keeps pull requests whose merge commit is in the tag range', () => {
  const older = 'a'.repeat(40)
  const newer = 'b'.repeat(40)
  const outside = 'c'.repeat(40)
  const pulls = pullsInRange(
    [
      {
        number: 64,
        title: 'feat: shelves',
        mergedAt: '2026-12-03T02:00:00Z',
        mergeCommit: { oid: newer },
      },
      {
        number: 65,
        title: 'fix: reader width',
        mergedAt: '2026-12-03T01:00:00Z',
        mergeCommit: { oid: older },
      },
      {
        number: 63,
        title: 'Release: v1.4.0',
        mergedAt: '2026-12-02T16:21:26Z',
        merge_commit_sha: outside,
      },
      { number: 70, title: 'missing sha', mergedAt: '2026-12-03T03:00:00Z', mergeCommit: null },
    ],
    [newer, older.toUpperCase()]
  )

  assert.deepEqual(
    pulls.map(pull => pull.number),
    [65, 64]
  )
})

test('formats a release pull request in the v1.4.0 style', () => {
  const body = formatReleasePullRequest({
    repo: 'brickgale/yomiru',
    current: '1.4.0',
    version: '1.4.1',
    previousTag: 'v1.4.0',
    pulls: [
      { number: 64, title: 'feat: shelves', mergedAt: '2026-12-03T01:00:00Z' },
      {
        number: 65,
        title: 'fix: reader\nwidth',
        mergedAt: '2026-12-03T02:00:00Z',
      },
    ],
  })

  assert.match(body, /^## Highlights\n/)
  assert.match(body, /Replace this placeholder with the highlights for v1\.4\.1/)
  assert.match(
    body,
    /Bump `backend\/package\.json` and `frontend\/package\.json` from 1\.4\.0 to 1\.4\.1\. Lockfiles are unchanged\. This PR does not tag or publish a GitHub Release\./
  )
  assert.match(
    body,
    /Merging this pull request publishes the annotated tag `v1\.4\.1` and the GitHub Release `v1\.4\.1`\./
  )
  assert.match(body, /Changes on `main` since `v1\.4\.0`:/)
  assert.match(
    body,
    /- feat: shelves \(\[#64\]\(https:\/\/github\.com\/brickgale\/yomiru\/pull\/64\)\)/
  )
  assert.match(body, /- fix: reader width \(\[#65\]\(https:\/\/github\.com\/brickgale\/yomiru\/pull\/65\)\)/)
  assert.match(
    body,
    /\*\*Full Changelog\*\*: https:\/\/github\.com\/brickgale\/yomiru\/compare\/v1\.4\.0\.\.\.main\n$/
  )
})

test('omits the compare link when there is no previous tag', () => {
  const body = formatReleasePullRequest({
    repo: 'brickgale/yomiru',
    current: '0.0.0',
    version: '0.1.0',
    previousTag: null,
    pulls: [],
  })
  assert.match(body, /No previous `v\*` tag was found/)
  assert.equal(body.includes('compare/'), false)
  assert.match(body, /No merged pull requests found/)
})

function prepareHarness({
  files = { backend: '1.4.0', frontend: '1.4.0' },
  tags = ['v1.3.1', 'v1.4.0', 'v1.4.0-beta'],
  remoteTags = [],
  remoteBranches = [],
  commits = ['b'.repeat(40)],
  merged = [
    {
      number: 64,
      title: 'feat: shelves',
      mergedAt: '2026-12-03T01:00:00Z',
      mergeCommit: { oid: 'b'.repeat(40) },
    },
    {
      number: 63,
      title: 'Release: v1.4.0',
      mergedAt: '2026-12-02T16:21:26Z',
      mergeCommit: { oid: 'a'.repeat(40) },
    },
  ],
  porcelain = ' M backend/package.json\n M frontend/package.json\n',
  repo = 'brickgale/yomiru',
  bump = 'patch',
  version = '',
} = {}) {
  const calls = []
  const filesWritten = []

  function runCommand(command, args) {
    calls.push([command, ...args])
    if (command === 'git' && args[0] === 'fetch') return ''
    if (command === 'git' && args[0] === 'checkout' && args[1] === '--detach') return ''
    if (command === 'git' && args[0] === 'checkout' && args[1] === '-b') return ''
    if (command === 'git' && args[0] === 'ls-remote') {
      const ref = args[3]
      const names = args[1] === '--tags' ? remoteTags : remoteBranches
      const hit = names.some(name => ref === `refs/tags/${name}` || ref === `refs/heads/${name}`)
      return hit ? `${'d'.repeat(40)}\t${ref}` : ''
    }
    if (command === 'git' && args[0] === 'tag') return tags.join('\n')
    if (command === 'git' && args[0] === 'log') return commits.join('\n')
    if (command === 'git' && args[0] === 'config') return ''
    if (command === 'git' && args[0] === 'status') return porcelain
    if (command === 'git' && args[0] === 'add') return ''
    if (command === 'git' && args[0] === 'commit') return ''
    if (command === 'git' && args[0] === 'push') {
      assert.match(args[2], /^HEAD:refs\/heads\/chore\/release-v[0-9]+\.[0-9]+\.[0-9]+$/)
      return ''
    }
    if (command === 'node' && args[0] === 'sync-version.js') return ''
    if (command === 'gh' && args[0] === 'pr' && args[1] === 'list') return JSON.stringify(merged)
    if (command === 'gh' && args[0] === 'pr' && args[1] === 'create') {
      return 'https://github.com/brickgale/yomiru/pull/99'
    }
    if (command === 'gh' && args[0] === 'workflow') return ''
    throw new Error(`unexpected ${command} ${args.join(' ')}`)
  }

  function readFile(file) {
    const ready = calls.some(
      call => call[0] === 'git' && call[1] === 'checkout' && call[2] === '--detach'
    )
    if (!ready) throw new Error(`read ${file} before origin/main was checked out`)
    if (file === 'backend/package.json') return JSON.stringify({ version: files.backend })
    if (file === 'frontend/package.json') return JSON.stringify({ version: files.frontend })
    throw new Error(`missing ${file}`)
  }

  return {
    calls,
    filesWritten,
    options: {
      cwd: '/repo',
      env: {
        GITHUB_REPOSITORY: repo,
        PREPARE_BUMP: bump,
        PREPARE_VERSION: version,
        GH_TOKEN: 'ghs_testtoken',
      },
      runCommand,
      readFile,
      writeFile(file, contents) {
        filesWritten.push([file, contents])
      },
      log() {},
    },
  }
}

function mutations(calls) {
  return calls.filter(call => {
    if (call[0] === 'git' && (call[1] === 'commit' || call[1] === 'push' || call[1] === 'tag')) {
      return true
    }
    if (call[0] === 'git' && call[1] === 'checkout' && call[2] === '-b') return true
    return call[0] === 'gh' && (call[1] === 'pr' || call[1] === 'workflow') && call[2] !== 'list'
  })
}

test('a patch release opens a pull request and dispatches CI', () => {
  const release = prepareHarness()
  const result = runPrepareRelease(release.options)

  assert.equal(result.version, '1.4.1')
  assert.equal(result.tag, 'v1.4.1')
  assert.equal(result.branch, 'chore/release-v1.4.1')
  assert.equal(result.pullRequest, 'https://github.com/brickgale/yomiru/pull/99')
  assert.match(result.body, /feat: shelves \(\[#64\]\(https:\/\/github\.com\/brickgale\/yomiru\/pull\/64\)\)/)
  assert.equal(result.body.includes('#63'), false)
  assert.match(result.body, /compare\/v1\.4\.0\.\.\.main/)

  assert.deepEqual(
    release.calls.find(call => call[0] === 'node'),
    ['node', 'sync-version.js', '1.4.1']
  )
  assert.deepEqual(
    release.calls.find(call => call[0] === 'git' && call[1] === 'commit'),
    ['git', 'commit', '-m', 'chore: release v1.4.1']
  )
  assert.deepEqual(
    release.calls.find(call => call[0] === 'git' && call[1] === 'push'),
    ['git', 'push', 'origin', 'HEAD:refs/heads/chore/release-v1.4.1']
  )
  const created = release.calls.find(call => call[0] === 'gh' && call[1] === 'pr' && call[2] === 'create')
  assert.ok(created.includes('--base'))
  assert.ok(created.includes('main'))
  assert.ok(created.includes('--head'))
  assert.ok(created.includes('chore/release-v1.4.1'))
  assert.ok(created.includes('--title'))
  assert.ok(created.includes('Release: v1.4.1'))
  assert.deepEqual(
    release.calls.find(call => call[0] === 'gh' && call[1] === 'workflow'),
    ['gh', 'workflow', 'run', 'ci.yml', '--ref', 'chore/release-v1.4.1']
  )
  assert.equal(release.filesWritten.length, 1)
  assert.equal(release.filesWritten[0][1], result.body)
  assert.equal(
    release.calls.some(call => call.includes('refs/heads/main') && call[1] === 'push'),
    false
  )
})

test('an explicit version is used and the bump is ignored', () => {
  const release = prepareHarness({ bump: 'major', version: '1.6.0' })
  const result = runPrepareRelease(release.options)
  assert.equal(result.version, '1.6.0')
  assert.equal(result.branch, 'chore/release-v1.6.0')
  assert.ok(release.calls.some(call => call[0] === 'node' && call[2] === '1.6.0'))
})

test('a version mismatch fails before a branch, commit, or pull request', () => {
  const mismatch = prepareHarness({ files: { backend: '1.4.0', frontend: '1.3.1' } })
  assert.throws(() => runPrepareRelease(mismatch.options), /Version mismatch:/)
  assert.deepEqual(mutations(mismatch.calls), [])
})

test('a version that is not greater fails before a branch is created', () => {
  const same = prepareHarness({ version: '1.4.0' })
  assert.throws(() => runPrepareRelease(same.options), /not greater than the current version/)
  assert.deepEqual(mutations(same.calls), [])
})

test('an existing tag fails before a branch is created', () => {
  const tagged = prepareHarness({ remoteTags: ['v1.4.1'] })
  assert.throws(() => runPrepareRelease(tagged.options), /Tag v1\.4\.1 already exists/)
  assert.deepEqual(mutations(tagged.calls), [])
})

test('an existing release branch fails before it is checked out', () => {
  const existing = prepareHarness({ remoteBranches: ['chore/release-v1.4.1'] })
  assert.throws(() => runPrepareRelease(existing.options), /Branch chore\/release-v1\.4\.1 already exists/)
  assert.equal(
    existing.calls.some(call => call[1] === 'checkout' && call[2] === '-b'),
    false
  )
})

test('a lockfile change is not committed or pushed', () => {
  const dirty = prepareHarness({
    porcelain: ' M backend/package.json\n M frontend/package.json\n M frontend/pnpm-lock.yaml\n',
  })
  assert.throws(() => runPrepareRelease(dirty.options), /lockfiles stay unchanged/)
  assert.equal(
    dirty.calls.some(call => call[0] === 'git' && (call[1] === 'commit' || call[1] === 'push')),
    false
  )
})

test('other repositories are refused', () => {
  const fork = prepareHarness({ repo: 'example/yomiru' })
  assert.throws(() => runPrepareRelease(fork.options), /Refusing to prepare a release for example\/yomiru/)
  assert.deepEqual(fork.calls, [])
})
