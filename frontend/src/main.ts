import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    layout?: 'blank'
  }
}
import './style.css'
import 'vue-sonner/style.css'
import App from './App.vue'
import {
  Home,
  SearchResults,
  MangaInfo,
  Reader,
  History,
  Bookmarks,
  WhoIsReading,
  ManageProfiles,
  EditProfile,
} from './views'
import { APP_CONFIG } from './constants/app'
import { useProfilesStore } from './stores/profiles'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home, meta: { title: APP_CONFIG.name } },
    { path: '/search', component: SearchResults, meta: { title: `Search | ${APP_CONFIG.name}` } },
    {
      path: '/manga/:id',
      redirect: to => {
        const chapterId = typeof to.query.chapter === 'string' ? to.query.chapter : undefined
        const page = typeof to.query.page === 'string' ? to.query.page : undefined
        return chapterId
          ? { path: `/v/${to.params.id}/chapter/${chapterId}`, query: page ? { page } : {} }
          : { path: `/v/${to.params.id}` }
      },
    },
    { path: '/v/:id', component: MangaInfo },
    { path: '/v/:id/chapter/:chapterId', component: Reader },
    {
      path: '/history',
      component: History,
      meta: { title: `Reading History | ${APP_CONFIG.name}` },
    },
    { path: '/bookmarks', component: Bookmarks, meta: { title: `Bookmarks | ${APP_CONFIG.name}` } },
    {
      path: '/who',
      component: WhoIsReading,
      meta: { title: `Who's reading? | ${APP_CONFIG.name}`, layout: 'blank' },
    },
    {
      path: '/settings/profiles',
      component: ManageProfiles,
      meta: { title: `Manage profiles | ${APP_CONFIG.name}` },
    },
    {
      path: '/settings/profiles/new',
      component: EditProfile,
      meta: { title: `Add profile | ${APP_CONFIG.name}` },
    },
    {
      path: '/settings/profiles/:id',
      component: EditProfile,
      meta: { title: `Edit profile | ${APP_CONFIG.name}` },
    },
  ],
})

router.afterEach(to => {
  const title = to.meta.title
  document.title = typeof title === 'string' && title.trim() !== '' ? title : APP_CONFIG.name
})

router.beforeEach(to => {
  if (to.meta.layout === 'blank' || to.path.startsWith('/settings/profiles')) {
    return true
  }
  const profiles = useProfilesStore()
  if (profiles.needsLaunchPicker) {
    const redirect = to.fullPath && to.fullPath !== '/' ? to.fullPath : undefined
    return redirect ? { path: '/who', query: { redirect } } : { path: '/who' }
  }
  return true
})

const pinia = createPinia()

const app = createApp(App).use(pinia).use(router)

const start = async () => {
  const profiles = useProfilesStore(pinia)
  await profiles.loadProfiles()
  app.mount('#app')
}

start()
