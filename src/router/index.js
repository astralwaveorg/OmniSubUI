import { createRouter, createWebHistory } from 'vue-router';
import MainLayout from '@/layouts/main/MainLayout.vue';
import HomeView from '@/views/home/HomeView.vue';

const routes = [
  {
    path: '/',
    component: MainLayout,
    name: 'LayoutView',
    children: [
      {
        path: '',
        component: HomeView,
        name: 'home',
      },
    ],
  },
];
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
