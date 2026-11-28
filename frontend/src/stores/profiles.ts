import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api, setCurrentProfileId, type Profile } from '@/api'

/** Maximum profiles shown in the sidebar switcher. The add button hides at this limit. */
export const MAX_PROFILES = 5

export type { Profile }

export const useProfilesStore = defineStore('profiles', () => {
  const profiles = ref<Profile[]>([])
  const activeProfileId = ref<string | null>(null)
  const loaded = ref(false)

  const activeProfile = computed(
    () => profiles.value.find(profile => profile.id === activeProfileId.value) ?? profiles.value[0]
  )
  const canAddProfile = computed(() => profiles.value.length < MAX_PROFILES)

  const applyActiveId = (id: string | null) => {
    activeProfileId.value = id
    setCurrentProfileId(id)
  }

  const loadProfiles = async () => {
    try {
      const response = await api.getProfiles()
      profiles.value = response.profiles
      applyActiveId(response.activeProfileId ?? response.profiles[0]?.id ?? null)
    } catch (error) {
      console.error('Failed to load profiles:', error)
      profiles.value = []
      applyActiveId(null)
    } finally {
      loaded.value = true
    }
  }

  const selectProfile = async (id: string, pin?: string) => {
    const profile = profiles.value.find(item => item.id === id)
    if (!profile || profile.id === activeProfileId.value) return

    if (profile.locked && !pin) {
      // The sidebar switcher opens UnlockProfileDialog to collect the PIN first.
      return
    }

    const activated = await api.activateProfile(id, pin)
    profiles.value = profiles.value.map(item => ({
      ...item,
      isActive: item.id === activated.id,
    }))
    applyActiveId(activated.id)
  }

  const addProfile = () => {
    // TODO(#3): open Add / Manage Profiles once those screens exist.
  }

  return {
    profiles,
    activeProfileId,
    activeProfile,
    canAddProfile,
    loaded,
    loadProfiles,
    selectProfile,
    addProfile,
  }
})
