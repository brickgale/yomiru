<script setup lang="ts">
import { useId } from 'vue'

const props = withDefaults(
  defineProps<{
    width?: number
    height?: number
    class?: string
  }>(),
  {
    width: 32,
    height: 32,
  }
)

const shadeId = useId()
</script>

<template>
  <svg
    :width="width"
    :height="height"
    viewBox="0 0 512 512"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    :class="['block shrink-0', props.class]"
    :style="{ '--logo-primary': 'hsl(var(--primary))' }"
    aria-hidden="true"
  >
    <!-- Marie's logo-tile.svg: rounded primary tile, white book, no ribbon. -->
    <defs>
      <linearGradient :id="shadeId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".12" />
        <stop offset="1" stop-color="#000" stop-opacity=".22" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="112" fill="var(--logo-primary, #197a7a)" />
    <rect width="512" height="512" rx="112" :fill="`url(#${shadeId})`" />
    <g transform="translate(256 256) scale(1.22) translate(-256 -256)">
      <g transform="translate(0 -8)">
        <polygon
          points="104,146 248,198 248,382 104,334"
          fill="#fff"
          stroke="#fff"
          stroke-width="20"
          stroke-linejoin="round"
        />
        <polygon
          points="124,174 230,212 230,262 124,226"
          fill="var(--logo-primary, #197a7a)"
          stroke="var(--logo-primary, #197a7a)"
          stroke-width="14"
          stroke-linejoin="round"
        />
        <polygon
          points="124,248 168,263 168,326 124,312"
          fill="var(--logo-primary, #197a7a)"
          stroke="var(--logo-primary, #197a7a)"
          stroke-width="14"
          stroke-linejoin="round"
          opacity=".55"
        />
        <polygon
          points="188,270 230,284 230,350 188,335"
          fill="var(--logo-primary, #197a7a)"
          stroke="var(--logo-primary, #197a7a)"
          stroke-width="14"
          stroke-linejoin="round"
        />
        <g transform="translate(512 0) scale(-1 1)">
          <polygon
            points="104,146 248,198 248,382 104,334"
            fill="#fff"
            stroke="#fff"
            stroke-width="20"
            stroke-linejoin="round"
          />
          <polygon
            points="124,174 230,212 230,262 124,226"
            fill="var(--logo-primary, #197a7a)"
            stroke="var(--logo-primary, #197a7a)"
            stroke-width="14"
            stroke-linejoin="round"
          />
          <polygon
            points="124,248 168,263 168,326 124,312"
            fill="var(--logo-primary, #197a7a)"
            stroke="var(--logo-primary, #197a7a)"
            stroke-width="14"
            stroke-linejoin="round"
            opacity=".55"
          />
          <polygon
            points="188,270 230,284 230,350 188,335"
            fill="var(--logo-primary, #197a7a)"
            stroke="var(--logo-primary, #197a7a)"
            stroke-width="14"
            stroke-linejoin="round"
          />
        </g>
      </g>
    </g>
  </svg>
</template>
