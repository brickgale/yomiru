import { ref } from 'vue'

export interface UsePinInputOptions {
  minLength?: number
  maxLength?: number
  /** Called when the value reaches minLength..maxLength. Return true if the PIN matched. */
  onAttempt?: (pin: string) => boolean | Promise<boolean>
}

const DIGITS = /^\d*$/

/** Shared 4–6 digit PIN state for the unlock dialog and future manage-profile screens. */
export function usePinInput(options: UsePinInputOptions = {}) {
  const minLength = options.minLength ?? 4
  const maxLength = options.maxLength ?? 6

  const value = ref('')
  const error = ref(false)
  const shaking = ref(false)

  let attemptId = 0
  let shakeTimer: ReturnType<typeof setTimeout> | undefined

  const reset = () => {
    attemptId += 1
    value.value = ''
    error.value = false
    shaking.value = false
    if (shakeTimer) {
      clearTimeout(shakeTimer)
      shakeTimer = undefined
    }
  }

  const fail = () => {
    attemptId += 1
    value.value = ''
    error.value = true
    shaking.value = true
    if (shakeTimer) clearTimeout(shakeTimer)
    shakeTimer = setTimeout(() => {
      shaking.value = false
      shakeTimer = undefined
    }, 400)
  }

  const considerAttempt = async (pin: string) => {
    if (pin.length < minLength || pin.length > maxLength || !options.onAttempt) return
    const id = ++attemptId
    const matched = await options.onAttempt(pin)
    if (id !== attemptId) return
    if (matched) {
      error.value = false
      return
    }
    if (pin.length === maxLength && value.value === pin) {
      fail()
    }
  }

  const setValue = (next: string) => {
    const digits = next.replace(/\D/g, '').slice(0, maxLength)
    if (!DIGITS.test(digits)) return
    value.value = digits
    error.value = false
    void considerAttempt(digits)
  }

  return {
    value,
    error,
    shaking,
    minLength,
    maxLength,
    setValue,
    reset,
    fail,
  }
}
