import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api, setCurrentProfileId, type Profile } from '@/api'
import { PROFILE_PICKED_SESSION_KEY, sortProfilesByCreatedAt } from '@/constants/profiles'

/** Maximum profiles shown in the sidebar switcher. The add button hides at this limit. */
export const MAX_PROFILES = 5

export type { Profile }

const hasSessionStorage = () => typeof sessionStorage !== 'undefined'

export const useProfilesStore = defineStore('profiles', () => {
  const profiles = ref<Profile[]>([])
  const activeProfileId = ref<string | null>(null)
  const loaded = ref(false)
  const pickedThisSession = ref(
    hasSessionStorage() && sessionStorage.getItem(PROFILE_PICKED_SESSION_KEY) === '1'
  )

  const activeProfile = computed(
    () => profiles.value.find(profile => profile.id === activeProfileId.value) ?? profiles.value[0]
  )
  const canAddProfile = computed(() => profiles.value.length < MAX_PROFILES)
  const needsLaunchPicker = computed(
    () => loaded.value && profiles.value.length > 1 && !pickedThisSession.value
  )

  const applyActiveId = (id: string | null) => {
    activeProfileId.value = id
    setCurrentProfileId(id)
  }

  const replaceProfile = (profile: Profile) => {
    const index = profiles.value.findIndex(item => item.id === profile.id)
    if (index === -1) {
      profiles.value = [...profiles.value, profile]
      return
    }
    const next = profiles.value.slice()
    next[index] = { ...next[index], ...profile }
    profiles.value = next
  }

  const markPickedThisSession = () => {
    pickedThisSession.value = true
    if (hasSessionStorage()) {
      sessionStorage.setItem(PROFILE_PICKED_SESSION_KEY, '1')
    }
  }

  let inflight: Promise<void> | null = null

  const loadProfiles = async () => {
    if (inflight) {
      await inflight
      return
    }
    inflight = (async () => {
      try {
        const response = await api.getProfiles()
        profiles.value = sortProfilesByCreatedAt(response.profiles)
        applyActiveId(response.activeProfileId ?? response.profiles[0]?.id ?? null)
      } catch (error) {
        console.error('Failed to load profiles:', error)
        profiles.value = []
        applyActiveId(null)
      } finally {
        loaded.value = true
      }
    })()
    try {
      await inflight
    } finally {
      inflight = null
    }
  }

  const ensureLoaded = async () => {
    if (loaded.value) return
    await loadProfiles()
  }

  const selectProfile = async (id: string, pin?: string) => {
    const profile = profiles.value.find(item => item.id === id)
    if (!profile) return

    if (profile.locked && !pin) {
      // The sidebar switcher and Who's reading screen collect the PIN first.
      return
    }

    if (profile.id !== activeProfileId.value) {
      const activated = await api.activateProfile(id, pin)
      profiles.value = profiles.value.map(item => ({
        ...item,
        isActive: item.id === activated.id,
      }))
      applyActiveId(activated.id)
    }

    markPickedThisSession()
  }

  const createProfile = async (input: {
    name: string
    initials?: string
    color?: string
    pin?: string
  }) => {
    const created = await api.createProfile(input)
    profiles.value = sortProfilesByCreatedAt([...profiles.value, created])
    return created
  }

  const updateProfile = async (
    id: string,
    input: { name?: string; initials?: string; color?: string }
  ) => {
    const updated = await api.updateProfile(id, input)
    replaceProfile(updated)
    return updated
  }

  const deleteProfile = async (id: string, pin?: string) => {
    await api.deleteProfile(id, pin)
    await loadProfiles()
  }

  const setProfilePin = async (id: string, pin: string, currentPin?: string) => {
    const updated = await api.setProfilePin(id, pin, currentPin)
    replaceProfile(updated)
    return updated
  }

  const removeProfilePin = async (id: string, pin: string) => {
    const updated = await api.removeProfilePin(id, pin)
    replaceProfile(updated)
    return updated
  }

  return {
    profiles,
    activeProfileId,
    activeProfile,
    canAddProfile,
    loaded,
    pickedThisSession,
    needsLaunchPicker,
    loadProfiles,
    ensureLoaded,
    selectProfile,
    markPickedThisSession,
    createProfile,
    updateProfile,
    deleteProfile,
    setProfilePin,
    removeProfilePin,
  }
})
