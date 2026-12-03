import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const REPOSITORY = 'brickgale/yomiru'
const RELEASE_VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/
const TAG_NAME = /^v[0-9]+\.[0-9]+\.[0-9]+$/

function redact(text) {
  return text
    .replace(/ghs_[A-Za-z0-9_]+/g, 'ghs_[redacted]')
    .replace(/github_pat_[A-Za-z0-9_]+/g, 'github_pat_[redacted]')
    .replace(/x-access-token:[^@\s]+/g, 'x-access-token:[redacted]')
}

function runCommand(command, args, { cwd, env }) {
  try {
    return execFileSync(command, args, {
      cwd,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch (error) {
    const stderr = error.stderr?.toString().trim() ?? ''
    const stdout = error.stdout?.toString().trim() ?? ''
    const detail = redact(stderr || stdout)
    const failure = new Error(
      `${command} ${args.join(' ')} failed${detail ? `: ${detail}` : ''}`
    )
    failure.cause = error
    throw failure
  }
}

function commandOk(command, args, { cwd, env }) {
  try {
    execFileSync(command, args, {
      cwd,
      env,
      stdio: 'ignore',
    })
    return true
  } catch {
    return false
  }
}

function headBranch(pull) {
  if (typeof pull?.head?.ref === 'string') return pull.head.ref
  if (typeof pull?.headRefName === 'string') return pull.headRefName
  return ''
}

function baseBranch(pull) {
  if (typeof pull?.base?.ref === 'string') return pull.base.ref
  if (typeof pull?.baseRefName === 'string') return pull.baseRefName
  return ''
}

export function isReleasePull(pull) {
  const title = typeof pull?.title === 'string' ? pull.title.trim() : ''
  const branch = headBranch(pull)
  if (title.startsWith('Release:')) return true
  if (title.startsWith('chore: release')) return true
  return branch.startsWith('chore/release-v')
}

function isMergedIntoMain(pull) {
  if (baseBranch(pull) !== 'main') return false
  if (typeof pull?.merged_at === 'string' && pull.merged_at.length > 0) return true
  if (pull?.merged === true) return true
  return pull?.state === 'MERGED'
}

export function selectReleasePulls(pulls) {
  if (!Array.isArray(pulls)) {
    throw new Error('Pull request lookup did not return a list.')
  }
  return pulls.filter(pull => isMergedIntoMain(pull) && isReleasePull(pull))
}

function formatVersion(version) {
  return typeof version === 'string' ? JSON.stringify(version) : String(version)
}

export function assertReleaseVersion(backendVersion, frontendVersion) {
  if (typeof backendVersion !== 'string' || !RELEASE_VERSION.test(backendVersion)) {
    throw new Error(
      `Invalid version in backend/package.json (${formatVersion(backendVersion)}). Expected X.Y.Z. Refusing to tag.`
    )
  }
  if (typeof frontendVersion !== 'string' || !RELEASE_VERSION.test(frontendVersion)) {
    throw new Error(
      `Invalid version in frontend/package.json (${formatVersion(frontendVersion)}). Expected X.Y.Z. Refusing to tag.`
    )
  }
  if (backendVersion !== frontendVersion) {
    throw new Error(
      `Version mismatch: backend/package.json is ${backendVersion} and frontend/package.json is ${frontendVersion}. Refusing to tag.`
    )
  }
  return backendVersion
}

export function tagPushRefspec(tag) {
  if (!TAG_NAME.test(tag)) {
    throw new Error(`Refusing to push unexpected ref '${tag}'.`)
  }
  return `refs/tags/${tag}`
}

export function planRelease({ tag, sha, existingSha, releaseExists }) {
  const here = sha.toLowerCase()
  const existing = existingSha ? existingSha.toLowerCase() : null

  if (existing && existing !== here) {
    return {
      action: 'fail',
      createTag: false,
      createRelease: false,
      message: `Refusing to move ${tag} from ${existingSha} to ${sha}.`,
    }
  }

  if (!existing && releaseExists) {
    return {
      action: 'fail',
      createTag: false,
      createRelease: false,
      message: `GitHub Release ${tag} already exists, but tag ${tag} is not on ${sha}. Refusing to create or move a tag.`,
    }
  }

  if (existing === here && releaseExists) {
    return { action: 'noop', createTag: false, createRelease: false }
  }

  return {
    action: 'publish',
    createTag: existing !== here,
    createRelease: !releaseExists,
  }
}

function skipMessage(pulls, sha) {
  const merged = Array.isArray(pulls) ? pulls.filter(isMergedIntoMain) : []
  if (merged.length === 0) {
    return `Skipping release: no merged pull request into main is associated with ${sha}.`
  }
  const described = merged
    .map(pull => {
      const number = pull.number ?? '?'
      const title = typeof pull.title === 'string' ? pull.title : ''
      const branch = headBranch(pull) || 'unknown branch'
      return `#${number} ${title} (${branch})`
    })
    .join(', ')
  return `Skipping release: merged pull request is not a release PR: ${described}.`
}

function readPackageVersion(readFile, file) {
  let parsed
  try {
    parsed = JSON.parse(readFile(file))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not read ${file}: ${message}`)
  }
  if (!parsed || typeof parsed !== 'object' || !('version' in parsed)) {
    throw new Error(`Could not read version from ${file}. Refusing to tag.`)
  }
  return parsed.version
}

function parsePullList(raw, label) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`${label} returned invalid JSON.`)
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${label} did not return a list.`)
  }
  return parsed
}

function pullsForCommit(sha, repo, run) {
  const raw = run('gh', [
    'api',
    '--method',
    'GET',
    `repos/${repo}/commits/${sha}/pulls?per_page=100`,
    '-H',
    'Accept: application/vnd.github+json',
  ])
  return parsePullList(raw, 'Pull request lookup')
}

// Squash and rebase merges are absent from commits/{sha}/pulls. GitHub still
// records that commit as the pull request's merge_commit_sha. One page of
// recently updated closed pull requests is enough: the merge that produced
// this push is the most recently updated.
export function closedPullsPath(repo) {
  return `repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100`
}

function recentlyClosedPulls(repo, run) {
  const raw = run('gh', [
    'api',
    '--method',
    'GET',
    closedPullsPath(repo),
    '-H',
    'Accept: application/vnd.github+json',
  ])
  return parsePullList(raw, 'Closed pull request lookup')
}

export function pullsMatchingMergeCommit(pulls, sha) {
  if (!Array.isArray(pulls)) {
    throw new Error('Closed pull request lookup did not return a list.')
  }
  const target = String(sha).toLowerCase()
  return pulls.filter(pull => {
    const mergeSha =
      typeof pull?.merge_commit_sha === 'string' ? pull.merge_commit_sha.toLowerCase() : ''
    return mergeSha === target && isMergedIntoMain(pull)
  })
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

// The merge commit association can lag the push event by a few seconds.
const LOOKUP_ATTEMPTS = 4
const LOOKUP_DELAY_MS = 2000

function resolvePulls(sha, repo, run, log, { attempts, delayMs, sleep }) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const associated = pullsForCommit(sha, repo, run)
    if (associated.length > 0) return associated

    if (attempt === 1) {
      log(
        `No pull request is associated with ${sha}. Checking recently updated closed pull requests for merge commit ${sha}.`
      )
    }
    const matched = pullsMatchingMergeCommit(recentlyClosedPulls(repo, run), sha)
    if (matched.length > 0) return matched
    if (attempt < attempts) sleep(delayMs)
  }
  return []
}

function tagCommit(tag, run) {
  try {
    return run('git', ['rev-parse', `${tag}^{}`])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/unknown revision|Needed a single revision|not a valid object name/i.test(message)) {
      return null
    }
    throw error
  }
}

function configureGitIdentity(run) {
  run('git', ['config', 'user.name', 'github-actions[bot]'])
  run('git', [
    'config',
    'user.email',
    '41898282+github-actions[bot]@users.noreply.github.com',
  ])
  run('git', ['config', 'tag.gpgsign', 'false'])
}

function createAnnotatedTag(tag, sha, run) {
  run('git', ['tag', '-a', tag, '-m', tag, sha])
  const kind = run('git', ['cat-file', '-t', tag])
  if (kind !== 'tag') {
    throw new Error(`Expected an annotated tag ${tag}, but git reports '${kind}'.`)
  }
  const pointed = run('git', ['rev-parse', `${tag}^{}`])
  if (pointed.toLowerCase() !== sha.toLowerCase()) {
    throw new Error(`Tag ${tag} points at ${pointed}, not ${sha}.`)
  }
  // Push the tag ref only. Never push HEAD or main.
  run('git', ['push', 'origin', tagPushRefspec(tag)])
}

export function runRelease(options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const env = options.env ?? process.env
  const run = (command, args) => (options.runCommand ?? runCommand)(command, args, { cwd, env })
  const ok = (command, args) => (options.commandOk ?? commandOk)(command, args, { cwd, env })
  const log = options.log ?? (message => console.log(message))
  const readFile =
    options.readFile ?? (file => readFileSync(path.resolve(cwd, file), 'utf8'))

  const repo = env.GITHUB_REPOSITORY
  const sha = env.GITHUB_SHA

  if (!repo || !sha) {
    throw new Error('GITHUB_REPOSITORY and GITHUB_SHA are required.')
  }
  if (!/^[0-9a-f]{40}$/i.test(sha)) {
    throw new Error('GITHUB_SHA is not a commit sha.')
  }
  if (repo !== REPOSITORY) {
    log(`Skipping release for ${repo}.`)
    return { action: 'skipped', reason: 'repository' }
  }

  const pulls = resolvePulls(sha, repo, run, log, {
    attempts: options.lookupAttempts ?? LOOKUP_ATTEMPTS,
    delayMs: options.lookupDelayMs ?? LOOKUP_DELAY_MS,
    sleep: options.sleep ?? sleepSync,
  })
  const releasePulls = selectReleasePulls(pulls)
  if (releasePulls.length === 0) {
    log(skipMessage(pulls, sha))
    return { action: 'skipped', reason: 'not-release' }
  }

  for (const pull of releasePulls) {
    log(`Release pull request #${pull.number}: ${pull.title} (${headBranch(pull)})`)
  }

  const version = assertReleaseVersion(
    readPackageVersion(readFile, 'backend/package.json'),
    readPackageVersion(readFile, 'frontend/package.json')
  )
  const tag = `v${version}`

  run('git', ['fetch', 'origin', '+refs/tags/*:refs/tags/*'])
  const existingSha = tagCommit(tag, run)
  const releaseExists = ok('gh', ['release', 'view', tag])
  const plan = planRelease({ tag, sha, existingSha, releaseExists })

  if (plan.action === 'fail') {
    throw new Error(plan.message)
  }

  if (plan.action === 'noop') {
    log(`${tag} and its GitHub Release already point at ${sha}.`)
    return { action: 'noop', tag, version }
  }

  if (plan.createTag) {
    configureGitIdentity(run)
    createAnnotatedTag(tag, sha, run)
    log(`Created annotated tag ${tag} at ${sha}.`)
  }

  if (plan.createRelease) {
    run('gh', ['release', 'create', tag, '--target', sha, '--title', tag, '--generate-notes'])
    log(`Created GitHub Release ${tag}.`)
  }

  return {
    action: 'released',
    tag,
    version,
    createdTag: plan.createTag,
    createdRelease: plan.createRelease,
  }
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  try {
    runRelease()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
