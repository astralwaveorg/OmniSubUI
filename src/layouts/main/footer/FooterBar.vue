<template>
  <footer v-if="links.length" class="site-footer">
    <a
      v-for="link in links"
      :key="link.link"
      :href="link.link"
      :target="link.target || undefined"
      :rel="link.target === '_blank' ? 'noopener noreferrer' : undefined"
      >{{ link.title }}<span v-if="link.target === '_blank'" aria-hidden="true"> ↗</span></a
    >
  </footer>
</template>
<script setup>
import { getRuntimeConfig } from '@/config/runtime.js';
const links = getRuntimeConfig().menuItem.filter((row) => !['/', '/rules'].includes(row.link));
</script>
<style scoped>
.site-footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 16px;
  max-width: var(--content-width);
  margin: 12px auto;
  padding: 12px 22px;
}
.site-footer a {
  color: var(--muted);
  font-size: 12px;
  text-decoration: none;
}
.site-footer a:hover {
  text-decoration: underline;
  color: var(--accent);
}
</style>
