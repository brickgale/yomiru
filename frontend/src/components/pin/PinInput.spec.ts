import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PinInput from './PinInput.vue'

describe('PinInput', () => {
  it('renders six boxes and accepts 4 to 6 digits', async () => {
    const wrapper = mount(PinInput, { props: { modelValue: '', autofocus: false } })

    expect(wrapper.findAll('.pin-box')).toHaveLength(6)

    await wrapper.get('input').setValue('12ab34')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual(['1234'])

    await wrapper.setProps({ modelValue: '1234' })
    expect(wrapper.findAll('.pin-box.is-filled')).toHaveLength(4)

    await wrapper.get('input').setValue('987654321')
    expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual(['987654'])
  })

  it('marks the field invalid when error is set', () => {
    const wrapper = mount(PinInput, {
      props: { modelValue: '', error: true, autofocus: false },
    })

    expect(wrapper.get('input').attributes('aria-invalid')).toBe('true')
    expect(wrapper.classes()).toContain('is-error')
  })
})
