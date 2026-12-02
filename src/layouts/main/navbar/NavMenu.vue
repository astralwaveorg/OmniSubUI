<template>
  <nav aria-label="主导航">
    <RouterLink to="/" exact-active-class="current">订阅转换</RouterLink
    ><RouterLink v-if="hosted" to="/rules" exact-active-class="current">规则中心</RouterLink>
  </nav>
</template>
<script setup>
import { getRuntimeConfig } from '@/config/runtime.js';
const hosted = getRuntimeConfig().mode === 'managed';
</script>
<style scoped>
nav {
  display: flex;
  gap: 3px;
  align-items: stretch;
  align-self: stretch;
}
a {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 13px;
  text-decoration: none;
  color: var(--muted);
  font-size: 14px;
  font-weight: 550;
  white-space: nowrap;
}
a:hover {
  color: var(--accent);
}
.current {
  color: var(--accent);
  font-weight: 650;
}
.current::after {
  position: absolute;
  inset: auto 12px -1px;
  height: 3px;
  background: var(--accent);
  border-radius: 2px 2px 0 0;
  content: '';
}
@media (max-width: 500px) {
  a {
    padding: 0 8px;
  }
  .current::after {
    left: 7px;
    right: 7px;
  }
}
</style>
