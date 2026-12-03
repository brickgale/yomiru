import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const REPOSITORY = 'brickgale/yomiru'
const RELEASE_VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/
const VERSION_FILES = ['backend/package.json', 'frontend/package.json']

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

function formatVersion(version) {
  return typeof version === 'string' ? JSON.stringify(version) : String(version)
}

export function parseReleaseVersion(version) {
  if (typeof version !== 'string' || !RELEASE_VERSION.test(version)) {
    throw new Error(`Invalid version ${formatVersion(version)}. Expected X.Y.Z.`)
  }
  const [major, minor, patch] = version.split('.').map(part => Number(part))
  return { major, minor, patch }
}

export function compareVersions(left, right) {
  const a = parseReleaseVersion(left)
  const b = parseReleaseVersion(right)
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  return a.patch - b.patch
}

export function bumpVersion(current, bump) {
  const parsed = parseReleaseVersion(current)
  if (bump === 'major') return `${parsed.major + 1}.0.0`
  if (bump === 'minor') return `${parsed.major}.${parsed.minor + 1}.0`
  if (bump === 'patch') return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`
  throw new Error(`Invalid bump ${formatVersion(bump)}. Expected patch, minor, or major.`)
}

export function resolveNextVersion({ current, bump, version }) {
  parseReleaseVersion(current)
  const explicit = typeof version === 'string' ? version.trim() : ''
  const kind = typeof bump === 'string' && bump.trim() ? bump.trim() : 'patch'
  const next = explicit ? explicit : bumpVersion(current, kind)
  // Validate an explicit version before comparing it. bumpVersion already did.
  parseReleaseVersion(next)
  if (compareVersions(next, current) <= 0) {
    throw new Error(`Version ${next} is not greater than the current version ${current}.`)
  }
  return next
}

export function assertPackageVersions(backendVersion, frontendVersion) {
  if (typeof backendVersion !== 'string' || !RELEASE_VERSION.test(backendVersion)) {
    throw new Error(
      `Invalid version in backend/package.json (${formatVersion(backendVersion)}). Expected X.Y.Z.`
    )
  }
  if (typeof frontendVersion !== 'string' || !RELEASE_VERSION.test(frontendVersion)) {
    throw new Error(
      `Invalid version in frontend/package.json (${formatVersion(frontendVersion)}). Expected X.Y.Z.`
    )
  }
  if (backendVersion !== frontendVersion) {
    throw new Error(
      `Version mismatch: backend/package.json is ${backendVersion} and frontend/package.json is ${frontendVersion}.`
    )
  }
  return backendVersion
}

export function selectLatestTag(names) {
  const stable = (Array.isArray(names) ? names : [])
    .map(name => (typeof name === 'string' ? name.trim() : ''))
    .filter(name => /^v[0-9]+\.[0-9]+\.[0-9]+$/.test(name))
  stable.sort((left, right) => compareVersions(right.slice(1), left.slice(1)))
  return stable[0] ?? null
}

export function releaseBranchName(version) {
  parseReleaseVersion(version)
  return `chore/release-v${version}`
}

export function releaseCommitMessage(version) {
  parseReleaseVersion(version)
  return `chore: release v${version}`
}

export function releasePullTitle(version) {
  parseReleaseVersion(version)
  return `Release: v${version}`
}

export function remoteHasRef(output, ref) {
  if (typeof output !== 'string' || typeof ref !== 'string' || ref.length === 0) return false
  return output.split('\n').some(line => {
    const found = line.split('\t')[1]
    return found === ref || found === `${ref}^{}`
  })
}

export function versionFileChanges(porcelain) {
  if (typeof porcelain !== 'string') {
    throw new Error('git status did not return text.')
  }
  return porcelain
    .split('\n')
    .map(line => line.trimEnd())
    .filter(line => line.length > 0)
    .map(line => {
      if (line.length < 4) {
        throw new Error(`Unexpected git status line '${line}'.`)
      }
      return line.slice(3)
    })
}

export function assertVersionFilesOnly(porcelain) {
  const files = versionFileChanges(porcelain).map(file => file.trim()).sort()
  const expected = [...VERSION_FILES].sort()
  if (files.length !== expected.length || files.some((file, index) => file !== expected[index])) {
    const found = files.join(', ') || '(no changes)'
    throw new Error(
      `Expected only backend/package.json and frontend/package.json to change, so lockfiles stay unchanged. Got: ${found}.`
    )
  }
}

function mergeCommitSha(pull) {
  if (typeof pull?.merge_commit_sha === 'string') return pull.merge_commit_sha
  if (typeof pull?.mergeCommit?.oid === 'string') return pull.mergeCommit.oid
  return ''
}

export function pullsInRange(pulls, commitShas) {
  if (!Array.isArray(pulls)) {
    throw new Error('Merged pull request lookup did not return a list.')
  }
  const wanted = new Set(
    [...(commitShas instanceof Set ? commitShas : commitShas ?? [])]
      .map(sha => String(sha).trim().toLowerCase())
      .filter(sha => sha.length > 0)
  )
  return pulls
    .filter(pull => {
      const sha = mergeCommitSha(pull).trim().toLowerCase()
      return sha.length > 0 && wanted.has(sha)
    })
    .sort((left, right) => String(left.mergedAt ?? '').localeCompare(String(right.mergedAt ?? '')))
}

export function formatReleasePullRequest({ repo, current, version, previousTag, pulls }) {
  parseReleaseVersion(current)
  parseReleaseVersion(version)
  if (!Array.isArray(pulls)) {
    throw new Error('Merged pull request lookup did not return a list.')
  }
  const tag = `v${version}`
  const lines = [
    '## Highlights',
    '',
    `<!-- Replace this placeholder with the highlights for ${tag}. -->`,
    '',
    '- _Add the release highlights here._',
    '',
    '## Summary',
    '',
    `Bump \`backend/package.json\` and \`frontend/package.json\` from ${current} to ${version}. Lockfiles are unchanged. This PR does not tag or publish a GitHub Release.`,
    '',
    `Merging this pull request publishes the annotated tag \`${tag}\` and the GitHub Release \`${tag}\`.`,
    '',
  ]

  if (previousTag) {
    lines.push(`Changes on \`main\` since \`${previousTag}\`:`, '')
  } else {
    lines.push('Changes on `main`:', '')
  }

  if (pulls.length === 0) {
    lines.push(
      previousTag
        ? `- No pull requests have merged since \`${previousTag}\`.`
        : '- No merged pull requests found.'
    )
  } else {
    for (const pull of pulls) {
      if (!Number.isInteger(pull?.number)) {
        throw new Error('A merged pull request is missing its number.')
      }
      const title = String(pull.title ?? '')
        .replace(/\s+/g, ' ')
        .trim()
      const url = `https://github.com/${repo}/pull/${pull.number}`
      lines.push(`- ${title} ([#${pull.number}](${url}))`)
    }
  }

  lines.push('')
  if (previousTag) {
    lines.push(`**Full Changelog**: https://github.com/${repo}/compare/${previousTag}...main`)
  } else {
    lines.push('No previous `v*` tag was found, so there is no Full Changelog compare link.')
  }
  lines.push('')
  return lines.join('\n')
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
    throw new Error(`Could not read version from ${file}.`)
  }
  return parsed.version
}

function configureGitIdentity(run) {
  run('git', ['config', 'user.name', 'github-actions[bot]'])
  run('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'])
  run('git', ['config', 'commit.gpgsign', 'false'])
}

function assertRemoteRefAbsent(run, flag, ref, message) {
  const output = run('git', ['ls-remote', flag, 'origin', ref])
  if (remoteHasRef(output, ref)) {
    throw new Error(message)
  }
}

function latestTag(run) {
  const raw = run('git', ['tag', '-l', 'v*'])
  return selectLatestTag(raw.split('\n'))
}

function commitsSince(previousTag, run) {
  const range = previousTag ? `${previousTag}..origin/main` : 'origin/main'
  const raw = run('git', ['log', '--format=%H', range])
  return raw
    .split('\n')
    .map(sha => sha.trim())
    .filter(sha => sha.length > 0)
}

function mergedPulls(repo, run) {
  const raw = run('gh', [
    'pr',
    'list',
    '--repo',
    repo,
    '--base',
    'main',
    '--state',
    'merged',
    '--limit',
    '100',
    '--json',
    'number,title,mergedAt,mergeCommit',
  ])
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Merged pull request lookup returned invalid JSON.')
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Merged pull request lookup did not return a list.')
  }
  return parsed
}

function withPullRequestPermissionHint(error) {
  const message = error instanceof Error ? error.message : String(error)
  if (/not permitted to create or approve pull requests/i.test(message)) {
    return new Error(
      `${message} Enable "Allow GitHub Actions to create and approve pull requests" under Settings → Actions → General → Workflow permissions.`
    )
  }
  return error
}

export function runPrepareRelease(options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const env = options.env ?? process.env
  const run = (command, args) => (options.runCommand ?? runCommand)(command, args, { cwd, env })
  const log = options.log ?? (message => console.log(message))
  const readFile = options.readFile ?? (file => readFileSync(path.resolve(cwd, file), 'utf8'))
  const writeFile = options.writeFile ?? ((file, contents) => writeFileSync(file, contents))

  const repo = env.GITHUB_REPOSITORY
  if (!repo) {
    throw new Error('GITHUB_REPOSITORY is required.')
  }
  if (repo !== REPOSITORY) {
    throw new Error(`Refusing to prepare a release for ${repo}.`)
  }

  run('git', ['fetch', 'origin', 'main', '--tags'])
  run('git', ['checkout', '--detach', 'origin/main'])

  const current = assertPackageVersions(
    readPackageVersion(readFile, 'backend/package.json'),
    readPackageVersion(readFile, 'frontend/package.json')
  )
  const version = resolveNextVersion({
    current,
    bump: env.PREPARE_BUMP,
    version: env.PREPARE_VERSION,
  })
  const tag = `v${version}`
  const branch = releaseBranchName(version)

  assertRemoteRefAbsent(
    run,
    '--tags',
    `refs/tags/${tag}`,
    `Tag ${tag} already exists. Refusing to prepare a release.`
  )
  assertRemoteRefAbsent(
    run,
    '--heads',
    `refs/heads/${branch}`,
    `Branch ${branch} already exists. Refusing to prepare a release.`
  )

  const previousTag = latestTag(run)
  const pulls = pullsInRange(mergedPulls(repo, run), commitsSince(previousTag, run))
  const body = formatReleasePullRequest({
    repo,
    current,
    version,
    previousTag,
    pulls,
  })

  configureGitIdentity(run)
  run('git', ['checkout', '-b', branch])
  run('node', ['sync-version.js', version])
  assertVersionFilesOnly(run('git', ['status', '--porcelain']))
  run('git', ['add', '--', ...VERSION_FILES])
  run('git', ['commit', '-m', releaseCommitMessage(version)])
  // Push the release branch only. Never push main or tags.
  run('git', ['push', 'origin', `HEAD:refs/heads/${branch}`])

  const bodyPath =
    options.bodyPath ?? path.join(os.tmpdir(), `yomiru-prepare-release-${version}.md`)
  writeFile(bodyPath, body)

  let pullRequest
  try {
    pullRequest = run('gh', [
      'pr',
      'create',
      '--repo',
      repo,
      '--base',
      'main',
      '--head',
      branch,
      '--title',
      releasePullTitle(version),
      '--body-file',
      bodyPath,
    ])
  } catch (error) {
    throw withPullRequestPermissionHint(error)
  }

  log(`Opened ${pullRequest}`)
  // A GITHUB_TOKEN push does not start CI. Dispatch it on this branch so the
  // check runs attach to the head commit and show on the pull request.
  try {
    run('gh', ['workflow', 'run', 'ci.yml', '--ref', branch])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Opened ${pullRequest}, but dispatching CI on ${branch} failed. Run \`gh workflow run ci.yml --ref ${branch}\`. ${message}`
    )
  }
  log(`Dispatched CI on ${branch}.`)

  return { action: 'opened', version, tag, branch, body, pullRequest }
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  try {
    runPrepareRelease()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
