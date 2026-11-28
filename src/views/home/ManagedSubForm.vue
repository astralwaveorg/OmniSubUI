<template>
  <form class="managed-form" aria-label="订阅转换" @submit.prevent="generate">
    <div class="field">
      <label for="managed-sources">订阅或节点</label>
      <textarea
        id="managed-sources"
        v-model="sources"
        rows="6"
        required
        spellcheck="false"
        autocomplete="off"
        autocapitalize="off"
        aria-describedby="source-help"
        placeholder="每行一个 HTTPS 订阅或节点链接，也可粘贴含 proxies 的 YAML"
      ></textarea>
      <p id="source-help" class="hint">最多 4 个 HTTPS 订阅，或直接添加节点。来源仅在转换时发给本站 OmniSub。</p>
    </div>

    <div class="field">
      <label for="managed-target">目标客户端</label>
      <select id="managed-target" v-model="target" aria-describedby="target-help">
        <option v-for="format in MANAGED_TARGETS" :key="format.id" :value="format.id">{{ format.name }}</option>
      </select>
      <p id="target-help" class="hint">{{ targetHelp }}</p>
    </div>

    <div v-if="selected.list" class="field">
      <label for="managed-content">输出内容</label>
      <select id="managed-content" v-model="onlyNodes">
        <option :value="false">完整配置</option>
        <option :value="true">仅节点列表</option>
      </select>
      <p v-if="!onlyNodes" class="hint">完整配置使用本站规则模板。</p>
    </div>

    <div class="actions">
      <button class="primary" type="submit" :disabled="pending">{{ pending ? '正在转换…' : '生成更新链接' }}</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="result" class="result">
      <p class="success" role="status">已校验 {{ result.count }} 个节点。</p>
      <label for="managed-link">订阅更新链接</label>
      <input id="managed-link" :value="result.link" readonly @focus="$event.target.select()" />
      <div class="actions">
        <button type="button" @click="copyLink">复制链接</button>
        <a :href="result.link" rel="noreferrer" referrerpolicy="no-referrer" download>下载配置</a>
      </div>
      <p class="hint">持有链接的人可以获取转换结果，请勿公开分享。{{ copyMessage }}</p>
    </div>
  </form>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { buildManagedRequest, createManagedLink, MANAGED_TARGETS } from '@/converter/managed.js';

const sources = ref('');
const target = ref('clash');
const onlyNodes = ref(false);
const pending = ref(false);
const result = ref(null);
const error = ref('');
const copyMessage = ref('');
let activeRequest;

const selected = computed(() => MANAGED_TARGETS.find(({ id }) => id === target.value));
const targetHelp = computed(() => {
  if (target.value === 'surge6') return '支持转换部分 VLESS 节点。所选格式不能完整保留节点时，本站会提示并停止生成。';
  if (target.value === 'surge5') return '适用于 Surge 5；含 VLESS 的来源请改用 Surge 6。';
  if (target.value === 'shadowrocket') return '生成节点订阅，可在 Shadowrocket 中添加。';
  return target.value === 'stash' ? '使用 Stash 专用 YAML。' : '使用 Mihomo YAML，也适用于 OpenClash。';
});

function reset() {
  activeRequest?.abort();
  activeRequest = undefined;
  pending.value = false;
  result.value = null;
  error.value = '';
  copyMessage.value = '';
}

watch([sources, target, onlyNodes], reset, { flush: 'sync' });
watch(target, () => { if (!selected.value.list) onlyNodes.value = false; });
onUnmounted(() => activeRequest?.abort());

async function generate() {
  reset();
  let recipe;
  try {
    recipe = buildManagedRequest(sources.value, target.value, onlyNodes.value);
  } catch (cause) {
    error.value = cause.message;
    return;
  }
  const request = new AbortController();
  activeRequest = request;
  pending.value = true;
  try {
    const converted = await createManagedLink(recipe, { signal: request.signal });
    if (activeRequest === request) result.value = converted;
  } catch (cause) {
    if (activeRequest === request) error.value = cause.message;
  } finally {
    if (activeRequest === request) {
      activeRequest = undefined;
      pending.value = false;
    }
  }
}

async function copyLink() {
  const entry = result.value;
  try {
    await navigator.clipboard.writeText(entry.link);
    if (result.value === entry) copyMessage.value = '已复制。';
  } catch {
    if (result.value === entry) copyMessage.value = '无法自动复制，请手动选择并复制。';
  }
}
</script>

<style scoped>
.managed-form, .field, .result { display: grid; gap: 9px; }
.managed-form { gap: 19px; }
label { font-weight: 700; }
textarea, select, input {
  width: 100%;
  min-width: 0;
  padding: 11px 13px;
  color: var(--text-primary);
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 12px;
  font: inherit;
}
textarea { min-height: 150px; resize: vertical; }
textarea:focus-visible, select:focus-visible, input:focus-visible, button:focus-visible, a:focus-visible {
  outline: 3px solid var(--focus-ring);
  outline-offset: 2px;
}
.hint, .error, .success { margin: 0; font-size: 0.88rem; line-height: 1.6; }
.hint { color: var(--text-muted); }
.error { color: var(--danger); }
.success { color: var(--success); font-weight: 700; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; }
button, .actions a {
  padding: 10px 16px;
  color: var(--text-primary);
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 12px;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  text-decoration: none;
}
button:disabled { opacity: 0.7; cursor: progress; }
.primary { color: #fff; background: #036994; border-color: #036994; }
.primary:hover:not(:disabled) { background: #075475; }
.result { min-width: 0; padding-top: 17px; border-top: 1px solid var(--inner-border); }
</style>
