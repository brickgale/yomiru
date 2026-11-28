<template>
  <div v-if="isLaunchView" class="min-h-screen bg-background text-foreground">
    <Toaster />
    <RouteProgressBar />
    <router-view />
  </div>

  <div v-else class="flex min-h-screen bg-background text-foreground">
    <Toaster />
    <RouteProgressBar />

    <!-- Left Sidebar -->
    <Sidebar
      :is-open="sidebarOpen"
      :reader-view="isReaderView"
      @close="sidebarOpen = false"
      @toggle-settings="settingsOpen = !settingsOpen"
    />

    <!-- Main Content Area -->
    <div class="flex flex-1 flex-col lg:ml-64">
      <!-- Top Header -->
      <MainHeader v-if="!isReaderView" @toggle-sidebar="sidebarOpen = !sidebarOpen" />

      <!-- Page Content -->
      <main
        :class="[
          isReaderView ? 'flex-1 pt-14' : 'w-full lg:container mx-auto flex-1 px-6 py-4 pt-20',
        ]"
      >
        <router-view v-slot="{ Component }">
          <component
            :is="Component"
            :key="activeProfileId ?? 'no-profile'"
            @toggle-sidebar="sidebarOpen = !sidebarOpen"
          />
        </router-view>
      </main>
    </div>

    <!-- Right Settings Drawer -->
    <SettingsDrawer v-model:open="settingsOpen" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { Toaster } from '@/components/ui/sonner'
import { MainHeader } from '@/components/header'
import { Sidebar } from '@/components/sidebar'
import { SettingsDrawer } from '@/components/settings'
import { RouteProgressBar } from '@/components/progress-bar'
import { useProfilesStore } from '@/stores/profiles'
import { useDark } from '@vueuse/core'

useDark({
  selector: 'html',
  attribute: 'class',
  valueDark: 'dark',
  valueLight: '',
})

const route = useRoute()
const { activeProfileId } = storeToRefs(useProfilesStore())

// Hide header and sidebar in reader view (only when actively reading a chapter)
const isReaderView = computed(
  (): boolean => !!(route.path.startsWith('/v/') && route.params.id && route.params.chapterId)
)

const isLaunchView = computed((): boolean => route.meta.layout === 'blank')

// Initialize sidebar open state based on viewport width
const sidebarOpen = ref(typeof window !== 'undefined' && window.innerWidth >= 1024)
const settingsOpen = ref(false)

// Open sidebar by default on desktop
onMounted(() => {
  // Ensure sidebar is open on desktop in case of edge cases
  if (window.innerWidth >= 1024) {
    sidebarOpen.value = true
  }

  // Add resize listener to always show sidebar on desktop
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})

const handleResize = () => {
  // Always show sidebar on desktop
  if (window.innerWidth >= 1024) {
    sidebarOpen.value = true
  }
}

// Prevent layout shift when modal/select opens by preserving scrollbar space
const observer = new MutationObserver(() => {
  const hasOverflowHidden = document.body.style.overflow === 'hidden'
  if (hasOverflowHidden) {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.paddingRight = scrollbarWidth > 0 ? `${scrollbarWidth}px` : '0'
  } else {
    document.body.style.paddingRight = ''
  }
})

observer.observe(document.body, { attributes: true, attributeFilter: ['style'] })
</script>
