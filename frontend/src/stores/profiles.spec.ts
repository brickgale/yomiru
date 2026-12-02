import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { PROFILE_PICKED_SESSION_KEY } from '@/constants/profiles'
import { MAX_PROFILES, useProfilesStore } from './profiles'
import { alexProfile, defaultProfile, lockedProfile, makeProfile } from '@/test/profiles'
import { createTestPinia } from '@/test/mount'

vi.mock('@/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      getProfiles: vi.fn(),
      activateProfile: vi.fn(),
      verifyProfilePin: vi.fn(),
    },
  }
})

describe('useProfilesStore', () => {
  beforeEach(() => {
    createTestPinia()
    vi.mocked(api.getProfiles).mockReset()
    vi.mocked(api.activateProfile).mockReset()
  })

  it('loads profiles and records the active one', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const store = useProfilesStore()
    await store.loadProfiles()

    expect(store.loaded).toBe(true)
    expect(store.profiles.map(profile => profile.id)).toEqual([defaultProfile.id, alexProfile.id])
    expect(store.activeProfileId).toBe(defaultProfile.id)
    expect(store.activeProfile?.name).toBe('Default')
  })

  it('hides the add action once five profiles exist', async () => {
    const profiles = Array.from({ length: MAX_PROFILES }, (_, index) =>
      makeProfile({
        id: `p${index + 1}`,
        name: `P${index + 1}`,
        initials: String(index + 1),
        createdAt: `2026-01-0${index + 1}T00:00:00.000Z`,
      })
    )
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles,
      activeProfileId: profiles[0].id,
    })

    const store = useProfilesStore()
    await store.loadProfiles()

    expect(store.profiles).toHaveLength(5)
    expect(store.canAddProfile).toBe(false)
  })

  it('needs the launch picker only after load, with more than one profile, and only once per session', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const store = useProfilesStore()
    expect(store.needsLaunchPicker).toBe(false)

    await store.loadProfiles()
    expect(store.needsLaunchPicker).toBe(true)

    store.markPickedThisSession()
    expect(store.needsLaunchPicker).toBe(false)
    expect(sessionStorage.getItem(PROFILE_PICKED_SESSION_KEY)).toBe('1')
  })

  it('does not show the launch picker when only one profile exists', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile],
      activeProfileId: defaultProfile.id,
    })

    const store = useProfilesStore()
    await store.loadProfiles()
    expect(store.needsLaunchPicker).toBe(false)
  })

  it('does not activate or mark a locked profile as picked without a PIN', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, lockedProfile],
      activeProfileId: defaultProfile.id,
    })

    const store = useProfilesStore()
    await store.loadProfiles()
    await store.selectProfile(lockedProfile.id)

    expect(api.activateProfile).not.toHaveBeenCalled()
    expect(store.pickedThisSession).toBe(false)
    expect(store.activeProfileId).toBe(defaultProfile.id)
  })

  it('waits for an in-flight load instead of starting a second request', async () => {
    let resolveProfiles: (value: {
      profiles: (typeof defaultProfile)[]
      activeProfileId: string
    }) => void
    vi.mocked(api.getProfiles).mockImplementation(
      () =>
        new Promise(resolve => {
          resolveProfiles = resolve
        })
    )

    const store = useProfilesStore()
    const first = store.ensureLoaded()
    const second = store.ensureLoaded()
    expect(api.getProfiles).toHaveBeenCalledTimes(1)

    resolveProfiles!({ profiles: [defaultProfile], activeProfileId: defaultProfile.id })
    await Promise.all([first, second])
    expect(api.getProfiles).toHaveBeenCalledTimes(1)
    expect(store.loaded).toBe(true)
  })
})
