<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { Logo } from '@/components/logo'
import { APP_CONFIG } from '@/constants/app'
import { isSafeRedirect } from '@/constants/profiles'
import { useProfilesStore, type Profile } from '@/stores/profiles'
import { ProfileTile } from '@/components/profiles'
import { PinInput } from '@/components/pin'
import { usePinInput } from '@/composables/usePinInput'
import { api } from '@/api'

const route = useRoute()
const router = useRouter()
const store = useProfilesStore()
const { profiles, canAddProfile } = storeToRefs(store)

const unlocking = ref<Profile | null>(null)
const pinInputRef = ref<{ focus: () => void } | null>(null)
const busy = ref(false)

const afterPick = () => {
  const redirect = route.query.redirect
  if (isSafeRedirect(redirect)) {
    router.replace(redirect)
    return
  }
  router.replace('/')
}

const { value, error, shaking, setValue, reset } = usePinInput({
  onAttempt: async pin => {
    if (!unlocking.value || busy.value) return false
    busy.value = true
    try {
      const { valid } = await api.verifyProfilePin(unlocking.value.id, pin)
      if (!valid) return false
      await store.selectProfile(unlocking.value.id, pin)
      afterPick()
      return true
    } catch (err) {
      console.error('Failed to unlock profile:', err)
      return false
    } finally {
      busy.value = false
    }
  },
})

const cancelUnlock = () => {
  unlocking.value = null
  reset()
}

const onSelect = async (profile: Profile) => {
  if (unlocking.value) {
    if (unlocking.value.id === profile.id) return
    cancelUnlock()
  }
  if (profile.locked) {
    unlocking.value = profile
    reset()
    await nextTick()
    pinInputRef.value?.focus()
    return
  }
  try {
    await store.selectProfile(profile.id)
    afterPick()
  } catch (err) {
    console.error('Failed to switch profile:', err)
  }
}

const openAdd = () => {
  router.push({ path: '/settings/profiles/new', query: { from: 'who' } })
}

const openManage = () => {
  router.push({ path: '/settings/profiles', query: { from: 'who' } })
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && unlocking.value) {
    event.preventDefault()
    cancelUnlock()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})

const pinTitle = computed(() =>
  unlocking.value ? `Enter ${unlocking.value.name}'s PIN` : 'Enter PIN'
)
</script>

<template>
  <div class="relative flex min-h-screen flex-col items-center justify-center bg-background px-6">
    <div class="absolute left-12 top-9 flex items-center gap-2 text-foreground">
      <Logo :width="32" :height="32" />
      <span :class="APP_CONFIG.brandClasses">{{ APP_CONFIG.name }}</span>
    </div>

    <h1 class="mb-9 text-center text-[40px] font-semibold leading-tight tracking-tight">
      Who's reading?
    </h1>

    <div class="flex flex-wrap items-start justify-center gap-9 px-4 pb-2 pt-5">
      <ProfileTile
        v-for="profile in profiles"
        :key="profile.id"
        :profile="profile"
        :selected="unlocking?.id === profile.id"
        :dimmed="!!unlocking && unlocking.id !== profile.id"
        @click="onSelect(profile)"
      />
      <ProfileTile v-if="canAddProfile" add :dimmed="!!unlocking" @click="openAdd" />
    </div>

    <div v-if="unlocking" class="mt-9 flex flex-col items-center text-center">
      <p class="mb-3.5 text-sm text-muted-foreground">{{ pinTitle }}</p>
      <PinInput
        ref="pinInputRef"
        :model-value="value"
        :error="error"
        :shaking="shaking"
        :disabled="busy"
        :aria-label="pinTitle"
        @update:model-value="setValue"
      />
      <p v-if="error" class="mt-3.5 text-[13px] font-medium text-[#f87171]">Wrong PIN</p>
      <p v-else class="mt-3.5 text-[13px] text-muted-foreground">
        Opens automatically once the PIN matches · Esc to go back
      </p>
    </div>

    <button v-else type="button" class="profile-done-btn" @click="openManage">
      Manage profiles
    </button>
  </div>
</template>

<style scoped>
.profile-done-btn {
  height: 44px;
  min-width: 160px;
  margin-top: 44px;
  padding: 0 40px;
  border: 1px solid hsl(24 10% 68%);
  border-radius: 4px;
  background: transparent;
  color: hsl(var(--foreground));
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.profile-done-btn:hover,
.profile-done-btn:focus-visible {
  background: hsl(var(--accent));
  outline: none;
}
</style>
