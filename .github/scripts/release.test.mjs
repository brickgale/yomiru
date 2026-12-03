import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertReleaseVersion,
  closedPullsPath,
  isReleasePull,
  planRelease,
  pullsMatchingMergeCommit,
  runRelease,
  selectReleasePulls,
  tagPushRefspec,
} from './release.mjs'

const SHA = 'a'.repeat(40)
const OTHER = 'b'.repeat(40)

test('recognizes release titles and release branches only', () => {
  assert.equal(
    isReleasePull({ title: 'Release: v1.4.0', head: { ref: 'release/1.4.0' } }),
    true
  )
  assert.equal(
    isReleasePull({ title: '  Release: v1.4.0', head: { ref: 'chore/docs' } }),
    true
  )
  assert.equal(
    isReleasePull({
      title: 'chore: release v1.3.1',
      head: { ref: 'chore/release-v1.3.1' },
    }),
    true
  )
  assert.equal(
    isReleasePull({ title: 'chore: refresh screenshots', head: { ref: 'chore/release-v2.0.0' } }),
    true
  )
  assert.equal(
    isReleasePull({
      title: 'ci: add GitHub Actions CI and release automation',
      head: { ref: 'cursor/ci-release-workflows-bf94' },
    }),
    false
  )
  assert.equal(
    isReleasePull({
      title: 'feat: profiles with PIN lock, sidebar switcher and continue reading',
      head: { ref: 'feat/3-sidebar-profile-switcher' },
    }),
    false
  )
  assert.equal(isReleasePull({ title: 'release: v1.4.0', head: { ref: 'release/v1.4.0' } }), false)
  assert.equal(isReleasePull({ title: 'Release : v1.4.0', head: { ref: 'chore/version' } }), false)
  assert.equal(isReleasePull({ title: 'chore: something', head: { ref: 'chore/release-1.4.0' } }), false)
})

test('selects only release pull requests merged into main', () => {
  const pulls = [
    {
      number: 54,
      title: 'feat: profiles with PIN lock',
      state: 'closed',
      merged_at: '2026-11-28T16:44:25Z',
      base: { ref: 'main' },
      head: { ref: 'feat/3-sidebar-profile-switcher' },
    },
    {
      number: 58,
      title: 'chore: release v1.3.1',
      state: 'closed',
      merged_at: '2026-12-02T12:09:49Z',
      base: { ref: 'main' },
      head: { ref: 'chore/release-v1.3.1' },
    },
    {
      number: 70,
      title: 'Release: v9.9.9',
      state: 'closed',
      merged_at: null,
      base: { ref: 'main' },
      head: { ref: 'chore/release-v9.9.9' },
    },
    {
      number: 71,
      title: 'Release: v1.4.0',
      state: 'closed',
      merged_at: '2026-12-03T00:00:00Z',
      base: { ref: 'dev' },
      head: { ref: 'chore/release-v1.4.0' },
    },
  ]

  assert.deepEqual(
    selectReleasePulls(pulls).map(pull => pull.number),
    [58]
  )
})

test('requires both package versions to be the same X.Y.Z', () => {
  assert.equal(assertReleaseVersion('1.4.0', '1.4.0'), '1.4.0')

  assert.throws(
    () => assertReleaseVersion('1.4.0', '1.3.1'),
    /Version mismatch: backend\/package.json is 1\.4\.0 and frontend\/package.json is 1\.3\.1\. Refusing to tag\./
  )
  assert.throws(
    () => assertReleaseVersion('1.4.0-beta.1', '1.4.0-beta.1'),
    /Invalid version in backend\/package.json.*Refusing to tag/
  )
  assert.throws(
    () => assertReleaseVersion('v1.4.0', 'v1.4.0'),
    /Invalid version in backend\/package.json.*Refusing to tag/
  )
})

test('plans an annotated publish, a no-op, or a hard stop', () => {
  assert.deepEqual(
    planRelease({ tag: 'v1.4.0', sha: SHA, existingSha: null, releaseExists: false }),
    { action: 'publish', createTag: true, createRelease: true }
  )
  assert.deepEqual(
    planRelease({ tag: 'v1.4.0', sha: SHA, existingSha: SHA, releaseExists: false }),
    { action: 'publish', createTag: false, createRelease: true }
  )
  assert.deepEqual(
    planRelease({ tag: 'v1.4.0', sha: SHA, existingSha: SHA, releaseExists: true }),
    { action: 'noop', createTag: false, createRelease: false }
  )

  const moved = planRelease({
    tag: 'v1.3.1',
    sha: SHA,
    existingSha: OTHER,
    releaseExists: true,
  })
  assert.equal(moved.action, 'fail')
  assert.equal(moved.createTag, false)
  assert.equal(moved.createRelease, false)
  assert.match(moved.message, new RegExp(`Refusing to move v1\\.3\\.1 from ${OTHER} to ${SHA}`))
})

test('tag push refspec is only the version tag', () => {
  assert.equal(tagPushRefspec('v1.3.1'), 'refs/tags/v1.3.1')
  assert.throws(() => tagPushRefspec('main'), /Refusing to push unexpected ref/)
  assert.throws(() => tagPushRefspec('refs/heads/main'), /Refusing to push unexpected ref/)
  assert.throws(() => tagPushRefspec('v1.3.1-beta.1'), /Refusing to push unexpected ref/)
})

function harness({
  pulls,
  closedPulls = [],
  files = {
    'backend/package.json': { version: '2.0.0' },
    'frontend/package.json': { version: '2.0.0' },
  },
  tags = {},
  releases = [],
  repo = 'brickgale/yomiru',
  sha = SHA,
  lookupAttempts = 1,
  lookupDelayMs = 2000,
} = {}) {
  const calls = []
  const sleeps = []
  const published = new Set(releases)
  const localTags = { ...tags }

  function runCommand(command, args) {
    calls.push([command, ...args])

    if (command === 'gh' && args[0] === 'api') {
      const endpoint = args.find(arg => typeof arg === 'string' && arg.startsWith('repos/'))
      if (endpoint.includes('/commits/')) {
        return JSON.stringify(typeof pulls === 'function' ? pulls() : pulls)
      }
      if (endpoint.includes('state=closed')) {
        const list = typeof closedPulls === 'function' ? closedPulls() : closedPulls
        return JSON.stringify(list)
      }
      throw new Error(`unexpected api ${endpoint}`)
    }
    if (command === 'git' && args[0] === 'fetch') return ''
    if (command === 'git' && args[0] === 'config') return ''
    if (command === 'git' && args[0] === 'rev-parse') {
      const tag = String(args[1]).replace(/\^\{\}$/, '')
      if (!(tag in localTags)) {
        throw new Error(`fatal: Needed a single revision`)
      }
      return localTags[tag]
    }
    if (command === 'git' && args[0] === 'tag') {
      assert.equal(args.includes('-f'), false)
      assert.deepEqual(args.slice(0, 2), ['tag', '-a'])
      localTags[args[2]] = args[5]
      return ''
    }
    if (command === 'git' && args[0] === 'cat-file') {
      return localTags[args[2]] ? 'tag' : 'commit'
    }
    if (command === 'git' && args[0] === 'push') {
      assert.match(args[2], /^refs\/tags\/v[0-9]+\.[0-9]+\.[0-9]+$/)
      return ''
    }
    if (command === 'gh' && args[0] === 'release' && args[1] === 'create') {
      published.add(args[2])
      return ''
    }
    throw new Error(`unexpected ${command} ${args.join(' ')}`)
  }

  function commandOk(command, args) {
    calls.push(['ok', command, ...args])
    return command === 'gh' && args[0] === 'release' && args[1] === 'view' && published.has(args[2])
  }

  function readFile(file) {
    if (!(file in files)) throw new Error(`missing ${file}`)
    return JSON.stringify(files[file])
  }

  return {
    calls,
    sleeps,
    localTags,
    published,
    options: {
      cwd: '/repo',
      env: { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GH_TOKEN: 'ghs_testtoken' },
      runCommand,
      commandOk,
      readFile,
      lookupAttempts,
      lookupDelayMs,
      sleep(ms) {
        sleeps.push(ms)
      },
      log() {},
    },
  }
}

function merged(pull) {
  return {
    number: 80,
    state: 'closed',
    merged_at: '2026-12-03T00:00:00Z',
    base: { ref: 'main' },
    head: { ref: 'chore/release-v2.0.0' },
    title: 'Release: v9.9.9',
    ...pull,
  }
}

function gitPushes(calls) {
  return calls.filter(call => call[0] === 'git' && call[1] === 'push')
}

function mutations(calls) {
  return calls.filter(call => {
    if (call[0] === 'git' && (call[1] === 'tag' || call[1] === 'push' || call[1] === 'commit')) {
      return true
    }
    return call[0] === 'gh' && call[1] === 'release' && call[2] === 'create'
  })
}

test('ordinary feature merges do not tag or publish', () => {
  const feature = harness({
    pulls: [
      merged({
        number: 62,
        title: 'ci: add GitHub Actions CI and release automation',
        head: { ref: 'cursor/ci-release-workflows-bf94' },
      }),
    ],
  })

  const result = runRelease(feature.options)
  assert.equal(result.action, 'skipped')
  assert.deepEqual(mutations(feature.calls), [])
  assert.equal(
    feature.calls.some(call => call[0] === 'git'),
    false
  )
  assert.equal(
    feature.calls.some(call =>
      call.some(arg => typeof arg === 'string' && arg.includes('state=closed'))
    ),
    false
  )
})

test('a direct push with no pull request does not publish', () => {
  const direct = harness({ pulls: [] })
  const result = runRelease(direct.options)
  assert.equal(result.action, 'skipped')
  assert.deepEqual(mutations(direct.calls), [])
  assert.ok(direct.calls.some(call => call.includes(closedPullsPath('brickgale/yomiru'))))
  assert.deepEqual(direct.sleeps, [])
})

test('a release uses package.json and ignores the version in the title', () => {
  const release = harness({ pulls: [merged()] })
  const result = runRelease(release.options)

  assert.deepEqual(result, {
    action: 'released',
    tag: 'v2.0.0',
    version: '2.0.0',
    createdTag: true,
    createdRelease: true,
  })
  assert.equal(release.localTags['v2.0.0'], SHA)
  assert.deepEqual(gitPushes(release.calls), [['git', 'push', 'origin', 'refs/tags/v2.0.0']])
  assert.ok(
    release.calls.some(
      call =>
        call[0] === 'gh' &&
        call[1] === 'release' &&
        call[2] === 'create' &&
        call[3] === 'v2.0.0' &&
        call.includes('--title') &&
        call.includes('v2.0.0') &&
        call.includes('--generate-notes') &&
        call.includes('--target') &&
        call.includes(SHA)
    )
  )
  assert.equal(
    release.calls.some(call => call.includes('v9.9.9') || call.includes('main')),
    false
  )
})

test('a version mismatch fails before any tag or push', () => {
  const mismatch = harness({
    pulls: [merged({ title: 'chore: release v1.4.0' })],
    files: {
      'backend/package.json': { version: '1.4.0' },
      'frontend/package.json': { version: '1.3.1' },
    },
  })

  assert.throws(() => runRelease(mismatch.options), /Version mismatch:.*Refusing to tag/)
  assert.deepEqual(mutations(mismatch.calls), [])
  assert.equal(
    mismatch.calls.some(call => call[0] === 'git'),
    false
  )
})

test('an existing tag on another commit is not moved', () => {
  const moved = harness({
    pulls: [merged()],
    tags: { 'v2.0.0': OTHER },
    releases: ['v2.0.0'],
  })

  assert.throws(
    () => runRelease(moved.options),
    new RegExp(`Refusing to move v2\\.0\\.0 from ${OTHER} to ${SHA}`)
  )
  assert.equal(moved.localTags['v2.0.0'], OTHER)
  assert.deepEqual(mutations(moved.calls), [])
})

test('an existing tag and release on this commit are left unchanged', () => {
  const same = harness({
    pulls: [merged()],
    tags: { 'v2.0.0': SHA },
    releases: ['v2.0.0'],
  })

  const result = runRelease(same.options)
  assert.equal(result.action, 'noop')
  assert.deepEqual(mutations(same.calls), [])
  assert.equal(same.localTags['v2.0.0'], SHA)
})

test('a tag that already points at this commit still publishes a missing release', () => {
  const partial = harness({
    pulls: [merged()],
    tags: { 'v2.0.0': SHA },
  })

  const result = runRelease(partial.options)
  assert.equal(result.createdTag, false)
  assert.equal(result.createdRelease, true)
  assert.deepEqual(gitPushes(partial.calls), [])
  assert.equal(
    partial.calls.some(call => call[0] === 'git' && call[1] === 'tag'),
    false
  )
})

test('other repositories are skipped', () => {
  const fork = harness({ pulls: [merged()], repo: 'example/yomiru' })
  const result = runRelease(fork.options)
  assert.equal(result.reason, 'repository')
  assert.deepEqual(fork.calls, [])
})

test('matches a pull request merged into main by its merge commit', () => {
  const pulls = [
    merged({ number: 63, merge_commit_sha: SHA.toUpperCase() }),
    merged({ number: 64, merge_commit_sha: OTHER }),
    merged({ number: 65, merge_commit_sha: SHA, base: { ref: 'dev' } }),
    {
      ...merged({ number: 66, merge_commit_sha: SHA }),
      merged_at: null,
      merged: false,
      state: 'closed',
    },
  ]

  assert.deepEqual(
    pullsMatchingMergeCommit(pulls, SHA).map(pull => pull.number),
    [63]
  )
  assert.throws(() => pullsMatchingMergeCommit(null, SHA), /did not return a list/)
})

test('a squash or rebase merge publishes when merge_commit_sha is the pushed commit', () => {
  const squash = harness({
    pulls: [],
    files: {
      'backend/package.json': { version: '1.4.0' },
      'frontend/package.json': { version: '1.4.0' },
    },
    closedPulls: [
      merged({
        number: 63,
        title: 'Release: v1.4.0',
        head: { ref: 'chore/release-v1.4.0' },
        merge_commit_sha: SHA,
      }),
      merged({
        number: 62,
        title: 'ci: add GitHub Actions CI and release automation',
        head: { ref: 'cursor/ci-release-workflows-bf94' },
        merge_commit_sha: OTHER,
      }),
    ],
  })

  const result = runRelease(squash.options)
  assert.deepEqual(result, {
    action: 'released',
    tag: 'v1.4.0',
    version: '1.4.0',
    createdTag: true,
    createdRelease: true,
  })
  assert.equal(squash.localTags['v1.4.0'], SHA)
  assert.deepEqual(gitPushes(squash.calls), [['git', 'push', 'origin', 'refs/tags/v1.4.0']])
  assert.deepEqual(squash.sleeps, [])
  assert.ok(squash.calls.some(call => call.includes(closedPullsPath('brickgale/yomiru'))))
})

test('a squash-merged feature pull request does not publish', () => {
  const feature = harness({
    pulls: [],
    closedPulls: [
      merged({
        number: 64,
        title: 'feat: shelves',
        head: { ref: 'feat/shelves' },
        merge_commit_sha: SHA,
      }),
    ],
  })

  const logs = []
  feature.options.log = message => logs.push(message)
  const result = runRelease(feature.options)
  assert.equal(result.action, 'skipped')
  assert.deepEqual(mutations(feature.calls), [])
  assert.match(logs.join('\n'), /not a release PR: #64 feat: shelves/)
})

test('retries while the squash merge commit association is still empty', () => {
  let closedCalls = 0
  const squash = harness({
    pulls: [],
    lookupAttempts: 3,
    files: {
      'backend/package.json': { version: '1.4.0' },
      'frontend/package.json': { version: '1.4.0' },
    },
    closedPulls() {
      closedCalls += 1
      if (closedCalls < 3) return []
      return [
        merged({
          number: 63,
          title: 'Release: v1.4.0',
          head: { ref: 'chore/release-v1.4.0' },
          merge_commit_sha: SHA,
        }),
      ]
    },
  })

  const result = runRelease(squash.options)
  assert.equal(result.action, 'released')
  assert.equal(result.tag, 'v1.4.0')
  assert.equal(closedCalls, 3)
  assert.deepEqual(squash.sleeps, [2000, 2000])
})

test('a squash-merged release does not move an existing tag', () => {
  const moved = harness({
    pulls: [],
    tags: { 'v1.4.0': OTHER },
    releases: ['v1.4.0'],
    files: {
      'backend/package.json': { version: '1.4.0' },
      'frontend/package.json': { version: '1.4.0' },
    },
    closedPulls: [
      merged({
        number: 63,
        title: 'chore: release v1.4.0',
        head: { ref: 'chore/release-v1.4.0' },
        merge_commit_sha: SHA,
      }),
    ],
  })

  assert.throws(
    () => runRelease(moved.options),
    new RegExp(`Refusing to move v1\\.4\\.0 from ${OTHER} to ${SHA}`)
  )
  assert.equal(moved.localTags['v1.4.0'], OTHER)
  assert.deepEqual(mutations(moved.calls), [])
})
