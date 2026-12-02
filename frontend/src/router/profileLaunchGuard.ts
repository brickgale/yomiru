import type { Pinia } from 'pinia'
import type { RouteLocationNormalized } from 'vue-router'
import { useProfilesStore } from '@/stores/profiles'

/** Redirect to Who's reading when more than one profile exists and none has been picked this tab. */
export async function profileLaunchGuard(to: RouteLocationNormalized, pinia: Pinia) {
  if (to.meta.layout === 'blank' || to.path.startsWith('/settings/profiles')) {
    return true
  }
  const profiles = useProfilesStore(pinia)
  await profiles.ensureLoaded()
  if (profiles.needsLaunchPicker) {
    const redirect = to.fullPath && to.fullPath !== '/' ? to.fullPath : undefined
    return redirect ? { path: '/who', query: { redirect } } : { path: '/who' }
  }
  return true
}
