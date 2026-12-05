<script setup lang="ts">
import { ref } from 'vue'
import { Check } from 'lucide-vue-next'
import { COLOR_PRESETS, applyColorTheme, resolveColorTheme } from '@/theme'
import { cn } from '@/lib/utils'

const currentId = ref(resolveColorTheme().presetId)

const selectPreset = (id: string) => {
  applyColorTheme(id)
  currentId.value = id
}

const swatchStyle = (channels: string) => ({ backgroundColor: `hsl(${channels})` })
</script>

<template>
  <div class="space-y-3">
    <div>
      <h3 class="text-sm font-semibold">Colour theme</h3>
      <p class="mt-1 text-sm text-muted-foreground">
        Primary and accent colours for buttons, highlights, and the logo. Saved on this device.
      </p>
    </div>
    <div role="radiogroup" aria-label="Colour theme" class="grid grid-cols-3 gap-2">
      <button
        v-for="preset in COLOR_PRESETS"
        :key="preset.id"
        type="button"
        role="radio"
        :aria-checked="preset.id === currentId"
        :aria-label="preset.label"
        :class="
          cn(
            'group flex flex-col items-center gap-2 rounded-lg border px-2 py-3 text-center transition-colors',
            'hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            preset.id === currentId ? 'border-primary bg-primary/5' : 'border-border bg-background'
          )
        "
        @click="selectPreset(preset.id)"
      >
        <span class="relative h-10 w-10 shrink-0">
          <span
            class="absolute inset-0 rounded-full shadow-sm ring-1 ring-black/10"
            :style="swatchStyle(preset.light.primary)"
          />
          <span
            class="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-background"
            :style="swatchStyle(preset.light.accent)"
          />
          <span
            v-if="preset.id === currentId"
            class="absolute inset-0 flex items-center justify-center text-primary-foreground"
          >
            <Check class="h-4 w-4" :stroke-width="3" />
          </span>
        </span>
        <span
          :class="
            cn(
              'text-xs font-medium leading-none',
              preset.id === currentId ? 'text-foreground' : 'text-muted-foreground'
            )
          "
        >
          {{ preset.label }}
        </span>
      </button>
    </div>
  </div>
</template>
