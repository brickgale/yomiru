<script setup lang="ts">
import { Library, Scroll, Bookmark, Settings } from 'lucide-vue-next'
import { Logo } from '@/components/logo'
import { APP_CONFIG } from '@/constants/app'
import ProfileSwitcher from './ProfileSwitcher.vue'
import ContinueReading from './ContinueReading.vue'

interface Props {
  isOpen: boolean
  readerView?: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  close: []
  'toggle-settings': []
}>()

const navItems = [
  { icon: Library, label: 'Library', to: '/' },
  { icon: Scroll, label: 'History', to: '/history' },
  { icon: Bookmark, label: 'Bookmarks', to: '/bookmarks' },
]

const handleNavClick = () => {
  // Only close sidebar on mobile (< 1024px)
  if (window.innerWidth < 1024) {
    emit('close')
  }
}

const handleNavigate = (navigateFn: () => void) => {
  navigateFn()
  handleNavClick()
}
</script>

<template>
  <!-- Mobile overlay -->
  <Transition
    enter-active-class="transition-opacity duration-200"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-200"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isOpen"
      class="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm lg:hidden"
      @click="$emit('close')"
    />
  </Transition>

  <!-- Sidebar -->
  <aside
    :class="[
      'fixed left-0 top-0 z-50 h-screen w-64 border-r bg-background transition-transform duration-300',
      isOpen ? 'translate-x-0' : '-translate-x-full',
      readerView ? '' : 'lg:translate-x-0',
    ]"
    :inert="!isOpen ? true : undefined"
    :aria-hidden="!isOpen ? 'true' : 'false'"
  >
    <div class="flex h-full flex-col">
      <!-- Header -->
      <div class="flex h-14 items-center justify-center border-b px-4">
        <router-link to="/" class="flex items-center gap-2 hover:opacity-80 transition-opacity">
          <Logo :width="32" :height="32" />
          <span :class="APP_CONFIG.brandClasses">{{ APP_CONFIG.name }}</span>
        </router-link>
      </div>

      <!-- Navigation -->
      <nav class="p-4">
        <div class="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Browse
        </div>
        <div class="space-y-1">
          <router-link
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            custom
            v-slot="{ navigate, href, isExactActive }"
          >
            <a
              :href="href"
              :class="[
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isExactActive
                  ? 'bg-primary/10 text-primary border-r-4 border-primary'
                  : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
              ]"
              @click="e => handleNavigate(() => navigate(e))"
            >
              <component :is="item.icon" class="h-5 w-5" />
              {{ item.label }}
            </a>
          </router-link>
        </div>
      </nav>

      <ContinueReading />

      <!-- Profile switcher + Settings -->
      <div class="mt-auto flex flex-col border-t border-border px-4 pb-4 pt-4">
        <ProfileSwitcher />
        <button
          class="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors text-muted-foreground hover:bg-primary/10 hover:text-primary"
          @click="emit('toggle-settings')"
        >
          <Settings class="h-5 w-5" />
          Settings
        </button>
      </div>
    </div>
  </aside>
</template>
