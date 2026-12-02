import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { PROFILE_PICKED_SESSION_KEY } from '@/constants/profiles'
import { useProfilesStore } from '@/stores/profiles'
import { alexProfile, defaultProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter } from '@/test/mount'
import { profileLaunchGuard } from './profileLaunchGuard'

vi.mock('@/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      getProfiles: vi.fn(),
      activateProfile: vi.fn(),
    },
  }
})

describe('profileLaunchGuard', () => {
  beforeEach(() => {
    vi.mocked(api.getProfiles).mockReset()
  })

  async function routerWithGuard() {
    const pinia = createTestPinia()
    const router = createTestRouter()
    router.beforeEach(to => profileLaunchGuard(to, pinia))
    return { pinia, router }
  }

  it('redirects / to /who when more than one profile exists and none has been picked', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const { router } = await routerWithGuard()
    await router.push('/')

    expect(router.currentRoute.value.path).toBe('/who')
    expect(router.currentRoute.value.query.redirect).toBeUndefined()
  })

  it('keeps the original path as a redirect query when it is not /', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const { router } = await routerWithGuard()
    await router.push('/bookmarks')

    expect(router.currentRoute.value.path).toBe('/who')
    expect(router.currentRoute.value.query.redirect).toBe('/bookmarks')
  })

  it('does not redirect when only one profile exists', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile],
      activeProfileId: defaultProfile.id,
    })

    const { router } = await routerWithGuard()
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('does not redirect again in the same session after a profile was picked', async () => {
    sessionStorage.setItem(PROFILE_PICKED_SESSION_KEY, '1')
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const { router } = await routerWithGuard()
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('lets /who and manage-profile routes through without waiting for the list', async () => {
    vi.mocked(api.getProfiles).mockImplementation(() => new Promise(() => {}))

    const { router } = await routerWithGuard()
    await router.push('/who')
    expect(router.currentRoute.value.path).toBe('/who')
    expect(api.getProfiles).not.toHaveBeenCalled()

    await router.push('/settings/profiles')
    expect(router.currentRoute.value.path).toBe('/settings/profiles')
    expect(api.getProfiles).not.toHaveBeenCalled()
  })

  it('waits for profiles to finish loading before deciding whether to redirect', async () => {
    let resolveProfiles!: (value: {
      profiles: (typeof defaultProfile)[]
      activeProfileId: string
    }) => void
    vi.mocked(api.getProfiles).mockReturnValue(
      new Promise(resolve => {
        resolveProfiles = resolve
      })
    )

    const pinia = createTestPinia()
    const router = createTestRouter()
    router.beforeEach(to => profileLaunchGuard(to, pinia))

    let settled = false
    const navigation = router.push('/').then(() => {
      settled = true
    })

    await vi.waitFor(() => {
      expect(api.getProfiles).toHaveBeenCalled()
    })
    expect(settled).toBe(false)
    expect(useProfilesStore(pinia).loaded).toBe(false)
    expect(useProfilesStore(pinia).needsLaunchPicker).toBe(false)

    resolveProfiles({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })
    await navigation

    expect(settled).toBe(true)
    expect(router.currentRoute.value.path).toBe('/who')
  })
})
