import { describe, expect, it, vi } from 'vitest'
import { usePinInput } from './usePinInput'

describe('usePinInput', () => {
  it('keeps only digits and caps the value at 6 characters', () => {
    const pin = usePinInput()
    pin.setValue('12ab34c')
    expect(pin.value.value).toBe('1234')

    pin.setValue('9876543210')
    expect(pin.value.value).toBe('987654')
  })

  it('calls onAttempt once the PIN reaches 4 digits and succeeds for a 4-digit match', async () => {
    const onAttempt = vi.fn().mockResolvedValue(true)
    const pin = usePinInput({ onAttempt })

    pin.setValue('123')
    await Promise.resolve()
    expect(onAttempt).not.toHaveBeenCalled()

    pin.setValue('1234')
    await Promise.resolve()
    expect(onAttempt).toHaveBeenCalledTimes(1)
    expect(onAttempt).toHaveBeenCalledWith('1234')
    expect(pin.error.value).toBe(false)
    expect(pin.value.value).toBe('1234')
  })

  it('does not fail early when a short PIN is wrong so the user can type 5 or 6 digits', async () => {
    const onAttempt = vi.fn().mockResolvedValue(false)
    const pin = usePinInput({ onAttempt })

    pin.setValue('1234')
    await Promise.resolve()
    expect(onAttempt).toHaveBeenCalledWith('1234')
    expect(pin.error.value).toBe(false)
    expect(pin.value.value).toBe('1234')

    pin.setValue('12345')
    await Promise.resolve()
    expect(onAttempt).toHaveBeenCalledWith('12345')
    expect(pin.error.value).toBe(false)
  })

  it('clears the value and flags an error when a 6-digit PIN does not match', async () => {
    const onAttempt = vi.fn().mockResolvedValue(false)
    const pin = usePinInput({ onAttempt })

    pin.setValue('654321')
    await Promise.resolve()
    expect(onAttempt).toHaveBeenCalledWith('654321')
    expect(pin.error.value).toBe(true)
    expect(pin.shaking.value).toBe(true)
    expect(pin.value.value).toBe('')
  })
})
