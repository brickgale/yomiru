<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { api, type ReadingHistory } from '@/api'
import { useMangaUtils } from '@/composables/useMangaUtils'
import { useProfilesStore } from '@/stores/profiles'

interface ContinueItem {
  id: string
  title: string
  chapter: string
  page: number
  pageCount: number | null
  progress: number | null
  coverUrl?: string
  to: { path: string; query: { page: string } }
}

const route = useRoute()
const { activeProfileId } = storeToRefs(useProfilesStore())
const { getCoverUrl } = useMangaUtils()
const items = ref<ContinueItem[]>([])
const loaded = ref(false)

const chapterNumber = (chapterPath: string) => {
  const name = chapterPath.split('/').pop() || chapterPath
  const match = name.match(/(\d+(?:\.\d+)?)/)
  return match ? match[1] : name
}

const chapterLabel = (item: ContinueItem) =>
  item.pageCount
    ? `Ch. ${item.chapter} · ${item.page}/${item.pageCount}`
    : `Ch. ${item.chapter} · Pg ${item.page}`

const toItem = async (entry: ReadingHistory): Promise<ContinueItem> => {
  let chapterPath = entry.chapterPath
  let lastPageNumber = entry.pageNumber
  let page = entry.pageNumber + 1
  let progress: number | null = null
  let pageCount: number | null = null

  try {
    const result = await api.getProgress(entry.mangaId)
    if (result) {
      chapterPath = result.lastChapterPath
      lastPageNumber = result.lastPageNumber
      page = result.lastPageNumber + 1
      if (
        result.chapterPageCount &&
        result.chapterPageCount > 0 &&
        result.chapterProgress != null
      ) {
        progress = result.chapterProgress
        pageCount = result.chapterPageCount
        page = result.chapterPageNumber ?? page
        if (page > pageCount) page = pageCount
      }
    }
  } catch (error) {
    console.error('Failed to load progress:', error)
  }

  return {
    id: entry.id,
    title: entry.manga?.title || 'Unknown',
    chapter: chapterNumber(chapterPath),
    page,
    pageCount,
    progress,
    coverUrl: getCoverUrl(entry.manga),
    to: {
      path: `/v/${entry.mangaId}/chapter/${encodeURIComponent(chapterPath)}`,
      query: { page: String(lastPageNumber) },
    },
  }
}

const load = async () => {
  if (!activeProfileId.value) {
    items.value = []
    loaded.value = true
    return
  }

  try {
    const response = await api.getHistory(1, 3)
    items.value = await Promise.all(response.data.slice(0, 3).map(toItem))
  } catch (error) {
    console.error('Failed to load continue reading:', error)
    items.value = []
  } finally {
    loaded.value = true
  }
}

watch([activeProfileId, () => route.fullPath], load, { immediate: true })
</script>

<template>
  <section v-if="loaded && items.length > 0" class="border-t border-border px-4 pb-2 pt-4">
    <div class="mb-2 flex items-center justify-between px-3">
      <div class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Continue reading
      </div>
      <router-link
        to="/history"
        class="text-xs font-medium text-muted-foreground hover:text-primary"
      >
        See all
      </router-link>
    </div>
    <router-link
      v-for="item in items"
      :key="item.id"
      :to="item.to"
      class="group flex items-center gap-2.5 rounded-lg px-3 py-1.5 hover:bg-primary/10"
    >
      <div
        class="h-[38px] w-[28px] shrink-0 overflow-hidden rounded-[4px] bg-muted bg-cover bg-center"
        :style="item.coverUrl ? { backgroundImage: `url(${item.coverUrl})` } : undefined"
        aria-hidden="true"
      />
      <div class="min-w-0 flex-1">
        <div
          class="truncate text-[13px] font-medium leading-tight group-hover:text-primary"
          :title="item.title"
        >
          {{ item.title }}
        </div>
        <div class="mt-0.5 text-[11px] text-muted-foreground" :title="chapterLabel(item)">
          {{ chapterLabel(item) }}
        </div>
        <div
          v-if="item.progress != null"
          class="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          :aria-valuenow="Math.round(item.progress)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="
            item.pageCount
              ? `Chapter ${item.chapter}, page ${item.page} of ${item.pageCount}`
              : undefined
          "
          :title="chapterLabel(item)"
        >
          <div
            class="h-full rounded-full bg-primary"
            :style="{ width: `${Math.min(Math.max(item.progress, 0), 100)}%` }"
          />
        </div>
      </div>
    </router-link>
  </section>
</template>
