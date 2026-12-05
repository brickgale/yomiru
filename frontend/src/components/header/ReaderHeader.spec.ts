import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createTestRouter } from '@/test/mount'
import ReaderHeader from './ReaderHeader.vue'

const tooltipStubs = {
  TooltipProvider: { template: '<div><slot /></div>' },
  Tooltip: { template: '<div><slot /></div>' },
  TooltipTrigger: { template: '<div><slot /></div>' },
  TooltipContent: { template: '<div class="tooltip-content"><slot /></div>' },
}

async function mountHeader(props: { bookmarked?: boolean } = {}) {
  const router = createTestRouter([
    { path: '/', component: { template: '<div>home</div>' } },
    { path: '/v/:id', component: { template: '<div>info</div>' } },
  ])
  await router.push('/v/m1')
  await router.isReady()
  return mount(ReaderHeader, {
    props: {
      mangaTitle: 'One Piece',
      mangaId: 'm1',
      currentPage: 0,
      totalPages: 10,
      webtoonMode: false,
      bookmarked: false,
      ...props,
    },
    slots: {
      pagination: '<div data-test="pagination">pages</div>',
    },
    global: {
      plugins: [router],
      stubs: tooltipStubs,
    },
  })
}

describe('ReaderHeader', () => {
  it('renders an add-bookmark button and emits bookmark when clicked', async () => {
    const wrapper = await mountHeader()
    const button = wrapper.get('button[aria-label="Add bookmark"]')

    expect(button.attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('.tooltip-content').text()).toContain('Add Bookmark')

    await button.trigger('click')
    expect(wrapper.emitted('bookmark')).toHaveLength(1)
  })

  it('shows a remove-bookmark control when the current page is bookmarked', async () => {
    const wrapper = await mountHeader({ bookmarked: true })
    const button = wrapper.get('button[aria-label="Remove bookmark"]')

    expect(button.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('Remove Bookmark')

    await button.trigger('click')
    expect(wrapper.emitted('bookmark')).toHaveLength(1)
  })
})
