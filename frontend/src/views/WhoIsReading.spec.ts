import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { useProfilesStore } from '@/stores/profiles'
import { alexProfile, defaultProfile, lockedProfile, makeProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter } from '@/test/mount'
import WhoIsReading from './WhoIsReading.vue'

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

async function mountWho() {
  const pinia = createTestPinia()
  const router = createTestRouter()
  await router.push('/who')
  await router.isReady()
  const store = useProfilesStore(pinia)
  const wrapper = mount(WhoIsReading, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  return { wrapper, router, store }
}

describe('WhoIsReading', () => {
  beforeEach(() => {
    vi.mocked(api.getProfiles).mockReset()
    vi.mocked(api.activateProfile).mockReset()
    vi.mocked(api.verifyProfilePin).mockReset()
  })

  it('renders profile tiles and goes home after picking an unlocked profile', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })
    vi.mocked(api.activateProfile).mockResolvedValue({ ...alexProfile, isActive: true })

    const { store, wrapper, router } = await mountWho()
    await store.loadProfiles()
    await flushPromises()

    expect(wrapper.text()).toContain("Who's reading?")
    expect(wrapper.text()).toContain('Default')
    expect(wrapper.text()).toContain('Alex')
    expect(wrapper.find('[aria-label="Add profile"]').exists()).toBe(true)

    await wrapper.get('[aria-label="Alex"]').trigger('click')
    await flushPromises()

    expect(api.activateProfile).toHaveBeenCalledWith(alexProfile.id, undefined)
    expect(store.pickedThisSession).toBe(true)
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('asks for a PIN on a locked profile and shows Wrong PIN when it does not match', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, lockedProfile],
      activeProfileId: defaultProfile.id,
    })
    vi.mocked(api.verifyProfilePin).mockResolvedValue({ valid: false })

    const { store, wrapper, router } = await mountWho()
    await store.loadProfiles()
    await flushPromises()

    await wrapper.get('[aria-label="Sam, PIN locked"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain("Enter Sam's PIN")
    expect(api.activateProfile).not.toHaveBeenCalled()

    await wrapper.get('input').setValue('000000')
    await flushPromises()

    expect(api.verifyProfilePin).toHaveBeenCalledWith(lockedProfile.id, '000000')
    expect(wrapper.text()).toContain('Wrong PIN')
    expect(router.currentRoute.value.path).toBe('/who')
    expect(store.activeProfileId).toBe(defaultProfile.id)
  })

  it('hides the add tile at the 5-profile limit', async () => {
    const profiles = Array.from({ length: 5 }, (_, index) =>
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

    const { store, wrapper } = await mountWho()
    await store.loadProfiles()
    await flushPromises()

    expect(wrapper.find('[aria-label="Add profile"]').exists()).toBe(false)
  })
})
