import { createRouter, createWebHistory } from 'vue-router'
import { store } from './store'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/media',
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('./views/Login.vue'),
    },
    {
      path: '/media',
      name: 'Media',
      component: () => import('./views/Media.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/jobs',
      name: 'Jobs',
      component: () => import('./views/Jobs.vue'),
      meta: { requiresAuth: true },
    },
  ],
})

router.beforeEach((to, from, next) => {
  if (to.meta.requiresAuth && !store.isAuthenticated.value) {
    next({ name: 'Login' })
  } else if (to.name === 'Login' && store.isAuthenticated.value) {
    next({ name: 'Media' })
  } else {
    next()
  }
})

export default router
