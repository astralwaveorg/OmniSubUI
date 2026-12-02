<template>
  <section class="template-yaml-editor">
    <label :for="id">{{ label }}</label>
    <p v-if="help" :id="`${id}-help`" class="field-help">{{ help }}</p>
    <textarea
      :id="id"
      :value="modelValue"
      class="yaml-editor"
      :readonly="readonly"
      :disabled="disabled"
      spellcheck="false"
      autocapitalize="off"
      autocomplete="off"
      :aria-describedby="[help && `${id}-help`, note && `${id}-note`].filter(Boolean).join(' ') || undefined"
      @input="$emit('update:modelValue', $event.target.value)"
    />
    <p v-if="note" :id="`${id}-note`" class="field-help">{{ note }}</p>
    <slot />
  </section>
</template>
<script>
export default {
  props: {
    id: { type: String, default: 'template-yaml' },
    modelValue: { type: String, default: '' },
    label: { type: String, default: '模板 YAML' },
    help: { type: String, default: '' },
    note: { type: String, default: '' },
    readonly: Boolean,
    disabled: Boolean,
  },
  emits: ['update:modelValue'],
};
</script>
<style scoped>
label { display: block; margin: 14px 0 7px; font-size: 14px; font-weight: 600; }
.field-help {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
  margin: 7px 0;
}
.yaml-editor {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 380px;
  resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  tab-size: 2;
  white-space: pre;
}
.yaml-editor[readonly] { background: var(--surface-alt); }
@media (max-width: 720px) { .yaml-editor { min-height: 330px; } }
</style>
