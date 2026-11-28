<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Lock } from 'lucide-vue-next'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui'
import { api, type Profile } from '@/api'
import { useProfilesStore } from '@/stores/profiles'
import { usePinInput } from '@/composables/usePinInput'
import PinInput from './PinInput.vue'

const props = defineProps<{
  profile: Profile | null
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const store = useProfilesStore()
const pinInputRef = ref<{ focus: () => void } | null>(null)
const busy = ref(false)

const title = computed(() => (props.profile ? `Enter ${props.profile.name}'s PIN` : 'Enter PIN'))

const { value, error, shaking, setValue, reset } = usePinInput({
  onAttempt: async pin => {
    if (!props.profile || busy.value) return false
    busy.value = true
    try {
      const { valid } = await api.verifyProfilePin(props.profile.id, pin)
      if (!valid) return false
      await store.selectProfile(props.profile.id, pin)
      emit('update:open', false)
      return true
    } catch (err) {
      console.error('Failed to unlock profile:', err)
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
      class="max-w-[420px] gap-4 rounded-xl p-7 text-center sm:rounded-xl"
      @open-auto-focus="onOpenAutoFocus"
    >
      <div v-if="profile" class="flex flex-col items-center gap-3">
        <div
          class="unlock-avatar"
          :class="{ 'is-compact': profile.initials.length > 1 }"
          :style="{ '--c': profile.color }"
          aria-hidden="true"
        >
          {{ profile.initials }}
          <span class="unlock-lock">
            <Lock :size="10" :stroke-width="2.5" />
          </span>
        </div>
        <DialogTitle class="text-lg font-semibold leading-tight">
          {{ title }}
        </DialogTitle>
        <DialogDescription class="sr-only">
          Enter a 4 to 6 digit PIN. The profile opens automatically once the PIN matches. Press
          Escape to cancel.
        </DialogDescription>
      </div>

      <PinInput
        ref="pinInputRef"
        :model-value="value"
        :error="error"
        :shaking="shaking"
        :disabled="busy"
        :aria-label="title"
        @update:model-value="setValue"
      />

      <p v-if="error" class="text-[13px] font-medium text-[#f87171]">Wrong PIN</p>
      <p v-else class="text-[13px] text-muted-foreground">
        Opens automatically once the PIN matches · Esc to go back
      </p>

      <div class="flex justify-center">
        <Button type="button" variant="outline" @click="onOpenChange(false)">Cancel</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.unlock-avatar {
  position: relative;
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--c);
  color: #fff;
  font-size: 24px;
  font-weight: 600;
  line-height: 1;
}

.unlock-avatar.is-compact {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.unlock-lock {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid hsl(var(--background));
  background: #1c1917;
  color: #d6d3d1;
  pointer-events: none;
}
</style>
