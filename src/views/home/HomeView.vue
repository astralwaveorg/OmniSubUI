<template>
  <section class="home-page">
    <header class="workspace-heading">
      <h1>订阅转换</h1>
      <p>将订阅或节点转换为 Mihomo、Stash、Surge、Shadowrocket 等客户端可用的配置。</p>
    </header>
    <p v-if="configIssues.length" class="config-warning" role="alert">{{ configIssues.join('；') }}</p>
    <div class="converter-panel"><SubTable /></div>
  </section>
</template>
<script>
import SubTable from './SubTable.vue';
import { getRuntimeConfigIssues } from '@/config/runtime.js';
export default {
  name: 'OmniSubHome',
  components: { SubTable },
  data: () => ({ configIssues: getRuntimeConfigIssues() }),
};
</script>
<style scoped>
.home-page {
  width: 100%;
  max-width: var(--content-width);
  margin: 0 auto;
  padding: 34px 22px 0;
}
.workspace-heading {
  margin: 0 0 20px;
}
.workspace-heading h1 {
  margin: 0;
  font-size: clamp(25px, 4vw, 31px);
  letter-spacing: -0.035em;
  line-height: 1.28;
}
.workspace-heading p {
  margin: 6px 0 0;
  font-size: 14px;
  color: var(--muted);
}
.converter-panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--panel-radius);
  box-shadow: var(--shadow);
  padding: clamp(18px, 3vw, 32px);
}
.config-warning {
  color: var(--warning);
}
@media (max-width: 720px) {
  .home-page {
    padding: 22px 14px 0;
  }
  .workspace-heading {
    margin-bottom: 14px;
  }
  .workspace-heading p {
    display: none;
  }
  .converter-panel {
    padding: 16px;
  }
}
</style>
