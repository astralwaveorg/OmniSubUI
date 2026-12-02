import { createRouter, createWebHistory } from 'vue-router';
import MainLayout from '@/layouts/main/MainLayout.vue';
import RulesView from '@/views/rules/RulesView.vue';
import HomeView from '@/views/home/HomeView.vue';

const routes = [
  {
    path: '/',
    component: MainLayout,
    name: 'LayoutView',
    children: [
      {path:'rules',component:RulesView,name:'rules'},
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
