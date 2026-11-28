<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { Lock, Plus, Settings2 } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { useProfilesStore, type Profile } from '@/stores/profiles'
import { UnlockProfileDialog } from '@/components/pin'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

const router = useRouter()
const profilesStore = useProfilesStore()
const { profiles, activeProfileId, canAddProfile } = storeToRefs(profilesStore)
const unlocking = ref<Profile | null>(null)
const unlockOpen = ref(false)

type TipSide = 'right' | 'bottom'
const tipSides = ref<Record<string, TipSide>>({})

const isCompactInitials = (initials: string) => initials.length > 1

const profileLabel = (name: string, locked: boolean, isActive: boolean) => {
  const parts = [name]
  if (isActive) parts.push('current profile')
  if (locked) parts.push('PIN locked')
  return parts.join(', ')
}

const onSelectProfile = (profile: Profile) => {
  if (profile.id === activeProfileId.value) return
  if (profile.locked) {
    unlocking.value = profile
    unlockOpen.value = true
    return
  }
  void profilesStore.selectProfile(profile.id)
}

const onUnlockOpenChange = (open: boolean) => {
  unlockOpen.value = open
  if (!open) unlocking.value = null
}

const TIP_SIDE_OFFSET = 8
const TIP_EDGE_PAD = 8
/** Enough room for a short name like "Add profile" at 11px / 600. */
const TIP_MIN_ROOM = 108

const setTipSide = (id: string, event: Event) => {
  const el = event.currentTarget as HTMLElement
  const sidebar = el.closest('aside')
  if (!sidebar) {
    tipSides.value[id] = 'right'
    return
  }
  const avatar = el.getBoundingClientRect()
  const box = sidebar.getBoundingClientRect()
  const room = box.right - avatar.right - TIP_SIDE_OFFSET - TIP_EDGE_PAD
  tipSides.value[id] = room >= TIP_MIN_ROOM ? 'right' : 'bottom'
}
</script>

<template>
  <div class="profile-switcher px-3">
    <div class="mb-2 flex items-center justify-between gap-2">
      <div
        class="profile-switcher-label text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        Switch profile
      </div>
      <button
        type="button"
        class="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:text-primary"
        aria-label="Manage profiles"
        title="Manage profiles"
        @click="router.push({ path: '/settings/profiles' })"
      >
        <Settings2 :size="15" :stroke-width="2" />
      </button>
    </div>
    <TooltipProvider :delay-duration="0">
      <div
        class="profile-switcher-stack flex items-center pl-0.5"
        role="group"
        aria-label="Switch profile"
      >
        <Tooltip v-for="profile in profiles" :key="profile.id">
          <TooltipTrigger as-child>
            <button
              type="button"
              class="profile-avatar"
              :class="{
                'is-active': profile.id === activeProfileId,
                'is-compact': isCompactInitials(profile.initials),
              }"
              :style="{ '--c': profile.color }"
              :aria-current="profile.id === activeProfileId ? 'true' : undefined"
              :aria-label="
                profileLabel(profile.name, profile.locked, profile.id === activeProfileId)
              "
              @mouseenter="setTipSide(profile.id, $event)"
              @focus="setTipSide(profile.id, $event)"
              @click="onSelectProfile(profile)"
            >
              {{ profile.initials }}
              <span v-if="profile.locked" class="profile-lock" aria-hidden="true">
                <Lock :size="7" :stroke-width="2.5" />
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent
            :side="tipSides[profile.id] ?? 'right'"
            :side-offset="8"
            :avoid-collisions="false"
            class="border-0 bg-foreground px-2 py-[3px] text-[11px] font-semibold leading-tight text-background shadow-md"
          >
            {{ profile.name }}
          </TooltipContent>
        </Tooltip>
        <Tooltip v-if="canAddProfile">
          <TooltipTrigger as-child>
            <button
              type="button"
              class="profile-avatar is-add"
              aria-label="Add profile"
              @mouseenter="setTipSide('add', $event)"
              @focus="setTipSide('add', $event)"
              @click="router.push({ path: '/settings/profiles/new' })"
            >
              <Plus :size="14" :stroke-width="2" />
            </button>
          </TooltipTrigger>
          <TooltipContent
            :side="tipSides.add ?? 'right'"
            :side-offset="8"
            :avoid-collisions="false"
            class="border-0 bg-foreground px-2 py-[3px] text-[11px] font-semibold leading-tight text-background shadow-md"
          >
            Add profile
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
    <UnlockProfileDialog
      :profile="unlocking"
      :open="unlockOpen"
      @update:open="onUnlockOpenChange"
    />
  </div>
</template>

<style scoped>
.profile-switcher-label {
  /* Pin the muted color so a parent hover cannot invert or recolor the label. */
  color: hsl(var(--muted-foreground));
}

.profile-switcher-stack {
  isolation: isolate;
}

.profile-avatar {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  min-width: 32px;
  max-width: 32px;
  flex: none;
  margin-left: 5px;
  padding: 0;
  aspect-ratio: 1;
  overflow: visible;
  border-radius: 50%;
  border: 2.5px solid hsl(var(--background));
  background: var(--c);
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
  cursor: pointer;
  translate: 0 0;
  scale: 1;
  transition:
    translate 0.22s cubic-bezier(0.22, 0.7, 0.3, 1),
    scale 0.22s cubic-bezier(0.22, 0.7, 0.3, 1),
    box-shadow 0.22s ease;
}

.profile-avatar:first-child {
  margin-left: 0;
}

.profile-avatar.is-active {
  box-shadow: 0 0 0 2px hsl(var(--primary));
}

/* 8px after the 32px active box (~6px clear after the 2px ring). */
.profile-avatar.is-active + .profile-avatar {
  margin-left: 8px;
}

.profile-avatar.is-compact {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.profile-avatar.is-add {
  background: hsl(var(--background));
  color: hsl(var(--muted-foreground));
  border: 2px dashed hsl(var(--muted-foreground) / 0.4);
}

.profile-avatar:hover,
.profile-avatar:focus-visible {
  z-index: 10;
  translate: 0 -5px;
  scale: 1.14;
}

.profile-avatar:focus-visible {
  outline: 2px solid hsl(var(--primary));
  outline-offset: 2px;
}

.profile-lock {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: grid;
  place-items: center;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid hsl(var(--background));
  background: #1c1917;
  color: #d6d3d1;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .profile-avatar {
    transition-duration: 0.01ms;
  }

  .profile-avatar:hover,
  .profile-avatar:focus-visible {
    translate: 0 0;
    scale: 1;
  }
}
</style>
