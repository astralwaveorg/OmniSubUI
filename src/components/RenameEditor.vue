<template>
  <div class="rename-editor">
    <label class="control-label" for="rename-mode">命名方式</label>
    <select id="rename-mode" :value="modelValue?.mode || 'none'" @change="changeMode($event.target.value)">
      <option value="none">保留原名</option>
      <option value="smart">按地区智能命名</option>
      <option value="region">按方括号内的地区和编号命名</option>
      <option value="literal">替换指定文字</option>
      <option value="regex">正则替换</option>
    </select>
    <template v-if="modelValue">
      <div v-if="modelValue.mode === 'smart'" class="smart-options">
        <p>使用中文地区名和两位起的编号。无法识别地区时保留原名。</p>
        <label class="check"
          ><input
            type="checkbox"
            :checked="modelValue.keep_multiplier"
            @change="update('keep_multiplier', $event.target.checked)"
          />保留倍率（如 x1.5）</label
        >
        <label class="control-label" for="rename-numbering">编号方式</label>
        <select id="rename-numbering" :value="modelValue.numbering || 'preserve'" @change="setNumbering($event.target.value)">
          <option value="preserve">保留已有编号</option><option value="sequential">重新连续编号</option>
        </select>
        <fieldset>
          <legend>保留名称中已有的关键词</legend>
          <div class="chips">
            <label v-for="word in keywords" :key="word" class="check chip"
              ><input
                type="checkbox"
                :checked="modelValue.keep_words?.includes(word)"
                @change="toggleWord(word, $event.target.checked)"
              />{{ word }}</label
            >
          </div>
        </fieldset>
        <label class="control-label" for="keep-words">其他保留词</label
        ><input
          id="keep-words"
          :value="customWords"
          @change="setCustom($event.target.value)"
          placeholder="多个词用逗号隔开"
        />
      </div>
      <p v-if="modelValue.mode === 'region'">识别名称开头的地区编号，例如 [JP-07] → 🇯🇵 日本 07。</p>
      <div v-if="['literal', 'regex'].includes(modelValue.mode)" class="rename-inputs">
        <div>
          <label class="control-label" for="rename-find">{{
            modelValue.mode === 'regex' ? '查找表达式' : '查找文字'
          }} <FieldHelp v-if="modelValue.mode === 'regex'" title="正则匹配" explanation="括号保存匹配内容，替换时可引用。示例匹配开头的地区代码和编号，例如 JP-07。" :example="'^([A-Z]{2})-([0-9]+)'" /></label
          ><input
            id="rename-find"
            :value="modelValue.find"
            @input="update('find', $event.target.value)"
            spellcheck="false"
          />
        </div>
        <div>
          <label class="control-label" for="rename-replace">替换为 <FieldHelp v-if="modelValue.mode === 'regex'" title="捕获替换" explanation="用 $1、$2 引用查找表达式中的第一、第二组括号。配合示例查找式，可将 JP-07 改为 JP 07。留空会删除匹配内容。" example="$1 $2" /></label
          ><input
            id="rename-replace"
            :value="modelValue.replace"
            @input="update('replace', $event.target.value)"
            placeholder="留空可删除匹配的文字"
          />
        </div>
      </div>
      <div v-if="modelValue.mode === 'regex'" class="rename-tools">
        <button type="button" class="btn btn-quiet" @click="loadExample">填入编号示例</button>
        <p>用 $1 至 $9 引用括号匹配的内容。</p>
      </div>
      <details class="rename-test">
        <summary>用示例测试</summary>
        <div class="test-body">
          <label class="control-label" for="rename-test-names">测试名称，每行一个</label
          ><textarea id="rename-test-names" v-model="namesText" rows="3" spellcheck="false" />
          <div class="rename-tools">
            <button type="button" class="btn" :disabled="pending" @click="preview">
              {{ pending ? '正在预览…' : '预览名称' }}</button
            ><button
              v-if="localNames.length"
              type="button"
              class="btn btn-quiet"
              @click="namesText = localNames.join('\n')"
            >
              使用已输入的节点名</button
            ><button type="button" class="btn btn-quiet" @click="namesText = samples">还原示例</button>
          </div>
          <p v-if="stale" role="status">设置已更改，请重新预览。</p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <p v-if="rows.length" role="status">
            {{ rows.length }} 个名称，{{ rows.filter((row) => row.before !== row.after).length }} 个已更改。
          </p>
          <ul v-if="rows.length" class="rename-results">
            <li v-for="(row, index) in rows" :key="index">
              <span>{{ row.before }}</span
              ><span aria-hidden="true">→</span><strong>{{ row.after }}</strong>
            </li>
          </ul>
        </div>
      </details>
    </template>
  </div>
</template>
<script>
import FieldHelp from '@/components/FieldHelp.vue';
import { createRenamePreview } from '@/converter/rename-preview.js';
const samples = '[JP-07] Transit\n[GB-12] Standard';
const keywords = ['Netflix', 'Disney+', '解锁', 'AI', 'Claude', 'OpenAI'];
export default {
  components: {FieldHelp},
  props: { modelValue: { type: Object, default: null }, localNames: { type: Array, default: () => [] } },
  emits: ['update:modelValue'],
  data() {
    return {
      namesText: samples,
      samples,
      keywords,
      rows: [],
      pending: false,
      error: '',
      stale: false,
      previewClient: createRenamePreview(),
      requestId: 0,
    };
  },
  watch: {
    modelValue: {
      deep: true,
      handler() {
        this.invalidate();
      },
    },
    namesText() {
      this.invalidate();
    },
  },
  beforeUnmount() {
    this.previewClient.invalidate();
  },
  computed: {
    customWords() {
      return (this.modelValue?.keep_words || []).filter((x) => !keywords.includes(x)).join(',');
    },
  },
  methods: {
    setNumbering(value) {
      const {numbering, ...rule} = this.modelValue;
      this.$emit('update:modelValue', {...rule, version:'smart-v2', ...(value === 'sequential' ? {numbering:'sequential'} : {})});
    },
    toggleWord(word, on) {
      this.update(
        'keep_words',
        on
          ? [...(this.modelValue.keep_words || []), word]
          : (this.modelValue.keep_words || []).filter((x) => x !== word),
      );
    },
    setCustom(text) {
      this.update('keep_words', [
        ...(this.modelValue.keep_words || []).filter((x) => keywords.includes(x)),
        ...text
          .split(/[,，]/)
          .map((x) => x.trim())
          .filter(Boolean),
      ]);
    },
    invalidate() {
      this.previewClient.invalidate();
      this.requestId++;
      this.stale = this.rows.length > 0 || this.stale;
      this.rows = [];
      this.pending = false;
      this.error = '';
    },
    changeMode(mode) {
      this.$emit(
        'update:modelValue',
        mode === 'none'
          ? null
          : mode === 'smart'
            ? { mode, version: 'smart-v2', keep_multiplier: true, keep_words: ['Netflix', 'Disney+', 'AI', 'Claude', 'OpenAI'] }
            : mode === 'region'
              ? { mode }
              : { mode, find: '', replace: '' },
      );
    },
    update(key, value) {
      this.$emit('update:modelValue', { ...this.modelValue, [key]: value });
    },
    loadExample() {
      this.$emit('update:modelValue', {
        mode: 'regex',
        find: '^.*\\[([A-Z]{2})-(\\d+)\\].*$',
        replace: '$1 $2',
      });
    },
    async preview() {
      this.error = '';
      const names = this.namesText.split(/\r?\n/).filter((x) => x.trim());
      if (names.some((x) => /[a-z][a-z0-9+.-]*:\/\//i.test(x))) {
        this.error = '请只粘贴节点名称，不要粘贴订阅地址或节点链接。';
        return;
      }
      if (!names.length || names.length > 20 || names.some((x) => x.length > 200)) {
        this.error = '请输入 1–20 条测试名称，每条最多 200 字。';
        return;
      }
      const id = ++this.requestId;
      this.pending = true;
      try {
        const rows = await this.previewClient.run(this.modelValue, names);
        if (id === this.requestId && rows) {
          this.rows = rows;
          this.stale = false;
        }
      } catch (error) {
        if (id === this.requestId) this.error = error.message;
      } finally {
        if (id === this.requestId) this.pending = false;
      }
    },
  },
};
</script>
<style scoped>
.rename-editor,
.smart-options,
.test-body {
  display: grid;
  gap: 9px;
  min-width: 0;
}
.rename-editor p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
.control-label,
legend {
  font-size: 13px;
  font-weight: 600;
}
.rename-editor fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
legend {
  padding: 4px 0 6px;
}
.chips,
.rename-tools {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  padding: 3px 0;
}
.chip {
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.chip:has(:checked) {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.rename-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.rename-inputs > div {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.rename-test {
  margin-top: 5px;
}
.rename-test summary {
  color: var(--accent);
  font-weight: 600;
  font-size: 13px;
}
.test-body {
  padding-top: 10px;
}
.rename-results {
  list-style: none;
  margin: 0;
  padding: 0;
}
.rename-results li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 10px;
  padding: 7px 0;
  border-top: 1px solid var(--line);
  overflow-wrap: anywhere;
  font-size: 13px;
}
.rename-editor .error {
  color: var(--danger);
}
@media (max-width: 550px) {
  .rename-inputs {
    grid-template-columns: 1fr;
  }
}
</style>
