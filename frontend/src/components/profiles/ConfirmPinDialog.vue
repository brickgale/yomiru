<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui'
import { api, type Profile } from '@/api'
import { usePinInput } from '@/composables/usePinInput'
import { PinInput } from '@/components/pin'
import type { ConfirmPinAction } from '@/constants/profiles'

const props = defineProps<{
  profile: Profile | null
  open: boolean
  action: ConfirmPinAction
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirmed: [pin: string]
}>()

const pinInputRef = ref<{ focus: () => void } | null>(null)
const busy = ref(false)

const title = computed(() => {
  if (!props.profile) return 'Enter PIN'
  if (props.action === 'delete') return `Enter ${props.profile.name}'s PIN to delete`
  if (props.action === 'unlock') return `Enter ${props.profile.name}'s PIN to remove lock`
  return `Enter ${props.profile.name}'s PIN to change PIN`
})

const body = computed(() => {
  if (!props.profile) return ''
  if (props.action === 'delete') {
    return `This will permanently remove ${props.profile.name}'s library, history and bookmarks from this device.`
  }
  if (props.action === 'unlock') {
    return 'This profile will no longer ask for a PIN.'
  }
  return 'Enter the current PIN to save a new one.'
})

const { value, error, shaking, setValue, reset } = usePinInput({
  onAttempt: async pin => {
    if (!props.profile || busy.value) return false
    busy.value = true
    try {
      const { valid } = await api.verifyProfilePin(props.profile.id, pin)
      if (!valid) return false
      emit('confirmed', pin)
      emit('update:open', false)
      return true
    } catch (err) {
      console.error('Failed to confirm PIN:', err)
      return false
    } finally {
      busy.value = false
    }
  },
})

const onOpenChange = (next: boolean) => {
  emit('update:open', next)
}

const onOpenAutoFocus = (event: Event) => {
  event.preventDefault()
  pinInputRef.value?.focus()
}

watch(
  () => props.open,
  async isOpen => {
    reset()
    if (isOpen) {
      await nextTick()
      pinInputRef.value?.focus()
    }
  }
)
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent
      class="confirm-pin-dialog max-w-[440px] gap-0 rounded-xl px-8 pb-6 pt-8 text-center sm:rounded-xl"
      :show-close-button="false"
      @open-auto-focus="onOpenAutoFocus"
    >
      <div v-if="profile" class="flex flex-col items-center">
        <div
          class="confirm-pin-tile"
          :class="{ 'is-compact': profile.initials.length > 1 }"
          :style="{ '--c': profile.color }"
          aria-hidden="true"
        >
          {{ profile.initials }}
        </div>
        <DialogTitle class="mt-4 text-xl font-semibold tracking-tight">
          {{ title }}
        </DialogTitle>
        <DialogDescription
          class="mt-2 max-w-[22rem] text-[13px] leading-snug"
          :class="action === 'delete' ? 'text-[#f87171]' : 'text-muted-foreground'"
        >
          {{ body }}
        </DialogDescription>
      </div>

      <div class="mt-[22px]">
        <PinInput
          ref="pinInputRef"
          :model-value="value"
          :error="error"
          :shaking="shaking"
          :disabled="busy"
          :aria-label="title"
          @update:model-value="setValue"
        />
      </div>

      <p v-if="error" class="mt-2 text-[13px] font-medium text-[#f87171]">Wrong PIN</p>

      <div class="mt-6 flex justify-center">
        <Button type="button" variant="outline" @click="onOpenChange(false)">Cancel</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.confirm-pin-tile {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 10px;
  background: var(--c);
  color: #fff;
  font-size: 32px;
  font-weight: 600;
  line-height: 1;
}

.confirm-pin-tile.is-compact {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.03em;
}
</style>
