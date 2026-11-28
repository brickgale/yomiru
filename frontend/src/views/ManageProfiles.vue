<script setup lang="ts">
import { useRouter, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useProfilesStore } from '@/stores/profiles'
import { ProfileTile } from '@/components/profiles'

const router = useRouter()
const route = useRoute()
const store = useProfilesStore()
const { profiles, canAddProfile } = storeToRefs(store)

const manageQuery = () => (route.query.from === 'who' ? { from: 'who' } : {})

const openProfile = (id: string) => {
  router.push({ path: `/settings/profiles/${id}`, query: manageQuery() })
}

const openAdd = () => {
  router.push({ path: '/settings/profiles/new', query: manageQuery() })
}

const done = () => {
  if (route.query.from === 'who') {
    router.push('/who')
    return
  }
  if (window.history.length > 1) {
    router.back()
    return
  }
  router.push('/')
}
</script>

<template>
  <div class="flex min-h-[calc(100vh-6rem)] flex-col items-center justify-center py-8">
    <div class="flex w-full flex-col items-center">
      <h1 class="mb-10 text-center text-[40px] font-semibold leading-tight tracking-tight">
        Manage profiles
      </h1>

      <div class="flex flex-wrap items-start justify-center gap-9 px-4 pb-2 pt-5">
        <ProfileTile
          v-for="profile in profiles"
          :key="profile.id"
          :profile="profile"
          manage
          @click="openProfile(profile.id)"
        />
        <ProfileTile v-if="canAddProfile" add @click="openAdd" />
      </div>

      <p class="mt-[22px] text-center text-[13px] text-muted-foreground">
        <template v-if="canAddProfile">You can have up to 5 profiles on this device.</template>
        <template v-else>
          You've reached the 5-profile limit. Delete a profile to add another.
        </template>
      </p>

      <button type="button" class="profile-done-btn" @click="done">Done</button>
    </div>
  </div>
</template>

<style scoped>
.profile-done-btn {
  height: 44px;
  min-width: 160px;
  margin-top: 36px;
  padding: 0 40px;
  border: 1px solid hsl(24 10% 68%);
  border-radius: 4px;
  background: transparent;
  color: hsl(var(--foreground));
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.profile-done-btn:hover,
.profile-done-btn:focus-visible {
  background: hsl(var(--accent));
  outline: none;
}
</style>
