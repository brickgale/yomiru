<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { toast } from 'vue-sonner'
import { Button, Input } from '@/components/ui'
import { Switch } from '@/components/ui/switch'
import { PinInput } from '@/components/pin'
import { ConfirmPinDialog } from '@/components/profiles'
import { useProfilesStore } from '@/stores/profiles'
import {
  DEFAULT_PROFILE_COLOR,
  PROFILE_COLORS,
  PROFILE_NAME_MAX_LENGTH,
  initialsFromName,
  type ConfirmPinAction,
} from '@/constants/profiles'
import type { Profile } from '@/api'

const route = useRoute()
const router = useRouter()
const store = useProfilesStore()
const { profiles } = storeToRefs(store)

const isNew = computed(() => route.params.id === undefined || route.path.endsWith('/new'))
const profileId = computed(() => (isNew.value ? null : String(route.params.id)))
const existing = computed(() =>
  profileId.value ? (profiles.value.find(item => item.id === profileId.value) ?? null) : null
)
const canDelete = computed(() => !isNew.value && profiles.value.length > 1)

const name = ref('')
const color = ref<string>(DEFAULT_PROFILE_COLOR)
const lockEnabled = ref(false)
const pin = ref('')
const confirmPin = ref('')
const pinError = ref('')
const confirmError = ref(false)
const saving = ref(false)

const confirmOpen = ref(false)
const confirmAction = ref<ConfirmPinAction>('delete')
const pendingNewPin = ref<string | undefined>()

const initials = computed(() => initialsFromName(name.value))
const preview = computed(() => ({
  name: name.value.trim() || (isNew.value ? 'New profile' : existing.value?.name || 'Profile'),
  initials: initials.value,
  color: color.value,
  locked: lockEnabled.value,
}))

const colors = computed(() => {
  if (PROFILE_COLORS.includes(color.value as (typeof PROFILE_COLORS)[number])) {
    return [...PROFILE_COLORS]
  }
  return [color.value, ...PROFILE_COLORS]
})

const heading = computed(() => (isNew.value ? 'Add profile' : 'Edit profile'))
const pinHint = computed(() => {
  if (!isNew.value && existing.value?.locked && lockEnabled.value) {
    return '4 to 6 digits. The last two boxes are optional. Leave blank to keep the current PIN.'
  }
  return '4 to 6 digits. The last two boxes are optional.'
})

const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, 6)

const resetForm = (profile: Profile | null) => {
  name.value = profile?.name ?? ''
  color.value = profile?.color ?? DEFAULT_PROFILE_COLOR
  lockEnabled.value = Boolean(profile?.locked)
  pin.value = ''
  confirmPin.value = ''
  pinError.value = ''
  confirmError.value = false
  pendingNewPin.value = undefined
}

watch(
  [existing, isNew],
  ([profile]) => {
    resetForm(isNew.value ? null : profile)
  },
  { immediate: true }
)

const goBack = () => {
  if (route.query.from === 'who') {
    if (isNew.value) {
      router.push('/who')
      return
    }
    router.push({ path: '/settings/profiles', query: { from: 'who' } })
    return
  }
  if (window.history.length > 1) {
    router.back()
    return
  }
  router.push('/settings/profiles')
}

const setPinValue = (value: string) => {
  pin.value = digitsOnly(value)
  pinError.value = ''
  if (confirmPin.value && confirmPin.value !== pin.value) {
    confirmError.value = confirmPin.value.length >= 4
  } else {
    confirmError.value = false
  }
}

const setConfirmValue = (value: string) => {
  confirmPin.value = digitsOnly(value)
  if (
    confirmPin.value &&
    pin.value &&
    confirmPin.value !== pin.value &&
    confirmPin.value.length >= 4
  ) {
    confirmError.value = true
  } else {
    confirmError.value = false
  }
}

const onLockChange = (checked: boolean) => {
  if (!checked && existing.value?.locked) {
    confirmAction.value = 'unlock'
    confirmOpen.value = true
    return
  }
  lockEnabled.value = checked
  if (!checked) {
    pin.value = ''
    confirmPin.value = ''
    pinError.value = ''
    confirmError.value = false
  }
}

const validatePinsForSave = (): string | 'need-current' | null => {
  const nextPin = pin.value
  const nextConfirm = confirmPin.value

  if (!lockEnabled.value) return null

  if (!nextPin && !nextConfirm) {
    if (isNew.value || !existing.value?.locked) {
      pinError.value = 'Enter a 4 to 6 digit PIN.'
      return 'invalid'
    }
    return null
  }

  if (nextPin.length < 4 || nextPin.length > 6) {
    pinError.value = 'PIN must be 4 to 6 digits.'
    return 'invalid'
  }
  if (nextPin !== nextConfirm) {
    confirmError.value = true
    pinError.value = 'PIN and confirmation do not match.'
    return 'invalid'
  }

  if (existing.value?.locked) return 'need-current'
  return nextPin
}

const save = async () => {
  const trimmed = name.value.trim()
  if (!trimmed || trimmed.length > PROFILE_NAME_MAX_LENGTH) {
    toast.error('Name must be 1 to 32 characters.')
    return
  }

  const pinResult = validatePinsForSave()
  if (pinResult === 'invalid') return

  if (pinResult === 'need-current') {
    pendingNewPin.value = pin.value
    confirmAction.value = 'change-pin'
    confirmOpen.value = true
    return
  }

  await persist({ newPin: typeof pinResult === 'string' ? pinResult : undefined })
}

const persist = async (options: { newPin?: string; currentPin?: string } = {}) => {
  saving.value = true
  try {
    const trimmed = name.value.trim()
    if (isNew.value) {
      await store.createProfile({
        name: trimmed,
        color: color.value,
        pin: options.newPin,
      })
      toast.success('Profile created.')
    } else if (existing.value) {
      await store.updateProfile(existing.value.id, {
        name: trimmed,
        color: color.value,
      })
      if (options.newPin) {
        await store.setProfilePin(existing.value.id, options.newPin, options.currentPin)
      }
      toast.success('Profile saved.')
    }
    goBack()
  } catch (error) {
    console.error('Failed to save profile:', error)
    toast.error('Could not save this profile.')
  } finally {
    saving.value = false
  }
}

const onDelete = () => {
  if (!existing.value || !canDelete.value) return
  if (existing.value.locked) {
    confirmAction.value = 'delete'
    confirmOpen.value = true
    return
  }
  void removeProfile()
}

const removeProfile = async (pinValue?: string) => {
  if (!existing.value) return
  saving.value = true
  try {
    await store.deleteProfile(existing.value.id, pinValue)
    toast.success('Profile deleted.')
    goBack()
  } catch (error) {
    console.error('Failed to delete profile:', error)
    toast.error('Could not delete this profile.')
  } finally {
    saving.value = false
  }
}

const onPinConfirmed = async (verifiedPin: string) => {
  if (confirmAction.value === 'delete') {
    await removeProfile(verifiedPin)
    return
  }
  if (confirmAction.value === 'unlock' && existing.value) {
    try {
      await store.removeProfilePin(existing.value.id, verifiedPin)
      lockEnabled.value = false
      pin.value = ''
      confirmPin.value = ''
      toast.success('PIN lock removed.')
    } catch (error) {
      console.error('Failed to remove PIN:', error)
      toast.error('Could not remove the PIN lock.')
    }
    return
  }
  if (confirmAction.value === 'change-pin' && pendingNewPin.value) {
    const next = pendingNewPin.value
    pendingNewPin.value = undefined
    await persist({ newPin: next, currentPin: verifiedPin })
  }
}
</script>

<template>
  <div
    v-if="!isNew && !existing"
    class="flex min-h-[calc(100vh-6rem)] flex-col items-center justify-center py-8 text-muted-foreground"
  >
    Profile not found.
  </div>
  <div v-else class="flex min-h-[calc(100vh-6rem)] flex-col items-center justify-center py-8">
    <div class="w-full max-w-[52rem]">
      <nav class="mb-2.5 text-[13px] text-muted-foreground">
        <router-link
          :to="{
            path: '/settings/profiles',
            query: route.query.from === 'who' ? { from: 'who' } : {},
          }"
          class="hover:text-foreground"
        >
          Manage profiles
        </router-link>
        <span class="px-1.5">›</span>
        <span>{{ heading }}</span>
      </nav>
      <h1 class="mb-7 text-left text-[32px] font-semibold leading-tight tracking-tight">
        {{ heading }}
      </h1>

      <div class="flex flex-col items-start gap-12 md:flex-row">
        <div class="flex w-[168px] shrink-0 flex-col items-center gap-3.5">
          <div
            class="edit-preview"
            :class="{ 'is-compact': preview.initials.length > 1 }"
            :style="{ '--c': preview.color }"
            aria-hidden="true"
          >
            {{ preview.initials }}
          </div>
          <div class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Change color
          </div>
          <div class="flex flex-nowrap justify-center gap-2">
            <button
              v-for="swatch in colors"
              :key="swatch"
              type="button"
              class="swatch"
              :class="{ 'is-on': swatch === color }"
              :style="{ '--c': swatch }"
              :aria-label="`Color ${swatch}`"
              :aria-pressed="swatch === color"
              @click="color = swatch"
            />
          </div>
        </div>

        <div class="min-w-0 flex-1 pt-1">
          <label class="mb-1.5 block text-[13px] font-medium" for="profile-name"
            >Profile name</label
          >
          <Input
            id="profile-name"
            v-model="name"
            class="h-11 text-base"
            :maxlength="PROFILE_NAME_MAX_LENGTH"
            autocomplete="off"
          />

          <div class="mt-7 flex items-center gap-3.5">
            <div class="min-w-0 flex-1">
              <div class="text-[15px] font-semibold">Lock with PIN</div>
              <p class="mt-0.5 text-[13px] text-muted-foreground">
                Ask for a PIN when switching to this profile.
              </p>
            </div>
            <Switch
              class="lock-switch h-[22px] w-10 border-0 data-[state=checked]:bg-primary"
              :model-value="lockEnabled"
              :disabled="saving"
              @update:model-value="onLockChange"
            />
          </div>

          <div v-if="lockEnabled" class="mt-5 space-y-5">
            <div>
              <div class="mb-1.5 text-[13px] font-medium">
                {{ existing?.locked ? 'Change PIN' : 'PIN' }}
              </div>
              <PinInput
                :model-value="pin"
                :aria-label="existing?.locked ? 'Change PIN' : 'PIN'"
                :autofocus="false"
                @update:model-value="setPinValue"
              />
              <p class="mt-2 text-xs text-muted-foreground">{{ pinHint }}</p>
            </div>
            <div>
              <div class="mb-1.5 text-[13px] font-medium">
                {{ existing?.locked ? 'Confirm new PIN' : 'Confirm PIN' }}
              </div>
              <PinInput
                :model-value="confirmPin"
                :error="confirmError"
                :aria-label="existing?.locked ? 'Confirm new PIN' : 'Confirm PIN'"
                :autofocus="false"
                @update:model-value="setConfirmValue"
              />
              <p v-if="pinError" class="mt-2 text-[13px] font-medium text-[#f87171]">
                {{ pinError }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="mt-8 flex items-center gap-2.5 border-t border-border pt-6">
        <Button type="button" :disabled="saving" @click="save">Save</Button>
        <Button type="button" variant="outline" :disabled="saving" @click="goBack">Cancel</Button>
        <Button
          v-if="canDelete"
          type="button"
          variant="outline"
          class="ml-auto border-[#f87171]/40 text-[#f87171] hover:bg-[#f87171]/10 hover:text-[#f87171]"
          :disabled="saving"
          @click="onDelete"
        >
          Delete profile
        </Button>
      </div>
    </div>

    <ConfirmPinDialog
      :profile="existing"
      :open="confirmOpen"
      :action="confirmAction"
      @update:open="confirmOpen = $event"
      @confirmed="onPinConfirmed"
    />
  </div>
</template>

<style scoped>
.edit-preview {
  display: grid;
  place-items: center;
  width: 168px;
  height: 168px;
  border-radius: 1rem;
  background: var(--c);
  color: #fff;
  font-size: 68px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1;
}

.edit-preview.is-compact {
  font-size: 52px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.swatch {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--c);
  cursor: pointer;
}

.swatch.is-on {
  box-shadow:
    0 0 0 2px hsl(var(--background)),
    0 0 0 4px var(--c);
}

.lock-switch :deep(span) {
  height: 16px;
  width: 16px;
}

.lock-switch[data-state='checked'] :deep(span) {
  transform: translateX(18px);
}
</style>
