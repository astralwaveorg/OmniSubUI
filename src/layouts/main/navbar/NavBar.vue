<template>
  <header class="site-header">
    <div class="topbar">
      <AppBrand /><NavMenu /><button
        type="button"
        class="theme btn btn-quiet"
        :aria-label="dark ? '切换到浅色' : '切换到深色'"
        :title="dark ? '切换到浅色' : '切换到深色'"
        @click="toggle"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="dark">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
          </template>
          <path v-else d="M20.5 14a8.5 8.5 0 0 1-10.6-10.5A8.5 8.5 0 1 0 20.5 14Z" />
        </svg>
      </button>
    </div>
  </header>
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import AppBrand from './AppBrand.vue';
import NavMenu from './NavMenu.vue';
const el = document.documentElement;
const dark = ref(el.classList.contains('dark-style'));
const sync = () => {
  dark.value = el.classList.contains('dark-style');
};
let observer;
function toggle() {
  const useDark = !dark.value;
  el.classList.toggle('dark-style', useDark);
  dark.value = useDark;
  try {
    localStorage.setItem('omnisub-theme', useDark ? 'dark' : 'light');
  } catch {}
}
onMounted(() => {
  observer = new MutationObserver(sync);
  observer.observe(el, { attributes: true, attributeFilter: ['class'] });
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<style scoped>
.site-header {
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.topbar {
  max-width: var(--content-width);
  margin: auto;
  padding: 0 22px;
  min-height: 59px;
  display: flex;
  align-items: center;
  gap: 32px;
}
.theme {
  margin-left: auto;
  padding: 6px 9px;
  color: var(--muted);
}
.theme svg {
  width: 19px;
  height: 19px;
}
@media (max-width: 600px) {
  .topbar {
    padding: 0 14px;
    min-height: 54px;
    gap: 12px;
  }
}
@media (max-width: 350px) {
  .topbar {
    gap: 4px;
    padding: 0 8px;
  }
}
</style>
