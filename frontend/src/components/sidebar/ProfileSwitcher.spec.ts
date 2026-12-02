import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { MAX_PROFILES, useProfilesStore } from '@/stores/profiles'
import { alexProfile, defaultProfile, lockedProfile, makeProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter, dialogStubs } from '@/test/mount'
import ProfileSwitcher from './ProfileSwitcher.vue'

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

async function mountSwitcher() {
  const pinia = createTestPinia()
  const router = createTestRouter()
  await router.push('/')
  await router.isReady()
  const wrapper = mount(ProfileSwitcher, {
    attachTo: document.body,
    global: { plugins: [pinia, router], stubs: dialogStubs },
  })
  return { wrapper, router, store: useProfilesStore(pinia) }
}

describe('ProfileSwitcher', () => {
  beforeEach(() => {
    vi.mocked(api.getProfiles).mockReset()
    vi.mocked(api.activateProfile).mockReset()
  })

  it('renders each profile and marks the active one', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const { store, wrapper } = await mountSwitcher()
    await store.loadProfiles()
    await flushPromises()

    const buttons = wrapper.findAll('button.profile-avatar')
    expect(buttons).toHaveLength(3)
    expect(buttons[0].text()).toContain('D')
    expect(buttons[0].attributes('aria-current')).toBe('true')
    expect(buttons[0].attributes('aria-label')).toContain('current profile')
    expect(buttons[0].classes()).toContain('is-active')
    expect(buttons[1].text()).toContain('A')
    expect(buttons[1].attributes('aria-current')).toBeUndefined()
    expect(buttons[2].attributes('aria-label')).toBe('Add profile')
  })

  it('hides the add button at the 5-profile limit', async () => {
    const profiles = Array.from({ length: MAX_PROFILES }, (_, index) =>
      makeProfile({
        id: `p${index + 1}`,
        name: `P${index + 1}`,
        initials: String(index + 1),
        isActive: index === 0,
        createdAt: `2026-01-0${index + 1}T00:00:00.000Z`,
      })
    )
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles,
      activeProfileId: profiles[0].id,
    })

    const { store, wrapper } = await mountSwitcher()
    await store.loadProfiles()
    await flushPromises()

    expect(wrapper.find('[aria-label="Add profile"]').exists()).toBe(false)
    expect(wrapper.findAll('button.profile-avatar')).toHaveLength(5)
  })

  it('opens the unlock dialog for a locked profile', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, lockedProfile],
      activeProfileId: defaultProfile.id,
    })

    const { store, wrapper } = await mountSwitcher()
    await store.loadProfiles()
    await flushPromises()

    await wrapper.get('button[aria-label="Sam, PIN locked"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain("Enter Sam's PIN")
    expect(api.activateProfile).not.toHaveBeenCalled()
  })

  it('activates an unlocked profile that is not already current', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })
    vi.mocked(api.activateProfile).mockResolvedValue({ ...alexProfile, isActive: true })

    const { store, wrapper } = await mountSwitcher()
    await store.loadProfiles()
    await flushPromises()

    await wrapper.get('button[aria-label="Alex"]').trigger('click')
    await flushPromises()
    expect(api.activateProfile).toHaveBeenCalledWith(alexProfile.id, undefined)
  })

  it('links the manage icon to the manage profiles page', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile],
      activeProfileId: defaultProfile.id,
    })

    const { store, wrapper, router } = await mountSwitcher()
    await store.loadProfiles()
    await flushPromises()

    await wrapper.get('button[aria-label="Manage profiles"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/settings/profiles')
  })
})
