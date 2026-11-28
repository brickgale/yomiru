<script setup lang="ts">
import { computed } from 'vue'
import { Lock, Pencil, Plus } from 'lucide-vue-next'
import type { Profile } from '@/api'

const props = withDefaults(
  defineProps<{
    profile?: Pick<Profile, 'name' | 'initials' | 'color' | 'locked'>
    add?: boolean
    manage?: boolean
    selected?: boolean
    dimmed?: boolean
    label?: string
  }>(),
  {
    add: false,
    manage: false,
    selected: false,
    dimmed: false,
  }
)

const caption = computed(() => {
  if (props.add) return props.label ?? 'Add profile'
  return props.profile?.name ?? props.label ?? ''
})

const isCompact = computed(() => (props.profile?.initials.length ?? 0) > 1)
</script>

<template>
  <button
    type="button"
    class="profile-tile"
    :class="{
      'is-add': add,
      'is-manage': manage && !add,
      'is-selected': selected,
      'is-dimmed': dimmed,
      'is-compact': isCompact,
    }"
    :style="profile && !add ? { '--c': profile.color } : undefined"
    :aria-pressed="selected ? true : undefined"
    :aria-label="add ? caption : `${caption}${profile?.locked ? ', PIN locked' : ''}`"
  >
    <span class="profile-tile-face">
      <template v-if="add">
        <Plus :size="52" :stroke-width="1.75" />
      </template>
      <template v-else>
        <span class="profile-tile-initials">{{ profile?.initials }}</span>
        <span v-if="manage" class="profile-tile-overlay" aria-hidden="true">
          <Pencil :size="32" :stroke-width="1.75" />
        </span>
      </template>
    </span>
    <span class="profile-tile-name">
      {{ caption }}
      <Lock
        v-if="profile?.locked && !add"
        class="profile-tile-lock"
        :size="16"
        :stroke-width="2"
        aria-hidden="true"
      />
    </span>
  </button>
</template>

<style scoped>
.profile-tile {
  width: 140px;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: center;
}

.profile-tile-face {
  position: relative;
  display: grid;
  place-items: center;
  width: 140px;
  height: 140px;
  border-radius: 0.75rem;
  background: var(--c);
  color: #fff;
  translate: 0 0;
  scale: 1;
  transition:
    scale 0.22s cubic-bezier(0.22, 0.7, 0.3, 1),
    box-shadow 0.22s ease;
}

.profile-tile-initials {
  font-size: 56px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1;
}

.profile-tile.is-compact .profile-tile-initials {
  font-size: 42px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.profile-tile.is-manage .profile-tile-initials {
  color: transparent;
}

.profile-tile-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: inherit;
  background: rgb(0 0 0 / 0.55);
  color: #fff;
  pointer-events: none;
}

.profile-tile.is-add .profile-tile-face {
  background: transparent;
  border: 2px dashed hsl(24 5.4% 34%);
  color: hsl(var(--muted-foreground));
}

.profile-tile:hover:not(.is-selected):not(.is-dimmed) .profile-tile-face,
.profile-tile:focus-visible:not(.is-selected):not(.is-dimmed) .profile-tile-face {
  scale: 1.05;
  box-shadow:
    0 0 0 3px hsl(var(--background)),
    0 0 0 6px hsl(var(--primary));
  z-index: 2;
}

.profile-tile.is-selected .profile-tile-face {
  box-shadow:
    0 0 0 3px hsl(var(--background)),
    0 0 0 6px hsl(var(--primary));
}

.profile-tile:focus-visible {
  outline: none;
}

.profile-tile.is-dimmed {
  opacity: 0.38;
  pointer-events: none;
}

.profile-tile-name {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  color: hsl(var(--muted-foreground));
  font-size: 16px;
  font-weight: 500;
  line-height: 1.2;
  transition: color 0.16s ease;
}

.profile-tile:hover .profile-tile-name,
.profile-tile:focus-visible .profile-tile-name,
.profile-tile.is-selected .profile-tile-name {
  color: hsl(var(--foreground));
}

.profile-tile-lock {
  flex: none;
  color: currentColor;
}

@media (prefers-reduced-motion: reduce) {
  .profile-tile-face,
  .profile-tile-name {
    transition-duration: 0.01ms;
  }

  .profile-tile:hover:not(.is-selected) .profile-tile-face,
  .profile-tile:focus-visible:not(.is-selected) .profile-tile-face {
    scale: 1;
  }
}
</style>
