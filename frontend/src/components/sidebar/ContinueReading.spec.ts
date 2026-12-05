import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { useProfilesStore } from '@/stores/profiles'
import { defaultProfile } from '@/test/profiles'
import { createTestPinia, createTestRouter, stubRoutes } from '@/test/mount'
import ContinueReading from './ContinueReading.vue'

vi.mock('@/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/api')>()
  return {
    ...actual,
    api: {
      ...actual.api,
      getHistory: vi.fn(),
      getProgress: vi.fn(),
    },
  }
})

const historyEntry = {
  id: 'h1',
  mangaId: 'm1',
  chapterPath: 'Chapter 12',
  pageNumber: 7,
  timestamp: '2026-12-05T00:00:00.000Z',
  manga: {
    id: 'm1',
    title: 'Solo Leveling',
    altTitle: null,
    path: '/manga/solo',
    coverImage: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
}

async function mountList() {
  const pinia = createTestPinia()
  const store = useProfilesStore(pinia)
  store.activeProfileId = defaultProfile.id
  const router = createTestRouter([
    ...stubRoutes,
    { path: '/v/:id/chapter/:chapterId', component: { template: '<div>reader</div>' } },
  ])
  await router.push('/')
  await router.isReady()
  const wrapper = mount(ContinueReading, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  return { wrapper, router, store }
}

describe('ContinueReading', () => {
  beforeEach(() => {
    vi.mocked(api.getHistory).mockReset()
    vi.mocked(api.getProgress).mockReset()
    vi.mocked(api.getHistory).mockResolvedValue({
      data: [historyEntry],
      pagination: {
        currentPage: 1,
        pageSize: 3,
        totalPages: 1,
        totalItems: 1,
        hasNext: false,
        hasPrev: false,
      },
    })
  })

  it('shows chapter page progress instead of overall series progress', async () => {
    vi.mocked(api.getProgress).mockResolvedValue({
      id: 'p1',
      mangaId: 'm1',
      lastChapterPath: 'Chapter 12',
      lastPageNumber: 7,
      farthestChapterPath: 'Chapter 20',
      farthestPageNumber: 3,
      updatedAt: '2026-12-05T00:00:00.000Z',
      overallProgress: 80,
      chapterProgress: (8 / 24) * 100,
      chapterPageCount: 24,
      chapterPageNumber: 8,
    })

    const { wrapper } = await mountList()

    expect(wrapper.text()).toContain('Solo Leveling')
    expect(wrapper.text()).toContain('Ch. 12 · 8/24')
    expect(wrapper.text()).not.toContain('80')

    const bar = wrapper.get('[role="progressbar"]')
    expect(bar.attributes('title')).toBe('Ch. 12 · 8/24')
    expect(bar.attributes('aria-label')).toBe('Chapter 12, page 8 of 24')
    const fill = bar.get('div')
    expect(fill.attributes('style')).toContain('33.333')
  })

  it('hides the bar when chapter progress cannot be computed', async () => {
    vi.mocked(api.getProgress).mockResolvedValue({
      id: 'p1',
      mangaId: 'm1',
      lastChapterPath: 'Chapter 12',
      lastPageNumber: 7,
      farthestChapterPath: 'Chapter 12',
      farthestPageNumber: 7,
      updatedAt: '2026-12-05T00:00:00.000Z',
      overallProgress: 0,
      chapterProgress: null,
      chapterPageCount: 0,
      chapterPageNumber: 0,
    })

    const { wrapper } = await mountList()

    expect(wrapper.text()).toContain('Ch. 12 · Pg 8')
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
  })

  it('fills the bar when the last-read chapter is finished', async () => {
    vi.mocked(api.getProgress).mockResolvedValue({
      id: 'p1',
      mangaId: 'm1',
      lastChapterPath: 'Chapter 12',
      lastPageNumber: 23,
      farthestChapterPath: 'Chapter 12',
      farthestPageNumber: 23,
      updatedAt: '2026-12-05T00:00:00.000Z',
      overallProgress: 50,
      chapterProgress: 100,
      chapterPageCount: 24,
      chapterPageNumber: 24,
    })

    const { wrapper } = await mountList()

    expect(wrapper.text()).toContain('Ch. 12 · 24/24')
    const fill = wrapper.get('[role="progressbar"]').get('div')
    expect(fill.attributes('style')).toContain('100%')
  })
})
