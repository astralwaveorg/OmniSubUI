<template>
  <section class="rules-page">
    <header class="page-heading">
      <div>
        <h1>规则中心</h1>
        <p>管理分流模板与命名方案</p>
      </div>
      <button v-if="authenticated" class="btn btn-quiet" :disabled="busy" @click="lock">锁定</button>
    </header>
    <p v-if="message" class="notice" :class="{ error: conflict }" role="status">
      {{ message
      }}<button v-if="conflict" class="btn btn-quiet" :disabled="busy" @click="reloadCurrent">
        重新载入
      </button>
    </p>
    <form v-if="!authenticated" class="unlock" @submit.prevent="unlock">
      <h2>管理员解锁</h2>
      <p>编辑和发布规则需要管理员 PIN。</p>
      <label for="admin-pin">六位管理员 PIN</label
      ><input
        id="admin-pin"
        v-model="pin"
        type="password"
        inputmode="numeric"
        pattern="[0-9]{6}"
        maxlength="6"
        autocomplete="off"
        required
      />
      <button class="btn btn-primary" :disabled="busy || !configured">{{ busy ? '正在解锁' : '解锁' }}</button>
      <p v-if="!configured">本站尚未配置管理 PIN。</p>
    </form>
    <template v-else>
      <div class="collection-toolbar">
        <div class="kind-tabs" role="group" aria-label="规则类型">
          <button
            class="btn"
            :aria-pressed="kind === 'template'"
            :disabled="busy"
            @click="switchKind('template')"
          >
            分流模板</button
          ><button class="btn" :aria-pressed="kind === 'rename'" :disabled="busy" @click="switchKind('rename')">
            命名方案
          </button>
        </div>
        <button class="btn btn-primary" :disabled="busy" @click="create">新建{{ kindLabel }}</button>
      </div>
      <div class="rules-columns">
        <aside class="rule-list" aria-label="规则列表">
          <label class="trash-toggle"
            ><input
              type="checkbox"
              :checked="trash"
              :disabled="busy"
              @change="switchTrash($event.target.checked)"
            />回收站</label
          >
          <p v-if="!filtered.length" class="empty">暂无{{ trash ? '已删除' : '可用' }}规则。</p>
          <button
            v-for="row in filtered"
            :key="row.id"
            class="rule-list-item"
            :class="{ selected: item?.id === row.id }"
            :aria-pressed="item?.id === row.id"
            :disabled="busy"
            @click="open(row)"
          >
            <span class="row-title">{{ row.locked ? `🔒 ${row.title}` : row.title }}</span
            ><span class="row-meta"
              >{{ row.builtin ? '内置' : '自建' }} · {{ row.version ? '已发布' : '未发布'
              }}<span v-if="row.is_default"> · 默认</span><span v-if="row.draft"> · 有草稿</span></span
            >
          </button>
        </aside>
        <article v-if="item" class="rule-detail" :aria-busy="busy">
          <div class="detail-heading">
            <div>
              <h2>{{ item.id ? item.title : `新建${kindLabel}` }}</h2>
              <p>
                {{
                  item.site_profile
                    ? (siteEditable ? '内置 · 可编辑业务规则' : '内置 · 只读站点模板')
                    : item.builtin
                    ? '内置 · 复制后可修改'
                    : item.deleted
                      ? '回收站 · 恢复后可修改'
                      : item.id
                        ? '自建'
                        : '新规则'
                }}<span v-if="item.version"> · 已发布</span
                ><span v-if="item.draft"> · 当前载入草稿</span><span v-if="dirty"> · 未保存</span>
              </p>
            </div>
            <button
              v-if="item.builtin && !item.site_profile"
              class="btn btn-primary"
              :disabled="busy || (kind === 'template' && !templateYaml)"
              @click="copy"
            >
              复制并编辑</button
            ><button
              v-else-if="item.deleted"
              class="btn btn-primary"
              :disabled="busy"
              @click="mutate('restore')"
            >
              恢复规则
            </button>
          </div>
          <label v-if="editing && !item.site_profile" for="rule-title">名称</label
          ><input v-if="editing && !item.site_profile" id="rule-title" v-model="title" :readonly="!editing" :disabled="busy" />
          <p v-if="kind === 'template' && !item.locked && item.template_yaml_note" class="template-note">
            {{ item.template_yaml_note }}
          </p>
          <p v-if="item.locked" class="template-note">🔒 受限模板，转换时需要六位数字密码。{{ siteEditable ? '管理员可编辑以下业务规则。' : '规则详情不公开。' }}</p>
          <section v-if="item.site_profile && !item.locked && !siteEditable" class="template-note">
            <p>用途：用于本站订阅转换；适用客户端：{{ (item.targets || []).join('、') || '由本站限定' }}。</p>
            <label>分流规则</label>
            <pre>{{ (item.display_rules || []).join('\n') }}</pre>
          </section>
          <TemplateYamlEditor
            v-if="kind === 'template' && (siteEditable || (!item.site_profile && !item.locked && (!item.builtin || templateYaml)))"
            v-model="templateYaml"
            :label="siteEditable ? '业务规则 YAML' : '模板 YAML'"
            :readonly="!editing"
            :disabled="busy"
            :help="siteEditable ? siteRulesHelp : '在 custom.rulesets 下填写规则与策略，例如 rule: DOMAIN-SUFFIX,example.com，group: DIRECT。'"
            :note="siteEditable ? '仅编辑业务规则；专用线路与受保护规则由本站维护。保存后用于新转换，已有订阅保持原内容。' : '发布后用于新转换；已有订阅继续使用原内容。'"
          />
          <fieldset v-else-if="kind === 'rename' && editing" class="editor-group" :disabled="busy">
            <RenameEditor v-model="body" />
          </fieldset>
          <p v-else-if="kind === 'rename'" class="name-summary">{{ describeName(body) }}</p>
          <div v-if="editing && item.site_profile" class="save-bar">
            <button class="btn btn-primary" :disabled="busy || !dirty" @click="save('publish')">保存规则</button>
            <button class="btn btn-quiet" :disabled="busy || !dirty" @click="reset">撤销修改</button>
            <button class="btn btn-quiet" :disabled="busy" @click="mutate('restore')">恢复默认规则</button>
          </div>
          <div v-else-if="editing" class="save-bar">
            <button class="btn btn-primary" :disabled="busy" @click="save('publish')">
              发布</button
            ><button class="btn btn-quiet" :disabled="busy" @click="save('draft')">保存草稿</button
            ><button class="btn btn-quiet" :disabled="busy || !dirty" @click="reset">撤销修改</button
            ><span class="field-help">草稿不会改变已发布内容。</span>
          </div>
          <div v-if="item.id && !item.locked && (!item.builtin || kind === 'template') && !item.deleted" class="management-actions">
            <button
              class="btn btn-quiet"
              :disabled="busy || item.is_default || (!item.site_profile && !item.locked && !item.version) || dirty"
              @click="mutate('default')"
            >
              {{ item.is_default ? '已设为默认' : '设为默认' }}</button
            ><button v-if="!item.builtin" class="btn btn-quiet" :disabled="busy" @click="copy">复制</button
            ><button v-if="!item.builtin" class="btn btn-danger" :disabled="busy" @click="mutate('delete')">移至回收站</button>
          </div>
          <form
            v-if="kind === 'template' && !item.site_profile && !item.locked && !item.deleted && templateYaml"
            class="match-form"
            @submit.prevent="test"
          >
            <label for="rule-input">试匹配域名或 IP</label>
            <div class="match-controls">
              <input
                id="rule-input"
                v-model="testInput"
                :disabled="busy"
                placeholder="www.example.com"
                required
              /><button class="btn btn-quiet" :disabled="busy">试匹配</button>
            </div>
            <p v-if="testResult" role="status">{{ testResult }}</p>
          </form>
          <details v-if="item.id && !item.locked" class="history">
            <summary>
              变更记录<span v-if="item.history?.length">（{{ item.history.length }}）</span>
            </summary>
            <p v-if="!item.history?.length">暂无历史记录。</p>
            <ol v-else>
              <li v-for="(entry, index) in item.history" :key="index">
                <strong>{{ entry.version ? '已发布' : `记录 ${index + 1}` }}</strong> ·
                {{ historyAction(entry.action)
                }}<time v-if="entry.created_at || entry.at || entry.timestamp">
                  · {{ historyTime(entry.created_at ?? entry.at ?? entry.timestamp) }}</time
                >
                <details>
                  <summary>查看内容</summary>
                  <pre>{{ entry.template_yaml || describeName(entry.body) }}</pre>
                </details>
              </li>
            </ol>
          </details>
        </article>
        <div v-else class="empty">{{ busy ? '正在载入…' : '选择规则查看，或新建规则。' }}</div>
      </div>
    </template>
  </section>
</template>
<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import RenameEditor from '@/components/RenameEditor.vue';
import TemplateYamlEditor from '@/components/TemplateYamlEditor.vue';
import { historyTime, rulesRequest, sortRuleChoices } from '@/converter/rules.js';
const authenticated = ref(false),
  configured = ref(true),
  csrf = ref(''),
  pin = ref(''),
  busy = ref(false),
  message = ref(''),
  conflict = ref(false),
  items = ref([]),
  kind = ref('template'),
  trash = ref(false),
  item = ref(null),
  editing = ref(false),
  title = ref(''),
  body = ref(null),
  templateYaml = ref(''),
  baseline = ref(''),
  testInput = ref(''),
  testResult = ref('');
const siteEditable = computed(() => !!(item.value?.site_profile && item.value.editable === true && typeof item.value.template_yaml === 'string' && item.value.template_yaml.trim()));
const siteRulesHelp = computed(() => {
  const groups = Array.isArray(item.value?.editable_groups) ? item.value.editable_groups.filter(group => typeof group === 'string') : [];
  return '在 custom.rulesets 下填写业务规则与策略。' + (groups.length ? '可选策略：' + groups.join('、') + '。' : '');
});
const kindLabel = computed(() => (kind.value === 'template' ? '模板' : '命名方案'));
const filtered = computed(() =>
  sortRuleChoices(items.value.filter((x) => x.kind === kind.value && !!x.deleted === trash.value)),
);
const snapshot = () => JSON.stringify([title.value, body.value, templateYaml.value]);
const dirty = computed(() => editing.value && baseline.value !== snapshot());
watch([templateYaml, testInput], () => {
  testResult.value = '';
});
function describeName(rule) {
  if (!rule?.mode) return '保留原名';
  if (rule.mode === 'region') return '按方括号内的地区和编号命名';
  if (rule.mode === 'smart')
    return [
      '按地区智能命名',
      ...(rule.keep_multiplier ? ['保留倍率'] : []),
      ...(rule.keep_words?.length ? ['保留词：' + rule.keep_words.join('、')] : []),
    ].join(' · ');
  return (
    (rule.mode === 'regex' ? '正则替换' : '替换指定文字') + '：' + rule.find + ' → ' + (rule.replace || '删除')
  );
}
function clearItem() {
  item.value = null;
  editing.value = false;
  testResult.value = '';
}
function historyAction(action) {
  return (
    {
      publish: '发布',
      draft: '保存草稿',
      delete: '删除',
      restore: '恢复',
      default: '设为默认',
      create: '新建',
    }[action] ||
    action ||
    '已发布内容'
  );
}
function leave() {
  return !dirty.value || window.confirm('有未保存的修改，确定放弃？');
}
function unload(e) {
  if (dirty.value) {
    e.preventDefault();
    e.returnValue = '';
  }
}
onBeforeRouteLeave(leave);
onMounted(async () => {
  window.addEventListener('beforeunload', unload);
  await run(async () => {
    const s = await rulesRequest('/api/admin/session');
    authenticated.value = s.authenticated;
    configured.value = s.configured;
    csrf.value = s.csrf || '';
    if (s.authenticated) {
      await load();
      await selectFirst();
    }
  });
});
onBeforeUnmount(() => window.removeEventListener('beforeunload', unload));
async function run(fn) {
  busy.value = true;
  message.value = '';
  conflict.value = false;
  try {
    await fn();
  } catch (e) {
    if (e.status === 401 && authenticated.value) {
      authenticated.value = false;
      items.value = [];
      message.value = '会话已过期，重新解锁后可继续保存未提交的编辑。';
    } else if (e.status === 409) {
      conflict.value = true;
      message.value = '此规则已被修改。你的编辑仍保留，请复制需要的内容后重新载入。';
    } else message.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function load() {
  items.value = (await rulesRequest('/api/admin/rules')).items;
}
async function selectFirst() {
  const row = filtered.value.find((x) => x.is_default) || filtered.value[0];
  if (row) await fetchItem(row);
  else {
    item.value = null;
    editing.value = false;
  }
}
async function fetchItem(row) {
  item.value = (await rulesRequest(`/api/admin/rules/${encodeURIComponent(row.id)}`)).item;
  fill();
}
function fill() {
  title.value = item.value.draft?.title ?? item.value.title ?? '';
  body.value = JSON.parse(JSON.stringify(item.value.draft?.body ?? item.value.body ?? {}));
  templateYaml.value = item.value.draft?.template_yaml ?? item.value.template_yaml ?? '';
  editing.value = !item.value.deleted && (siteEditable.value || (!item.value.site_profile && !item.value.builtin));
  baseline.value = snapshot();
  testResult.value = '';
}
async function unlock() {
  await run(async () => {
    const result = await rulesRequest('/api/admin/unlock', { body: { pin: pin.value } });
    pin.value = '';
    authenticated.value = result.authenticated;
    csrf.value = result.csrf;
    await load();
    if (!item.value) await selectFirst();
  });
  pin.value = '';
}
async function lock() {
  if (!leave()) return;
  await run(async () => {
    await rulesRequest('/api/admin/lock', { body: {}, csrf: csrf.value });
    authenticated.value = false;
    items.value = [];
    item.value = null;
    editing.value = false;
    csrf.value = '';
  });
}
async function switchKind(value) {
  if (value === kind.value || !leave()) return;
  clearItem();
  kind.value = value;
  await run(selectFirst);
}
async function switchTrash(value) {
  if (!leave()) return;
  clearItem();
  trash.value = value;
  await run(selectFirst);
}
async function open(row) {
  if (row.id === item.value?.id || !leave()) return;
  await run(() => fetchItem(row));
}
async function reloadCurrent() {
  if (leave()) await run(() => fetchItem(item.value));
}
function copy() {
  if (item.value?.site_profile) return;
  if (!leave()) return;
  const source = JSON.parse(JSON.stringify(item.value));
  if (kind.value === 'template' && !templateYaml.value) {
    message.value = '服务端未提供模板 YAML，无法复制。';
    return;
  }
  item.value = { kind: kind.value };
  title.value = `${source.draft?.title ?? source.title ?? title.value} 副本`;
  body.value = JSON.parse(JSON.stringify(source.draft?.body ?? source.body ?? body.value));
  templateYaml.value = source.draft?.template_yaml ?? source.template_yaml ?? templateYaml.value;
  editing.value = true;
  baseline.value = snapshot();
  testResult.value = '';
}
async function create() {
  if (!leave()) return;
  await run(async () => {
    const yaml = kind.value === 'template' ? `custom:
  enable_rule_generator: true
  overwrite_original_rules: true
  rulesets:
    - rule: FINAL
      group: Proxy
` : '';
    trash.value = false;
    item.value = { kind: kind.value };
    title.value = '';
    body.value = { mode: 'smart', version: 'smart-v2', keep_multiplier: true, keep_words: ['Netflix', 'Disney+', 'AI', 'Claude', 'OpenAI'] };
    templateYaml.value = yaml;
    editing.value = true;
    baseline.value = snapshot();
    testResult.value = '';
  });
}
function reset() {
  if (leave()) {
    if (item.value.id) fill();
    else {
      [title.value, body.value, templateYaml.value] = JSON.parse(baseline.value);
    }
  }
}
async function save(action) {
  if (item.value.site_profile) {
    if (!siteEditable.value) return;
    await run(async () => {
      const result = await rulesRequest(`/api/admin/rules/${encodeURIComponent(item.value.id)}`, {
        body: { action: 'publish', revision: item.value.revision, template_yaml: templateYaml.value },
        csrf: csrf.value,
      });
      item.value = result.item;
      fill();
      await load();
      message.value = '规则已保存，后续新转换使用当前内容。';
    });
    return;
  }
  if (kind.value === 'rename' && !body.value) {
    message.value = '请选择要保存的命名方式。';
    return;
  }
  if (!title.value.trim()) {
    message.value = '请填写名称。';
    return;
  }
  await run(async () => {
    const existing = item.value.id && !item.value.builtin;
    const result = await rulesRequest(
      existing ? `/api/admin/rules/${encodeURIComponent(item.value.id)}` : '/api/admin/rules',
      {
        body: {
          kind: kind.value,
          title: title.value.trim(),
          ...(kind.value === 'template' ? { template_yaml: templateYaml.value } : { body: body.value }),
          action,
          ...(existing ? { revision: item.value.revision } : {}),
        },
        csrf: csrf.value,
      },
    );
    item.value = result.item;
    fill();
    await load();
    message.value = action === 'draft' ? '草稿已保存，未改变已发布内容。' : '已发布。';
  });
}
async function mutate(action) {
  if (!leave()) return;
  if (action === 'restore' && item.value.site_profile && !window.confirm('恢复本站默认业务规则？已有订阅保持原内容。')) return;
  if (action === 'delete' && !window.confirm('移至回收站？已有订阅仍可使用。')) return;
  await run(async () => {
    item.value = (
      await rulesRequest(`/api/admin/rules/${encodeURIComponent(item.value.id)}`, {
        body: { action, revision: item.value.revision },
        csrf: csrf.value,
      })
    ).item;
    await load();
    if (!item.value.site_profile && (action === 'delete' || action === 'restore')) await selectFirst();
    else fill();
    if (action === 'restore' && item.value.site_profile) message.value = '已恢复默认业务规则。';
  });
}
async function test() {
  await run(async () => {
    const result = await rulesRequest('/api/admin/test', {
      body: { template_yaml: templateYaml.value, input: testInput.value },
      csrf: csrf.value,
    });
    testResult.value = `${result.index === null ? '命中兜底' : `命中第 ${result.index + 1} 条`} → ${result.action}`;
  });
}
</script>
<style scoped>
.rules-page {
  max-width: var(--content-width);
  margin: 34px auto 0;
  padding: 0 22px;
  color: var(--text);
}
.page-heading,
.collection-toolbar,
.detail-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.page-heading h1 {
  font-size: clamp(25px, 4vw, 31px);
  letter-spacing: -0.035em;
  line-height: 1.28;
  margin: 0;
}
.page-heading p,
.detail-heading p,
.field-help,
.row-meta {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.page-heading p,
.detail-heading p {
  margin: 4px 0 0;
}
.kind-tabs,
.save-bar,
.management-actions,
.match-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.kind-tabs [aria-pressed='true'] {
  background: var(--accent-soft);
  color: var(--accent);
}
.rules-columns {
  display: grid;
  grid-template-columns: 235px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.rule-list {
  border-right: 1px solid var(--line);
  padding-right: 16px;
}
.trash-toggle {
  display: flex !important;
  align-items: center;
  gap: 8px;
  padding: 0 10px 12px;
}
.trash-toggle input {
  width: auto;
}
.rule-list-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 4px;
  width: 100%;
  padding: 12px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--text);
  cursor: pointer;
  margin-bottom: 4px;
}
.rule-list-item:hover {
  background: var(--surface-alt);
}
.rule-list-item.selected {
  background: var(--accent-soft);
  box-shadow: inset 3px 0 var(--accent);
}
.rule-list-item:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.row-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.row-meta {
  font-size: 12px;
}
.rule-detail {
  min-width: 0;
}
.detail-heading {
  align-items: flex-start;
}
.detail-heading h2 {
  font-size: 20px;
  margin: 0;
  overflow-wrap: anywhere;
}
.rules-page label:not(.trash-toggle) {
  display: block;
  margin: 14px 0 7px;
  font-size: 14px;
  font-weight: 600;
}
.rules-page input:not([type='checkbox']),
.rules-page textarea {
  width: 100%;
  box-sizing: border-box;
}
.field-help {
  margin: 7px 0;
}
.template-note {
  color: var(--muted);
  text-align: center;
  font-size: 13px;
  line-height: 1.7;
  padding: 24px 12px;
}
.save-bar {
  margin-top: 16px;
}
.management-actions {
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1px solid var(--line);
}
.match-form,
.history {
  margin-top: 24px;
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.match-controls input {
  flex: 1;
  min-width: 140px;
}
.history summary {
  cursor: pointer;
}
.history li {
  margin: 12px 0;
  font-size: 13px;
}
.rules-page pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 13px;
}
.unlock {
  max-width: 420px;
  margin: 40px auto;
}
.unlock .btn {
  margin-top: 16px;
}
.notice {
  padding: 12px 16px;
  background: var(--surface-alt);
  border-radius: var(--radius);
  line-height: 1.6;
}
.notice.error {
  border: 1px solid var(--danger);
}
.empty {
  color: var(--muted);
  padding: 16px 10px;
}
@media (max-width: 720px) {
  .rules-page {
    padding: 0 14px;
    margin: 18px auto;
  }
  .rules-columns {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .rule-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
    padding: 0 0 14px;
    max-height: 230px;
    overflow: auto;
  }
  .trash-toggle {
    width: 100%;
    margin: 0;
  }
  .rule-list-item {
    width: calc(50% - 3px);
    padding: 10px;
  }
  .collection-toolbar {
    gap: 8px;
    flex-wrap: wrap;
  }
  .detail-heading {
    flex-wrap: wrap;
  }
  .save-bar .field-help {
    width: 100%;
  }
  .row-title {
    font-size: 14px;
  }
}
.rules-columns,
.unlock {
  padding: 22px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--panel-radius);
  box-shadow: var(--shadow);
}
.kind-tabs {
  gap: 2px;
  background: var(--surface);
  border: 1px solid var(--line);
  padding: 3px;
  border-radius: var(--radius);
}
.kind-tabs .btn {
  background: transparent;
  border: 0;
  min-height: 31px;
}
.kind-tabs [aria-pressed='true'] {
  background: var(--accent-soft);
  color: var(--accent);
}
.collection-toolbar {
  margin-bottom: 12px;
}
.unlock {
  margin: 22px 0;
  width: 100%;
}
.unlock h2 {
  margin: 0;
  font-size: 19px;
}
.unlock p {
  font-size: 13px;
  color: var(--muted);
}
.editor-group {
  min-width: 0;
  margin: 18px 0 0;
  padding: 0;
  border: 0;
}
.field-help {
  font-size: 12px;
}
.name-summary {
  font-size: 14px;
}
.rules-page .trash-toggle {
  font-size: 13px;
  color: var(--muted);
}
.page-heading p {
  margin-top: 6px;
  font-size: 14px;
}
.rule-list-item:disabled {
  opacity: 0.75;
}
@media (max-width: 720px) {
  .rules-columns,
  .unlock {
    padding: 15px;
  }
  .rules-page .page-heading {
    margin-bottom: 14px;
  }
  .page-heading p {
    display: none;
  }
}
</style>
