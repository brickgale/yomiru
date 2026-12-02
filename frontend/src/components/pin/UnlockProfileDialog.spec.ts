import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { useProfilesStore } from '@/stores/profiles'
import { defaultProfile, lockedProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter, dialogStubs } from '@/test/mount'
import UnlockProfileDialog from './UnlockProfileDialog.vue'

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

async function mountDialog(open = true) {
  const pinia = createTestPinia()
  const router = createTestRouter()
  vi.mocked(api.getProfiles).mockResolvedValue({
    profiles: [defaultProfile, lockedProfile],
    activeProfileId: defaultProfile.id,
  })
  const store = useProfilesStore(pinia)
  await store.loadProfiles()

  const wrapper = mount(UnlockProfileDialog, {
    attachTo: document.body,
    props: { profile: lockedProfile, open },
    global: { plugins: [pinia, router], stubs: dialogStubs },
  })
  await flushPromises()
  return { wrapper, store }
}

describe('UnlockProfileDialog', () => {
  beforeEach(() => {
    vi.mocked(api.getProfiles).mockReset()
    vi.mocked(api.activateProfile).mockReset()
    vi.mocked(api.verifyProfilePin).mockReset()
  })

  it('shows a wrong-PIN error and does not switch profiles when the PIN is rejected', async () => {
    vi.mocked(api.verifyProfilePin).mockResolvedValue({ valid: false })

    const { wrapper, store } = await mountDialog()
    expect(wrapper.text()).toContain("Enter Sam's PIN")

    await wrapper.get('input').setValue('111111')
    await flushPromises()

    expect(api.verifyProfilePin).toHaveBeenCalledWith(lockedProfile.id, '111111')
    expect(api.activateProfile).not.toHaveBeenCalled()
    expect(store.activeProfileId).toBe(defaultProfile.id)
    expect(wrapper.text()).toContain('Wrong PIN')
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })

  it('activates the profile and closes when the PIN matches', async () => {
    vi.mocked(api.verifyProfilePin).mockResolvedValue({ valid: true })
    vi.mocked(api.activateProfile).mockResolvedValue({ ...lockedProfile, isActive: true })

    const { wrapper, store } = await mountDialog()

    await wrapper.get('input').setValue('1234')
    await flushPromises()

    expect(api.verifyProfilePin).toHaveBeenCalledWith(lockedProfile.id, '1234')
    expect(api.activateProfile).toHaveBeenCalledWith(lockedProfile.id, '1234')
    expect(store.activeProfileId).toBe(lockedProfile.id)
    expect(wrapper.emitted('update:open')?.slice(-1)[0]).toEqual([false])
  })
})
