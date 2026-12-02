import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { MAX_PROFILES, useProfilesStore } from '@/stores/profiles'
import { alexProfile, defaultProfile, makeProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter } from '@/test/mount'
import ManageProfiles from './ManageProfiles.vue'

vi.mock('@/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      getProfiles: vi.fn(),
    },
  }
})

async function mountManage() {
  const pinia = createTestPinia()
  const router = createTestRouter()
  await router.push('/settings/profiles')
  await router.isReady()
  const store = useProfilesStore(pinia)
  const wrapper = mount(ManageProfiles, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  return { wrapper, router, store }
}

describe('ManageProfiles', () => {
  beforeEach(() => {
    vi.mocked(api.getProfiles).mockReset()
  })

  it('lists profiles, shows the 5-profile cap, and opens the add and edit screens', async () => {
    vi.mocked(api.getProfiles).mockResolvedValue({
      profiles: [defaultProfile, alexProfile],
      activeProfileId: defaultProfile.id,
    })

    const { store, wrapper, router } = await mountManage()
    await store.loadProfiles()
    await flushPromises()

    expect(wrapper.text()).toContain('Manage profiles')
    expect(wrapper.text()).toContain('Default')
    expect(wrapper.text()).toContain('Alex')
    expect(wrapper.text()).toContain('You can have up to 5 profiles on this device.')

    await wrapper.get('[aria-label="Default"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe(`/settings/profiles/${defaultProfile.id}`)

    await router.push('/settings/profiles')
    await flushPromises()
    await wrapper.get('[aria-label="Add profile"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/settings/profiles/new')
  })

  it('hides the add tile and shows the limit message when five profiles exist', async () => {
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

    const { store, wrapper } = await mountManage()
    await store.loadProfiles()
    await flushPromises()

    expect(wrapper.find('[aria-label="Add profile"]').exists()).toBe(false)
    expect(wrapper.text()).toContain(
      "You've reached the 5-profile limit. Delete a profile to add another."
    )
  })
})
