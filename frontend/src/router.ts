import { createRouter, createWebHistory } from "vue-router";
import Login from "./views/Login.vue";
import Media from "./views/Media.vue";
import Jobs from "./views/Jobs.vue";
import { useStore } from "./store";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/media" },
    { path: "/login", component: Login },
    { path: "/media", component: Media, meta: { requiresAuth: true } },
    { path: "/jobs", component: Jobs, meta: { requiresAuth: true } },
  ],
});

router.beforeEach((to) => {
  const { isAuthed } = useStore();
  if (to.meta.requiresAuth && !isAuthed.value) return "/login";
});

export default router;
