<template>
  <RouterLink class="brand" to="/" :aria-label="siteName + ' 首页'"
    ><img :src="base + 'favicon.svg'" width="31" height="31" alt="" /><span>{{ siteName }}</span></RouterLink
  >
</template>
<script setup>
import { getRuntimeConfig } from '@/config/runtime.js';
const siteName = getRuntimeConfig().siteName,
  base = import.meta.env.BASE_URL;
</script>
<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--text);
  font-size: 19px;
  letter-spacing: -0.035em;
  font-weight: 720;
  text-decoration: none;
}
.brand img {
  display: block;
  border-radius: 7px;
}
@media (max-width: 420px) {
  .brand img {
    width: 26px;
    height: 26px;
  }
  .brand {
    font-size: 16px;
    gap: 5px;
  }
}
</style>
