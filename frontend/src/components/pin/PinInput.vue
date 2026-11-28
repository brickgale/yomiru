<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    error?: boolean
    shaking?: boolean
    disabled?: boolean
    maxLength?: number
    optionalFrom?: number
    ariaLabel?: string
    autofocus?: boolean
  }>(),
  {
    error: false,
    shaking: false,
    disabled: false,
    maxLength: 6,
    optionalFrom: 5,
    ariaLabel: 'PIN',
    autofocus: true,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const length = computed(() => props.maxLength)
const slots = computed(() => Array.from({ length: length.value }, (_, index) => index))

const focusInput = () => {
  inputRef.value?.focus()
}

const onInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  const digits = target.value.replace(/\D/g, '').slice(0, props.maxLength)
  target.value = digits
  emit('update:modelValue', digits)
}

watch(
  () => props.modelValue,
  async value => {
    await nextTick()
    if (inputRef.value && inputRef.value.value !== value) {
      inputRef.value.value = value
    }
    if (props.error || value.length === 0) {
      focusInput()
    }
  }
)

defineExpose({ focus: focusInput })
</script>

<template>
  <div class="pin-input" :class="{ 'is-error': error, 'is-shaking': shaking }" @click="focusInput">
    <input
      ref="inputRef"
      class="pin-input-field"
      type="text"
      inputmode="numeric"
      pattern="[0-9]*"
      autocomplete="one-time-code"
      :maxlength="maxLength"
      :disabled="disabled"
      :value="modelValue"
      :aria-label="ariaLabel"
      :aria-invalid="error ? true : undefined"
      :autofocus="autofocus"
      @input="onInput"
    />
    <div class="pin-input-boxes" aria-hidden="true">
      <div
        v-for="index in slots"
        :key="index"
        class="pin-box"
        :class="{
          'is-optional': index + 1 >= optionalFrom,
          'is-filled': modelValue.length > index,
          'is-active':
            !disabled &&
            (modelValue.length === index ||
              (modelValue.length === maxLength && index === maxLength - 1)),
        }"
      >
        <span v-if="modelValue.length > index" class="pin-dot">•</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pin-input {
  position: relative;
  display: flex;
  justify-content: center;
}

.pin-input-field {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  border: 0;
  padding: 0;
  margin: 0;
  color: transparent;
  caret-color: transparent;
  background: transparent;
  cursor: text;
}

.pin-input-boxes {
  display: flex;
  gap: 10px;
  pointer-events: none;
}

.pin-box {
  display: grid;
  place-items: center;
  width: 44px;
  height: 52px;
  border-radius: 10px;
  border: 1.5px solid hsl(var(--border));
  background: hsl(var(--muted) / 0.55);
  color: hsl(var(--foreground));
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    background-color 0.15s ease;
}

.pin-box.is-optional {
  border-style: dashed;
  background: transparent;
}

.pin-box.is-filled {
  border-color: hsl(var(--primary));
  border-style: solid;
  background: hsl(var(--muted) / 0.55);
}

.pin-box.is-active {
  border-color: hsl(var(--primary));
  box-shadow: 0 0 0 3px hsl(var(--primary) / 0.15);
}

.pin-dot {
  font-size: 22px;
  line-height: 1;
  transform: translateY(1px);
}

.pin-input.is-error .pin-box {
  border-color: #f87171;
  background: hsl(0 62% 20% / 0.18);
}

.pin-input.is-error .pin-box.is-optional {
  border-style: dashed;
  background: transparent;
}

.pin-input.is-shaking {
  animation: pin-shake 0.4s ease;
}

@keyframes pin-shake {
  0%,
  100% {
    translate: 0;
  }
  20% {
    translate: -8px;
  }
  40% {
    translate: 8px;
  }
  60% {
    translate: -8px;
  }
  80% {
    translate: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pin-input.is-shaking {
    animation: none;
  }
}
</style>
