import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router, type RouteRecordRaw } from 'vue-router'

export const stubRoutes: RouteRecordRaw[] = [
  { path: '/', component: { template: '<div>home</div>' } },
  { path: '/who', component: { template: '<div>who</div>' }, meta: { layout: 'blank' } },
  { path: '/settings/profiles', component: { template: '<div>manage</div>' } },
  { path: '/settings/profiles/new', component: { template: '<div>new</div>' } },
  { path: '/settings/profiles/:id', component: { template: '<div>edit</div>' } },
  { path: '/bookmarks', component: { template: '<div>bookmarks</div>' } },
  { path: '/history', component: { template: '<div>history</div>' } },
]

export function createTestRouter(routes: RouteRecordRaw[] = stubRoutes): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes,
  })
}

export function createTestPinia(): Pinia {
  const pinia = createPinia()
  setActivePinia(pinia)
  return pinia
}

/** Render reka-ui dialogs inline so tests can read the teleported content. */
export const dialogStubs = {
  Dialog: {
    props: ['open'],
    template: '<div v-if="open" class="dialog-stub"><slot /></div>',
  },
  DialogContent: {
    template: '<div class="dialog-content-stub"><slot /></div>',
  },
  DialogTitle: { template: '<h2><slot /></h2>' },
  DialogDescription: { template: '<p><slot /></p>' },
}
