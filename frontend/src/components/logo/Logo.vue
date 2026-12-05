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

const maskId = useId()
</script>

<template>
  <svg
    :width="width"
    :height="height"
    viewBox="91 91 330 330"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    :class="['block shrink-0 text-primary', props.class]"
    aria-hidden="true"
  >
    <defs>
      <mask :id="maskId">
        <rect x="0" y="0" width="512" height="512" fill="#fff" />
        <g transform="translate(0 -8)">
          <polygon
            points="124,174 230,212 230,262 124,226"
            fill="#000"
            stroke="#000"
            stroke-width="14"
            stroke-linejoin="round"
          />
          <polygon
            points="124,248 168,263 168,326 124,312"
            fill="#000"
            stroke="#000"
            stroke-width="14"
            stroke-linejoin="round"
          />
          <polygon
            points="188,270 230,284 230,350 188,335"
            fill="#000"
            stroke="#000"
            stroke-width="14"
            stroke-linejoin="round"
          />
          <g transform="translate(512 0) scale(-1 1)">
            <polygon
              points="124,174 230,212 230,262 124,226"
              fill="#000"
              stroke="#000"
              stroke-width="14"
              stroke-linejoin="round"
            />
            <polygon
              points="124,248 168,263 168,326 124,312"
              fill="#000"
              stroke="#000"
              stroke-width="14"
              stroke-linejoin="round"
            />
            <polygon
              points="188,270 230,284 230,350 188,335"
              fill="#000"
              stroke="#000"
              stroke-width="14"
              stroke-linejoin="round"
            />
          </g>
        </g>
      </mask>
    </defs>
    <g :mask="`url(#${maskId})`">
      <g transform="translate(0 -8)">
        <polygon
          points="104,146 248,198 248,382 104,334"
          fill="currentColor"
          stroke="currentColor"
          stroke-width="20"
          stroke-linejoin="round"
        />
        <g transform="translate(512 0) scale(-1 1)">
          <polygon
            points="104,146 248,198 248,382 104,334"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="20"
            stroke-linejoin="round"
          />
        </g>
      </g>
    </g>
    <g transform="translate(0 -8)">
      <path
        d="M352 158 L378 149 L378 168 L350 178Z"
        fill="var(--logo-accent, #39c6c6)"
        fill-opacity=".72"
      />
      <path d="M350 177 L378 167 V247 L364 236 L350 257Z" fill="var(--logo-accent, #39c6c6)" />
    </g>
  </svg>
</template>
