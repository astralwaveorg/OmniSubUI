<template>
  <form class="converter-form" novalidate @submit.prevent="getSubUrl">
    <div class="section-heading">
      <div>
        <span class="section-kicker">Subscription converter</span>
        <h2>生成订阅链接</h2>
      </div>
      <span class="section-badge">{{ targetLabel }}</span>
    </div>

    <div v-if="formMessage.text" class="form-message" role="alert">
      {{ formMessage.text }}
    </div>

    <div v-if="!isSubConverterExtended" class="field">
      <label for="subscription-urls">订阅链接或节点</label>
      <textarea
        id="subscription-urls"
        ref="urlsInput"
        v-model.trim="urls"
        :aria-invalid="formMessage.field === 'urls'"
        :placeholder="placeholder"
        rows="4"
        spellcheck="false"
        @input="clearGeneratedResults"
      ></textarea>
      <span class="field-hint">每行一条，也支持使用 | 分隔多个链接或节点。</span>
    </div>

    <section v-if="isSubConverterExtended" class="source-editor" aria-label="OmniSub 订阅来源">
      <div class="options-heading source-editor-heading">
        <div>
          <h3>OmniSub 订阅来源</h3>
          <span>填写字段即可；OmniSub 会按固定顺序组合并只发送当前目标支持的参数。</span>
        </div>
        <div class="source-heading-actions">
          <button type="button" class="text-button" @click="toggleSourceImport">
            {{ isShowSourceImport ? '关闭批量导入' : '批量导入' }}
          </button>
          <button type="button" class="secondary-button compact-button" @click="addSourceItem">添加来源</button>
        </div>
      </div>

      <div v-if="isShowSourceImport" class="source-import reveal-block">
        <div class="field">
          <label for="source-import">批量粘贴订阅链接或节点</label>
          <textarea
            id="source-import"
            v-model="sourceImportText"
            rows="3"
            spellcheck="false"
            placeholder="每行一条，也支持粘贴已有的 OmniSub 前缀格式"
          ></textarea>
          <span v-if="isManagedSelected" class="field-hint">可单独粘贴一份带 proxies 的 YAML；它会作为一条来源导入。</span>
          <span v-else class="field-hint">导入会解析已有前缀；如果当前只有空白来源，则替换该空白项。</span>
        </div>
        <button type="button" class="primary-button compact-button" @click="importSourceItems">导入来源</button>
      </div>

      <p v-if="isManagedSelected" class="field-hint">可粘贴订阅地址或节点链接；旧 HTTP 订阅地址会转为 HTTPS 读取。来源标签和 Provider 参数可在独立部署中连接支持这些参数的后端使用。</p>
      <div class="source-items">
        <article v-for="(item, index) in sourceItems" :key="index" class="source-item">
          <div class="source-item-heading">
            <strong>来源 {{ index + 1 }}</strong>
            <button
              v-if="sourceItems.length > 1"
              type="button"
              class="text-button is-danger"
              @click="removeSourceItem(index)"
            >
              删除
            </button>
          </div>
          <div class="field">
            <label :for="`source-url-${index}`">订阅 URL 或节点</label>
            <textarea
              v-if="isManagedSelected && isYamlSource(item.url)"
              :id="`source-url-${index}`"
              v-model="item.url"
              :aria-invalid="formMessage.field === 'urls'"
              rows="4"
              spellcheck="false"
            ></textarea>
            <input
              v-else
              :id="`source-url-${index}`"
              v-model.trim="item.url"
              :aria-invalid="formMessage.field === 'urls'"
              spellcheck="false"
              placeholder="https://example.com/sub 或 ss://..."
            />
          </div>
          <div v-if="!isManagedSelected" class="source-parameter-grid">
            <div v-if="sourceModifierAvailable('tag', item)" class="field">
              <label :for="`source-tag-${index}`">来源标签（tag）</label>
              <input :id="`source-tag-${index}`" v-model.trim="item.tag" :disabled="isManagedSelected" placeholder="例如：香港入口" />
            </div>
            <div v-if="sourceModifierAvailable('provider', item)" class="field">
              <label :for="`source-provider-${index}`">远程资源名称（provider）</label>
              <input :id="`source-provider-${index}`" v-model.trim="item.provider" :disabled="isManagedSelected" placeholder="例如：机场 A" />
            </div>
            <div v-if="sourceModifierAvailable('interval', item)" class="field">
              <label :for="`source-interval-${index}`">更新间隔（interval，秒）</label>
              <input
                :id="`source-interval-${index}`"
                v-model.trim="item.interval"
                :disabled="isManagedSelected"
                type="number"
                :min="sourceIntervalMinimum"
                max="2147483647"
                placeholder="例如：3600"
              />
            </div>
            <div v-if="sourceModifierAvailable('proxyDirect', item)" class="field">
              <label :for="`source-direct-${index}`">Provider 下载出口（proxy_direct）</label>
              <div class="select-wrap compact-select">
                <select :id="`source-direct-${index}`" v-model="item.proxyDirect" :disabled="isManagedSelected">
                  <option value="">跟随后端</option>
                  <option value="true">直连</option>
                  <option value="false">跟随代理设置</option>
                </select>
              </div>
            </div>
          </div>
          <div class="source-syntax-preview">
            <span v-if="isManagedSelected && hasSourceModifiers(item)">该来源含本站不支持的前缀，请清除：<button type="button" class="text-button" @click="clearSourceModifiers(item)">清除来源前缀</button></span>
            <span>OmniSub 将发送</span>
            <code>{{ sourceItemPreview(item) }}</code>
          </div>
        </article>
      </div>
      <div v-if="suppressedSourceModifierCount && !isManagedSelected" class="capability-notice compact-notice">
        已暂存 {{ suppressedSourceModifierCount }} 项当前目标不支持的来源参数；生成请求时会自动省略。
      </div>
    </section>

    <div class="field-grid">
      <div class="field">
        <label for="client">目标客户端</label>
        <div class="select-wrap">
          <select id="client" v-model="target">
            <option v-for="option in targetOptions" :key="option.value" :value="option.value" :disabled="option.disabled">
              {{ option.text }}{{ option.disabled ? '（本站暂不支持）' : '' }}
            </option>
          </select>
        </div>
      </div>

      <div class="field">
        <label for="api">后端服务</label>
        <div class="select-wrap">
          <select id="api" v-model="backendSelection" @change="selectApi">
            <option v-if="hasHostedBackend" value="managed">本站 OmniSub</option>
            <option v-for="option in backendOptions" :key="`${option.name}-${option.url}`" :value="option.url">
              {{ option.name }}
            </option>
            <option value="manual">自定义后端 API 地址</option>
          </select>
        </div>
      </div>
      <div v-if="api || isManagedSelected" class="backend-status" :class="`is-${backendProbe.state}`" role="status" aria-live="polite">
        <span class="backend-status-dot" aria-hidden="true"></span>
        <span>{{ backendProbeText }}</span>
      </div>
    </div>
    <div v-if="backendProbe.warning" class="backend-warning" role="status">
      {{ backendProbe.warning }}
    </div>

    <div v-if="isShowManualApiUrl" class="field reveal-block">
      <label for="manual-api">自定义后端 API</label>
      <input
        id="manual-api"
        ref="apiInput"
        v-model.trim="api"
        type="url"
        inputmode="url"
        :aria-invalid="formMessage.field === 'api'"
        placeholder="https://sub.example.com"
        @blur="probeBackend(api)"
      />
      <span class="field-hint">点击页面其他位置时会检测后端；转换数据会发送到该地址。</span>
    </div>

    <dialog ref="publicRuleDialog" class="public-rule-dialog"><h2>已发布规则</h2><pre>{{ publicRuleText }}</pre><button type="button" class="secondary-button" @click="$refs.publicRuleDialog.close()">关闭</button></dialog>
    <div class="remote-row">
      <div v-if="!isManagedSelected || hostedTemplateOptions.length" class="field">
        <label for="remote">{{ isManagedSelected ? "分流模板" : "远程配置" }}</label>
        <div class="select-wrap">
          <select id="remote" :value="isManagedSelected ? hostedTemplate : remoteSelection" @change="selectRemoteConfig">
            <template v-if="isManagedSelected">
              <option v-if="!hostedCapabilities?.templates.length" value="default">本站默认规则模板</option>
              <option v-for="preset in hostedTemplateOptions" :key="preset.id" :value="preset.id">{{ preset.label }}</option>
            </template>
            <option v-for="option in (isManagedSelected ? [] : remoteConfigOptions)" :key="`${option.text}-${option.value}`" :value="option.value">
              {{ option.text }}
            </option>
            <option v-if="!isManagedSelected" value="">不使用远程配置</option>
            <option v-if="!isManagedSelected" value="manual">自定义远程配置地址</option>
          </select>
        </div>
      </div>
      <div v-if="isManagedSelected" class="rules-toolbar"><button type="button" class="secondary-button" @click="viewPublicRule">查看规则</button><RouterLink to="/rules">管理</RouterLink></div>
      <button
        class="secondary-button parameter-button"
        type="button"
        :aria-expanded="isShowMoreConfig"
        @click="showMoreConfig"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" />
        </svg>
        {{ isShowMoreConfig ? '收起参数' : '可选参数'
        }}<span v-if="activeOptionCount">（{{ activeOptionCount }}）</span>
      </button>
    </div>

    <span v-if="isManagedSelected" class="field-hint">{{ hostedTemplateOptions.length ? '本站提供审核过的规则模板；远程地址、脚本和 Provider 前缀可在独立部署中连接支持这些能力的后端。' : '当前输出仅包含节点，不使用规则模板。' }}</span>
    <div v-if="isShowRemoteConfig && !isManagedSelected" class="field reveal-block">
      <label for="manual-remote">自定义远程配置</label>
      <input
        id="manual-remote"
        ref="remoteInput"
        v-model.trim="remoteConfig"
        type="url"
        inputmode="url"
        :aria-invalid="formMessage.field === 'remote'"
        placeholder="https://example.com/config.ini"
      />
    </div>

    <section v-if="isShowMoreConfig" class="options-panel reveal-block" aria-label="可选参数">
      <p v-if="isManagedSelected" class="field-hint">以下选项由本站后端能力和所选客户端共同决定。填写后会用于生成及后续更新；留空沿用后端默认值。</p>
      <div class="options-section">
        <div class="options-heading">
          <h3>文本参数</h3>
          <div class="options-heading-actions">
            <span>留空即使用后端默认值；收起后仍会生效</span>
            <button v-if="activeOptionCount" type="button" class="text-button" @click="resetMoreConfig">
              清空参数
            </button>
          </div>
        </div>
        <div class="options-inputs">
          <div v-if="isParameterAvailable('include')" class="field">
            <label for="include">{{ isManagedSelected ? '保留名称包含' : 'Include' }}</label>
            <input id="include" v-model="moreConfig.include" :disabled="!isParameterAvailable('include')" :placeholder="isManagedSelected ? '输入名称关键词（按原文匹配）' : '仅保留匹配节点'" />
          </div>
          <div v-if="isParameterAvailable('exclude')" class="field">
            <label for="exclude">{{ isManagedSelected ? '排除名称包含' : 'Exclude' }}</label>
            <input id="exclude" v-model="moreConfig.exclude" :disabled="!isParameterAvailable('exclude')" :placeholder="isManagedSelected ? '输入名称关键词（按原文匹配）' : '排除匹配节点'" />
          </div>
          <div v-if="isParameterAvailable('group')" class="field">
            <label for="group">节点分组名</label>
            <input id="group" v-model="moreConfig.group" :disabled="!isParameterAvailable('group')" placeholder="覆盖直接节点的分组名" />
          </div>
          <div v-if="isParameterAvailable('filename')" class="field">
            <label for="filename">下载文件名</label>
            <input id="filename" v-model="moreConfig.filename" :disabled="!isParameterAvailable('filename')" placeholder="例如 profile.yaml" />
          </div>
          <div v-if="isParameterAvailable('interval')" class="field">
            <label for="interval">更新间隔</label>
            <input id="interval" v-model="moreConfig.interval" :disabled="!isParameterAvailable('interval')" type="number" min="0" placeholder="秒" />
          </div>
          <div v-if="isParameterAvailable('dev_id')" class="field">
            <label for="dev-id">Quantumult X 设备 ID</label>
            <input id="dev-id" v-model="moreConfig.dev_id" placeholder="dev_id" />
          </div>
          <div v-if="isParameterAvailable('provider_headers')" class="field">
            <label for="provider-headers">Provider 请求 Header 名称</label>
            <input
              id="provider-headers"
              v-model="moreConfig.provider_headers"
              placeholder="X-Subscription-Token,X-Age-Key"
            />
            <span class="field-hint">只填写名称；实际拉取转换链接的客户端必须携带同名 Header。</span>
          </div>
        </div>
      </div>

      <div v-if="isManagedSelected && isParameterAvailable('rename_rule')" class="options-section"><label>共享重命名预设<select v-model="hostedRenamePreset" @change="selectRenamePreset"><option value="">临时设置</option><option v-for="preset in publicRules.filter(x=>x.kind==='rename')" :key="preset.id" :value="`${preset.id}@${preset.version}`">{{preset.title}} · v{{preset.version}}</option></select></label><RenameEditor @update:model-value="renameTouched=true" v-model="hostedRenameRule" :local-names="localRenameNames" /><button class="secondary-button" type="button" :disabled="batchPending" @click="previewBatch">{{batchPending?'正在读取本次节点':'用本次节点预览'}}</button><p v-if="batchError" role="alert">{{batchError}}</p><p v-if="batchStale" role="status">来源或设置已变更，预览已过期。</p><template v-if="batchRows.length"><p>最终名称 · 共 {{batchRows.length}} 个 · 预览时间 {{batchTime}}</p><ul class="batch-results"><li v-for="(row,index) in batchRows.slice((batchPage-1)*20,batchPage*20)" :key="index"><span>{{row.before}}</span> → <strong>{{row.after}}</strong><small v-if="row.warnings?.length">{{row.warnings.join('；')}}</small></li></ul><div class="rules-toolbar"><button type="button" class="secondary-button" :disabled="batchPage===1" @click="batchPage--">上一页</button><span>{{batchPage}} / {{Math.ceil(batchRows.length/20)}} 页</span><button type="button" class="secondary-button" :disabled="batchPage*20>=batchRows.length" @click="batchPage++">下一页</button></div></template></div>
      <div v-if="!isManagedSelected || (isParameterAvailable('rename') && !isParameterAvailable('rename_rule'))" class="options-section">
        <div class="options-heading">
          <h3>{{ isManagedSelected ? '节点名称替换' : '节点重命名与自定义配置' }}</h3>
          <span v-if="!isSubConverterExtended">自定义分组和规则会编码为 URL-safe Base64</span>
          <span v-else-if="!isManagedSelected">OmniSub 使用远程配置提供自定义分组和规则</span>
        </div>
        <div class="advanced-inputs">
          <div class="field">
            <label for="rename">{{ isManagedSelected ? '名称原文替换' : '节点重命名规则' }}</label>
            <textarea
              id="rename"
              v-model="moreConfig.rename" :disabled="!isParameterAvailable('rename')"
              rows="2"
              :placeholder="isManagedSelected ? '例如 Hong Kong@香港（仅一条原文替换）' : '正则@替换，多个规则使用 ` 分隔'"
            ></textarea>
          </div>
          <div v-if="!isSubConverterExtended" class="field">
            <label for="groups">自定义代理组</label>
            <textarea
              id="groups"
              v-model="moreConfig.groups" :disabled="!isParameterAvailable('groups')"
              rows="2"
              placeholder="custom_proxy_group=...，多个项目使用 @ 分隔"
            ></textarea>
          </div>
          <div v-if="isSubConverterExtended && !isManagedSelected" class="capability-notice">
            OmniSub 固定使用 Mihomo 新字段；<code>groups</code> 和 <code>ruleset</code>
            请求参数不会生效。请通过上方「远程配置」提供分组和规则。
          </div>
          <div v-if="!isSubConverterExtended" class="field">
            <label for="ruleset">自定义规则集</label>
            <textarea
              id="ruleset"
              v-model="moreConfig.ruleset" :disabled="!isParameterAvailable('ruleset')"
              rows="2"
              placeholder="ruleset=...，多个项目使用 @ 分隔"
            ></textarea>
          </div>
        </div>
      </div>

      <div class="options-section">
        <div class="options-heading">
          <h3>行为开关</h3>
          <span>{{ isManagedSelected ? '仅显示当前客户端可用选项；默认沿用后端设置' : '三态设置可显式开启、关闭或跟随后端' }}</span>
        </div>
        <p v-if="isManagedSelected" class="field-hint">脚本、预设节点插入、Provider 下载出口和当前格式不适用的选项不在此显示。它们可在独立部署中连接支持这些能力的后端使用。</p>
        <p v-if="isManagedSelected" class="field-hint">UDP、TCP Fast Open 和 TLS 开关还需节点协议支持。Emoji 总开关有值时优先生效；如需分别控制添加和移除，请将总开关恢复为「后端默认」。</p>
        <div class="toggle-grid">
          <div
            v-for="option in availableBooleanParameters"
            :key="option.key"
            class="toggle-field"
            :class="{ 'is-disabled': isEmojiDetailDisabled(option.key) }"
          >
            <label :for="`option-${option.key}`" :title="option.hint">{{ option.label }}</label>
            <div class="select-wrap compact-select">
              <select
                :id="`option-${option.key}`"
                v-model="moreConfig[option.key]"
                :disabled="!isParameterAvailable(option.key) || isEmojiDetailDisabled(option.key)"
              >
                <option value="">后端默认</option>
                <option value="true">开启</option>
                <option value="false">关闭</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div v-if="suppressedOptionCount" class="capability-notice compact-notice">
      已暂存 {{ suppressedOptionCount }} 项当前后端或目标不支持的参数；生成链接时不会发送。
      <button type="button" class="text-button" @click="clearUnavailableOptions">清除不适用参数</button>
    </div>

    <div class="section-divider">
      <span></span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4" />
      </svg>
      <span></span>
    </div>

    <div class="result-group">
      <div class="result-copy">
        <label for="result-url">转换结果</label>
        <input id="result-url" v-model.trim="result.subUrl" readonly placeholder="点击转换后自动生成并复制" />
      </div>
      <button class="primary-button" type="submit" :disabled="hostedPending || (isManagedSelected && backendProbe.state !== 'online')">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        转换并复制
      </button>
    </div>

    <div v-if="isSubConverterExtended" class="diagnostic-actions">
      <button class="secondary-button" type="button" :disabled="diagnostics.loading || hostedPending || (isManagedSelected && backendProbe.state !== 'online')" @click="runDiagnostics">
        <span v-if="diagnostics.loading" class="spinner" aria-hidden="true"></span>
        {{ diagnostics.loading ? '正在诊断' : '让 OmniSub 诊断本次转换' }}
      </button>
      <span class="field-hint"> 诊断会立即把来源发送到当前 OmniSub 后端，但不会上传或生成短链接。 </span>
    </div>

    <section v-if="diagnostics.payload || diagnostics.error" class="diagnostic-panel reveal-block" aria-live="polite">
      <h3>OmniSub 诊断结果</h3>
      <p v-if="diagnostics.error" class="diagnostic-error">{{ diagnostics.error }}</p>
      <template v-else>
        <p>{{ diagnosticSummary }}</p>
        <details>
          <summary>查看完整诊断 JSON</summary>
          <pre>{{ formattedDiagnostics }}</pre>
        </details>
      </template>
    </section>

    <div v-if="isShortUrlEnabled" class="result-group short-result">
      <div class="result-copy">
        <label for="short-url">短链接</label>
        <input id="short-url" v-model.trim="result.shortUrl" readonly placeholder="生成便于分享的短链接" />
      </div>
      <button class="secondary-button short-url-btn" type="button" :disabled="isShortUrlLoading || hostedPending || (isManagedSelected && backendProbe.state !== 'online')" @click="getShortUrl">
        <span v-if="isShortUrlLoading" class="spinner" aria-hidden="true"></span>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"
          />
        </svg>
        {{ isShortUrlLoading ? '生成中' : '生成短链' }}
      </button>
    </div>
  </form>
</template>

<script>
import {previewSources,snapshotIsFresh} from '@/converter/batch-preview.js';
import {templateChoices} from '@/converter/rules.js';
import {localNodeNames} from '@/converter/rename-preview.js';
import RenameEditor from '@/components/RenameEditor.vue';
import { buildHostedRequest, createManagedLink, diagnoseManaged, hostedSupportsNodeList, hostedParameterAvailable, normalizeManagedCapabilities } from '@/converter/managed.js';
import { getSubLink, normalizeApiBaseUrl, normalizeRemoteConfigUrl, toStandardBase64 } from './index.js';
import showNotification from '@/components/notification';
import { getRuntimeConfig } from '@/config/runtime.js';
import { BACKEND_TYPES, normalizeBackendType, parseBackendIdentity, resolveBackendType } from '@/converter/backend.js';
import {
  DEFAULT_MORE_CONFIG,
  availableBooleanParameters,
  countActiveOptions,
  countSuppressedOptions,
  getTargetOptions,
  isParameterAvailable,
} from '@/converter/profiles.js';
import {
  countSuppressedSourceModifiers,
  createSourceItem,
  minimumSourceInterval,
  modifierAvailable,
  parseSourceItems,
  serializePlainSourceItems,
  serializeSourceItem,
  serializeSourceItems as serializeExtendedSourceItems,
} from '@/converter/source-modifiers.js';

export default {
  name: 'SubTable',
  components: {RenameEditor},
  data() {
    const runtimeConfig = getRuntimeConfig();
    return {
      placeholder: 'https://example.com/subscription\nvmess://...\nss://...',
      runtimeConfig,
      backendOptions: [],
      backendSelection: 'manual',
      api: '',
      shortUrl: runtimeConfig.shortUrl,
      remoteConfigOptions: runtimeConfig.remoteConfigOptions,
      remoteSelection: runtimeConfig.remoteConfigOptions[0]?.value || '',
      moreConfig: { ...DEFAULT_MORE_CONFIG },
      isShowMoreConfig: false,
      isShowManualApiUrl: false,
      isShowRemoteConfig: false,
      isShowSourceImport: false,
      sourceImportText: '',
      sourceItems: [createSourceItem()],
      result: {
        subUrl: '',
        shortUrl: '',
      },
      urls: '',
      target: 'clash',
      remoteConfig: runtimeConfig.remoteConfigOptions[0]?.value || '',
      isShortUrlLoading: false,
      formMessage: {
        text: '',
        field: '',
      },
      backendProbe: {
        state: 'idle',
        version: '',
        type: BACKEND_TYPES.UNKNOWN,
        warning: '',
      },
      backendIdentity: {},
      hostedCapabilities: null,
      hostedTemplate: 'default',
      hostedRenameRule: null,
      publicRuleText:'',publicRules: [],templateTouched:false,renameTouched:false,hostedRenamePreset:'',batchRows:[],batchPending:false,batchError:'',batchStale:false,batchSnapshot:null,batchExpiresAt:null,batchTime:'',batchGeneration:0,batchPage:1,
      hostedPending: false,
      hostedRequestController: null,
      hostedRequestId: 0,
      backendProbeController: null,
      backendProbeRequestId: 0,
      lastTargetByBackend: {
        legacy: 'clash',
        'subconverter-extended': 'clash',
      },
      diagnostics: {
        loading: false,
        payload: null,
        error: '',
      },
    };
  },
  computed: {
    hasHostedBackend() { return this.runtimeConfig.mode !== 'direct'; },
    isManagedSelected() { return this.hasHostedBackend && this.backendSelection === 'managed'; },
    isShortUrlEnabled() {
      return this.isManagedSelected || this.runtimeConfig.enableShortUrl;
    },
    activeOptionCount() {
      return this.isManagedSelected ? Object.entries(this.moreConfig).filter(([key,value]) => this.isParameterAvailable(key) && value !== '').length + (this.hostedRenameRule ? 1 : 0) : countActiveOptions(this.moreConfig, this.backendType, this.target);
    },
    suppressedOptionCount() {
      return this.isManagedSelected ? Object.entries(this.moreConfig).filter(([key,value]) => !this.isParameterAvailable(key) && value !== '').length : countSuppressedOptions(this.moreConfig, this.backendType, this.target);
    },
    suppressedSourceModifierCount() {
      return this.isSubConverterExtended ? countSuppressedSourceModifiers(this.sourceItems, this.target) : 0;
    },
    sourceIntervalMinimum() {
      return minimumSourceInterval(this.target);
    },
    backendType() {
      return this.isManagedSelected || this.backendProbe.type === BACKEND_TYPES.SUBCONVERTER_EXTENDED
        ? BACKEND_TYPES.SUBCONVERTER_EXTENDED
        : BACKEND_TYPES.LEGACY;
    },
    isSubConverterExtended() {
      return this.backendType === BACKEND_TYPES.SUBCONVERTER_EXTENDED;
    },
    targetOptions() {
      const options = getTargetOptions(this.backendType, this.isManagedSelected ? parseBackendIdentity('OmniSub ' + (this.hostedCapabilities?.version || 'v1.12.1') + ' backend') : this.backendIdentity);
      return this.isManagedSelected ? options.map(option => ({...option, disabled: !this.hostedCapabilities?.targets.includes(option.value)})) : options;
    },
    availableBooleanParameters() {
      return availableBooleanParameters(this.backendType, this.target, this.isManagedSelected ? key => this.isParameterAvailable(key) : undefined);
    },
    localRenameNames() { return localNodeNames(this.sourceItems.map(x=>x.url).join('\n')); },
    hostedTemplateOptions() {
      const base = String(this.target).split('&')[0];
      if (hostedSupportsNodeList(base) && this.moreConfig.list === 'true') return [];
      return templateChoices(this.hostedCapabilities?.templates,this.publicRules,base);
    },
    targetLabel() {
      return this.targetOptions.find((option) => option.value === this.target)?.text || this.target;
    },
    backendProbeText() {
      if (this.isManagedSelected) {
        if (this.backendProbe.state === 'checking') return '正在检查本站 OmniSub 能力';
        if (this.backendProbe.state === 'online') return `在线 · OmniSub ${this.hostedCapabilities?.version || ''} · 本站后端`;
        return '无法确认本站后端能力，请刷新页面重试';
      }
      if (this.backendProbe.state === 'checking') {
        return '正在探测后端';
      }
      if (this.backendProbe.state === 'online') {
        if (this.backendProbe.type === BACKEND_TYPES.SUBCONVERTER_EXTENDED) {
          return `在线 · ${this.backendProbe.version} · 已启用专用适配`;
        }
        if (this.backendProbe.type === BACKEND_TYPES.LEGACY) {
          return `在线 · 传统后端 · ${this.backendProbe.version}`;
        }
        return `在线 · 后端类型未确认 · ${this.backendProbe.version}`;
      }
      if (this.backendProbe.state === 'unreachable') {
        if (this.backendProbe.type === BACKEND_TYPES.SUBCONVERTER_EXTENDED) {
          return '浏览器无法验证后端；按站点配置使用 OmniSub 内置能力';
        }
        if (this.backendProbe.type === BACKEND_TYPES.LEGACY) {
          return '浏览器无法验证后端；按站点配置使用传统模式';
        }
        return '浏览器无法确认可用性（可能是离线、超时或 CORS 限制）';
      }
      return '尚未检测后端';
    },
    diagnosticSummary() {
      const payload = this.diagnostics.payload;
      if (!payload) return '';
      if (this.isManagedSelected) return `本站诊断：${payload.status === 'ok' ? '通过' : '请检查详细结果'}${payload.count ? `；节点 ${payload.count}` : ''}。`;
      const mode = payload.mode || {};
      const output = payload.output || {};
      const nodes = payload.nodes || {};
      return `目标 ${payload.target || '未知'}；处理方式 ${mode.remote_subscription_backend || 'server-side-parse'}；生成节点 ${nodes.generated ?? 0}；远程资源 ${output.remote_subscription_count ?? 0}。`;
    },
    formattedDiagnostics() {
      return this.diagnostics.payload ? JSON.stringify(this.diagnostics.payload, null, 2) : '';
    },
  },
  created() {
    this.initBackendOptions();

    if (this.isManagedSelected) {
      this.probeHostedBackend();
    } else if (this.api) {
      this.probeBackend(this.api);
    }
  },
  activated(){if(this.isManagedSelected)this.refreshPublicRules();},
  beforeUnmount() {
    this.backendProbeRequestId += 1;
    this.cancelBackendProbe();
    this.hostedRequestController?.abort();
    this.hostedRequestId += 1;
  },
  watch: {
    remoteConfig() { this.clearGeneratedResults(); },
    hostedRenameRule: {deep:true,handler(){this.moreConfig.rename='';this.clearGeneratedResults();}},
    hostedTemplate() { this.clearGeneratedResults(); },
    hostedTemplateOptions(options) {
      this.reconcileRuleChoices();
    },
    moreConfig: { deep: true, handler() { this.clearGeneratedResults(); } },
    'moreConfig.emoji'(value) {
      if (value) {
        this.moreConfig.add_emoji = '';
        this.moreConfig.remove_emoji = '';
      }
    },
    api: {
      flush: 'sync',
      handler() { this.resetBackendProbe(); },
    },
    target(value) {
      if (this.isManagedSelected) {this.clearUnavailableOptions();this.reconcileRuleChoices();}
      this.lastTargetByBackend[this.backendType] = value;
      this.clearGeneratedResults();
      this.clearFormMessage();
    },
    sourceItems: {
      deep: true,
      handler() {
        this.batchSnapshot=null;this.clearGeneratedResults();
        if (this.isSubConverterExtended) {
          this.clearGeneratedResults();
        }
      },
    },
  },
  methods: {
    refreshPublicRules(){return fetch('/api/rules',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(data=>{this.publicRules=data.items||[];this.reconcileRuleChoices();}).catch(()=>{});},
    viewPublicRule(){const id=this.hostedTemplate.split('@')[0];const row=this.publicRules.find(x=>x.id===id);this.publicRuleText=row?JSON.stringify(row.body,null,2):'内置模板：'+this.hostedTemplate;this.$refs.publicRuleDialog.showModal();},
    reconcileRuleChoices(){
      const options=this.hostedTemplateOptions;
      if(options.length){const exists=options.some(x=>x.id===this.hostedTemplate);if(!exists)this.templateTouched=false;if(!this.templateTouched)this.hostedTemplate=options.find(x=>x.is_default)?.id||options.find(x=>x.id==='default')?.id||options[0].id;}
      const presets=this.publicRules.filter(x=>x.kind==='rename'&&(!x.targets||x.targets.includes(String(this.target).split('&')[0])));
      if(this.hostedRenamePreset&&!presets.some(x=>`${x.id}@${x.version}`===this.hostedRenamePreset)){this.hostedRenamePreset='';this.hostedRenameRule=null;this.renameTouched=false;}
      if(!this.renameTouched&&this.isParameterAvailable('rename_rule')){const preset=presets.find(x=>x.is_default);if(preset){this.hostedRenamePreset=`${preset.id}@${preset.version}`;this.hostedRenameRule=JSON.parse(JSON.stringify(preset.body));}}
    },
    selectRenamePreset(){this.renameTouched=true;const preset=this.publicRules.find(x=>`${x.id}@${x.version}`===this.hostedRenamePreset);if(preset)this.hostedRenameRule=JSON.parse(JSON.stringify(preset.body));},
    async previewBatch(){
      const generation=++this.batchGeneration;
      this.batchPending=true;this.batchError='';
      try{
        const data=await previewSources(this.hostedRecipe(),{
          snapshot:this.batchSnapshot,expiresAt:this.batchExpiresAt,
          isCurrent:()=>generation===this.batchGeneration,
          onSnapshotExpired:()=>{this.batchSnapshot=null;this.batchExpiresAt=null;this.batchStale=this.batchRows.length>0;},
        });
        if(generation!==this.batchGeneration||!data)return;
        this.batchRows=data.rows||[];this.batchPage=1;this.batchSnapshot=data.snapshot;
        this.batchExpiresAt=data.expires_at;this.batchStale=false;this.batchTime=new Date().toLocaleTimeString();
      }catch(e){if(generation===this.batchGeneration)this.batchError=e.message;}
      finally{if(generation===this.batchGeneration)this.batchPending=false;}
    },
    clearUnavailableOptions() {
      for (const key of Object.keys(this.moreConfig)) {
        if (!this.isParameterAvailable(key)) this.moreConfig[key] = '';
      }
      this.clearGeneratedResults();
    },
    hasSourceModifiers(item) {
      return ['tag','provider','interval','proxyDirect'].some(key => String(item?.[key] || '').trim());
    },
    clearSourceModifiers(item) {
      for (const key of ['tag','provider','interval','proxyDirect']) item[key] = '';
      this.clearGeneratedResults();
    },
    async probeHostedBackend() {
      this.cancelBackendProbe();
      const requestId = ++this.backendProbeRequestId;
      const controller = new AbortController();
      this.backendProbeController = controller;
      this.backendProbe = {state: 'checking', version: '', type: BACKEND_TYPES.SUBCONVERTER_EXTENDED, warning: ''};
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      try {
        const response = await fetch('/healthz?capabilities=1', {
          signal: controller.signal, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const capabilities = normalizeManagedCapabilities(await response.json());
        if (requestId !== this.backendProbeRequestId || !this.isManagedSelected) return;
        this.hostedCapabilities = capabilities;this.reconcileRuleChoices();
        this.backendProbe = {state: 'online', version: capabilities.version, type: BACKEND_TYPES.SUBCONVERTER_EXTENDED, warning: ''};
        if (!capabilities.targets.includes(this.target)) {
          this.target = capabilities.targets.find(target => this.targetOptions.some(option => option.value === target)) || 'clash';
        }
      } catch {
        if (requestId !== this.backendProbeRequestId || !this.isManagedSelected) return;
        this.hostedCapabilities = null;
        this.backendProbe = {state: 'unreachable', version: '', type: BACKEND_TYPES.SUBCONVERTER_EXTENDED, warning: '本站能力检查失败，请刷新重试。'};
      } finally {
        window.clearTimeout(timeout);
        if (this.backendProbeController === controller) this.backendProbeController = null;
      }
    },
    hostedRecipe() {
      if (this.sourceItems.some(item => this.hasSourceModifiers(item))) {
        throw new TypeError('来源含本站暂不支持的前缀。请在来源卡片中清除前缀；使用这些参数需在独立部署中连接支持它们的后端。');
      }
      const recipe=buildHostedRequest(serializePlainSourceItems(this.sourceItems), this.target, this.moreConfig, {...this.hostedCapabilities,templates:this.hostedTemplateOptions}, this.hostedTemplate, this.hostedRenameRule);
      const preset=this.publicRules.find(x=>`${x.id}@${x.version}`===this.hostedRenamePreset);if(preset&&JSON.stringify(preset.body)===JSON.stringify(this.hostedRenameRule))recipe.rename_preset=this.hostedRenamePreset;
      if(snapshotIsFresh(this.batchSnapshot,this.batchExpiresAt)&&!this.batchStale)recipe.snapshot=this.batchSnapshot;return recipe;
    },
    generateHostedLink(copy = true) { return this.submitHosted('generate', copy); },
    runHostedDiagnostics() { return this.submitHosted('diagnose', false); },
    async submitHosted(action, copy) {
      this.clearFormMessage();
      if (action === 'generate') this.clearGeneratedResults();
      else this.diagnostics = { loading: false, payload: null, error: '' };
      let recipe;
      try { recipe = this.hostedRecipe(); }
      catch (error) { this.setFormMessage(error.message, 'urls'); return; }
      const requestId = ++this.hostedRequestId;
      const controller = new AbortController();
      this.hostedRequestController = controller;
      this.hostedPending = true;
      if (action === 'diagnose') this.diagnostics.loading = true;
      const timeout = window.setTimeout(() => controller.abort(), 20000);
      try {
        if (action === 'diagnose') {
          const payload = await diagnoseManaged(recipe, {signal: controller.signal});
          if (requestId === this.hostedRequestId) this.diagnostics = {loading: false, payload, error: ''};
        } else {
          const converted = await createManagedLink(recipe, {signal: controller.signal});
          if (requestId !== this.hostedRequestId) return;
          this.result.subUrl = converted.link;
          if (copy) await this.toCopy(converted.link, '订阅链接');
        }
      } catch (error) {
        if (requestId !== this.hostedRequestId) return;
        const message = error.name === 'AbortError' ? '本站请求超时，请重试。' : error.message;
        if (action === 'diagnose') this.diagnostics = {loading: false, payload: null, error: message};
        else this.setFormMessage(message);
      } finally {
        window.clearTimeout(timeout);
        if (requestId === this.hostedRequestId) {
          this.hostedPending = false;
          this.hostedRequestController = null;
        }
      }
    },
    initBackendOptions() {
      if (this.hasHostedBackend) {
        this.backendSelection = 'managed';
        return;
      }
      this.backendOptions = this.runtimeConfig.apiBackends;
      if (this.backendOptions.length > 0) {
        this.backendSelection = this.backendOptions[0].url;
        this.api = this.backendSelection;
      } else {
        this.backendSelection = 'manual';
        this.isShowManualApiUrl = true;
      }
    },
    showMoreConfig() {
      this.isShowMoreConfig = !this.isShowMoreConfig;
    },
    resetMoreConfig() {
      this.moreConfig = { ...DEFAULT_MORE_CONFIG };
      this.hostedRenameRule = null;
    },
    isEmojiDetailDisabled(key) {
      return (key === 'add_emoji' || key === 'remove_emoji') && this.moreConfig.emoji !== '';
    },
    cancelBackendProbe() {
      if (this.backendProbeController) {
        this.backendProbeController.abort();
        this.backendProbeController = null;
      }
    },
    resetBackendProbe() {
      this.cancelBackendProbe();
      this.backendIdentity = {};
      this.backendProbeRequestId += 1;
      this.setBackendProbe({
        state: 'idle',
        version: '',
        type: BACKEND_TYPES.UNKNOWN,
        warning: '',
      });
    },
    configuredBackendType(api) {
      return normalizeBackendType(this.backendOptions.find((option) => option.url === api)?.type);
    },
    setBackendProbe(probe) {
      const wasSubConverterExtended = this.isSubConverterExtended;
      const willUseSubConverterExtended = probe.type === BACKEND_TYPES.SUBCONVERTER_EXTENDED;
      if (wasSubConverterExtended && !willUseSubConverterExtended) {
        this.urls = serializePlainSourceItems(this.sourceItems);
      } else if (!wasSubConverterExtended && willUseSubConverterExtended) {
        this.syncSourceItemsFromUrls();
      }
      this.lastTargetByBackend[this.backendType] = this.target;
      this.backendProbe = probe;
      this.clearGeneratedResults();
      this.clearFormMessage();
      this.$nextTick(() => {
        if (!this.targetOptions.some((option) => option.value === this.target)) {
          const preferred = this.lastTargetByBackend[this.backendType];
          this.target = this.targetOptions.some((option) => option.value === preferred)
            ? preferred
            : this.targetOptions[0]?.value || 'clash';
        }
      });
    },
    async probeBackend(api) {
      if (this.isManagedSelected) return;
      this.cancelBackendProbe();
      let normalizedApi;
      try {
        normalizedApi = normalizeApiBaseUrl(api);
      } catch {
        this.resetBackendProbe();
        return;
      }
      const requestId = this.backendProbeRequestId + 1;
      const controller = new AbortController();
      this.backendProbeRequestId = requestId;
      this.backendProbeController = controller;
      const configuredType = this.configuredBackendType(normalizedApi);
      this.backendProbe = {
        ...this.backendProbe,
        state: 'checking',
        version: '',
        warning: '',
      };
      const timeoutId = window.setTimeout(() => controller.abort(), 7000);

      try {
        const response = await fetch(`${normalizedApi}/version`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Backend returned HTTP ${response.status}`);
        }

        const body = (await response.text()).trim();
        if (!body) {
          throw new Error('Backend returned an empty version response');
        }
        if (requestId !== this.backendProbeRequestId) {
          return;
        }
        const identity = parseBackendIdentity(body);
        this.backendIdentity = identity;
        const resolvedType = resolveBackendType(configuredType, identity.family, true);
        let warning = '';
        if (resolvedType === BACKEND_TYPES.UNKNOWN && configuredType !== BACKEND_TYPES.AUTO) {
          warning = `站点把后端配置为 ${
            configuredType === BACKEND_TYPES.SUBCONVERTER_EXTENDED ? 'OmniSub' : '传统模式'
          }，但 /version 返回了不同类型；已暂停专用能力。`;
        }
        this.setBackendProbe({
          state: 'online',
          version: identity.version || '身份未识别',
          type: resolvedType,
          warning,
        });
      } catch {
        if (requestId !== this.backendProbeRequestId) {
          return;
        }
        this.backendIdentity = {};
        const fallbackType = resolveBackendType(configuredType, BACKEND_TYPES.UNKNOWN, false);
        this.setBackendProbe({
          state: 'unreachable',
          version: '',
          type: fallbackType,
          warning:
            fallbackType === BACKEND_TYPES.UNKNOWN
              ? ''
              : `未能验证后端身份，暂按站点配置使用${
                  fallbackType === BACKEND_TYPES.SUBCONVERTER_EXTENDED ? ' OmniSub 内置能力' : '传统模式'
                }。`,
        });
      } finally {
        window.clearTimeout(timeoutId);
        if (this.backendProbeController === controller) {
          this.backendProbeController = null;
        }
      }
    },
    selectApi(event) {
      this.clearGeneratedResults();
      this.cancelBackendProbe();
      this.backendProbeRequestId += 1;
      if (event.target.value === 'managed') {
        this.isShowManualApiUrl = false;
        this.api = '';
        this.probeHostedBackend();
        return;
      }
      if (event.target.value === 'manual') {
        this.api = '';
        this.isShowManualApiUrl = true;
        this.resetBackendProbe();
      } else {
        this.isShowManualApiUrl = false;
        this.api = event.target.value;
        this.probeBackend(this.api);
      }
    },
    selectRemoteConfig(event) {
      if (this.isManagedSelected) { this.templateTouched=true;this.hostedTemplate = event.target.value; this.clearGeneratedResults(); return; }
      if (event.target.value === 'manual') {
        this.remoteConfig = '';
        this.isShowRemoteConfig = true;
      } else {
        this.isShowRemoteConfig = false;
        this.remoteConfig = event.target.value;
      }
    },
    isParameterAvailable(name) {
      if (this.isManagedSelected) return hostedParameterAvailable(name, this.target, this.hostedCapabilities);
      return isParameterAvailable(name, this.backendType, this.target);
    },
    sourceModifierAvailable(name, item) {
      return modifierAvailable(name, this.target, item?.url);
    },
    isYamlSource(value) {
      return /(?:^|\n)proxies:[ \t]*(?:\r?$|\[)/m.test(String(value || ''));
    },
    sourceItemPreview(item) {
      return (this.isManagedSelected ? (this.isYamlSource(item.url) ? 'YAML 节点配置' : item.url) : serializeSourceItem(item, this.target)) || '填写来源后显示最终组合形式';
    },
    syncSourceItemsFromUrls() {
      if (this.urls === serializePlainSourceItems(this.sourceItems) && this.sourceItems.some(item => this.hasSourceModifiers(item))) return;
      const imported = parseSourceItems(this.urls);
      if (imported.length) {
        this.sourceItems = imported;
      } else if (this.sourceItems.length === 0) {
        this.sourceItems = [createSourceItem()];
      }
    },
    toggleSourceImport() {
      this.isShowSourceImport = !this.isShowSourceImport;
      if (!this.isShowSourceImport) {
        this.sourceImportText = '';
      }
    },
    importSourceItems() {
      const imported = this.isManagedSelected && this.isYamlSource(this.sourceImportText)
        ? [createSourceItem({ url: this.sourceImportText.trim() })]
        : parseSourceItems(this.sourceImportText);
      if (!imported.length) {
        this.setFormMessage('请先粘贴至少一条订阅链接或节点。', 'urls');
        return;
      }
      const onlyBlank =
        this.sourceItems.length === 1 &&
        !['url', 'tag', 'provider', 'interval', 'proxyDirect'].some((key) =>
          String(this.sourceItems[0]?.[key] || '').trim(),
        );
      this.sourceItems = onlyBlank ? imported : [...this.sourceItems, ...imported];
      this.sourceImportText = '';
      this.isShowSourceImport = false;
      this.clearFormMessage();
    },
    addSourceItem() {
      this.sourceItems.push(createSourceItem());
    },
    removeSourceItem(index) {
      this.sourceItems.splice(index, 1);
    },
    async toCopy(url, title) {
      if (!url) {
        this.setFormMessage('复制失败，内容为空');
        return;
      }

      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(url);
        } else {
          const copyInput = document.createElement('textarea');
          copyInput.value = url;
          copyInput.setAttribute('readonly', '');
          copyInput.className = 'clipboard-helper';
          document.body.appendChild(copyInput);
          copyInput.select();
          const copied = document.execCommand('copy');
          copyInput.remove();
          if (!copied) {
            throw new Error('Copy command was rejected');
          }
        }
        showNotification(`${title}复制成功`, '成功');
      } catch {
        this.setFormMessage('复制失败，请手动复制生成的链接');
      }
    },
    setFormMessage(text, field = '') {
      this.formMessage = { text, field };
      if (field) {
        this.$nextTick(() => this.$refs[`${field}Input`]?.focus());
      }
    },
    clearFormMessage() {
      this.formMessage = { text: '', field: '' };
    },
    clearGeneratedResults() {
      this.batchStale=this.batchRows.length>0;this.batchGeneration++;this.batchPending=false;
      this.hostedRequestController?.abort();
      this.hostedRequestController = null;
      this.hostedRequestId += 1;
      this.hostedPending = false;
      this.result = { subUrl: '', shortUrl: '' };
      this.diagnostics = { loading: false, payload: null, error: '' };
    },
    getConverter() {

      if (!this.targetOptions.some((option) => option.value === this.target)) {
        this.setFormMessage('当前后端版本尚未确认支持所选目标，请重新选择客户端。');
        return false;
      }
      this.clearFormMessage();
      this.result = { subUrl: '', shortUrl: '' };
      let effectiveUrls = this.urls;
      if (this.isSubConverterExtended) {
        try {
          effectiveUrls = serializeExtendedSourceItems(this.sourceItems, this.target);
        } catch (error) {
          this.setFormMessage(error.message, 'urls');
          return false;
        }
      }
      if (!effectiveUrls.trim()) {
        this.setFormMessage('请输入订阅链接或节点。', 'urls');
        return false;
      }
      try {
        normalizeApiBaseUrl(this.api);
      } catch (error) {
        this.setFormMessage(error.message, 'api');
        return false;
      }
      if (!this.remoteConfig && this.isShowRemoteConfig) {
        this.setFormMessage('请输入远程配置地址，或选择“不使用远程配置”。', 'remote');
        return false;
      }
      try {
        this.remoteConfig = normalizeRemoteConfigUrl(this.remoteConfig);
      } catch (error) {
        this.setFormMessage(error.message, 'remote');
        return false;
      }
      try {
        this.result.subUrl = getSubLink({
          urls: effectiveUrls,
          api: this.api,
          target: this.target,
          remoteConfig: this.remoteConfig,
          moreConfig: this.moreConfig,
          backendType: this.backendType,
        });
      } catch (error) {
        this.setFormMessage(error.message, 'urls');
        return false;
      }
      return true;
    },
    async getSubUrl() {
      if (this.isManagedSelected) {
        await this.generateHostedLink();
        return;
      }
      if (this.getConverter()) {
        this.toCopy(this.result.subUrl, '订阅链接');
      }
    },
    async runDiagnostics() {
      if (this.isManagedSelected) {
        await this.runHostedDiagnostics();
        return;
      }
      if (!window.confirm('诊断会立即把当前来源发送到所选 OmniSub 后端。确认继续吗？')) {
        return;
      }
      if (!this.getConverter()) return;
      const diagnosticUrl = new URL(this.result.subUrl);
      diagnosticUrl.searchParams.set('explain', 'true');
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);
      this.diagnostics = { loading: true, payload: null, error: '' };
      try {
        const response = await fetch(diagnosticUrl, { signal: controller.signal });
        const text = await response.text();
        let payload;
        try {
          payload = JSON.parse(text);
        } catch {
          throw new Error(`后端返回了非 JSON 诊断结果（HTTP ${response.status}）`);
        }
        this.diagnostics = { loading: false, payload, error: '' };
      } catch (error) {
        this.diagnostics = {
          loading: false,
          payload: null,
          error: error.name === 'AbortError' ? '诊断请求超时。' : `诊断失败：${error.message}`,
        };
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
    async getShortUrl() {
      if (this.isManagedSelected) {
        if (this.hostedPending) return;
        if (!this.result.subUrl) await this.generateHostedLink(false);
        if (this.result.subUrl) {
          this.result.shortUrl = this.result.subUrl;
          await this.toCopy(this.result.shortUrl, '短链接');
        }
        return;
      }
      if (!window.confirm('短链接服务会收到可能包含订阅凭据的完整转换链接。确认继续吗？')) {
        return;
      }
      if (!this.getConverter()) {
        return;
      }
      this.isShortUrlLoading = true;
      const data = new FormData();
      data.append('longUrl', toStandardBase64(this.result.subUrl));
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`${this.shortUrl}/short`, {
          method: 'POST',
          body: data,
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = await response.json();
        if (payload.Code !== 1 || typeof payload.ShortUrl !== 'string' || !payload.ShortUrl) {
          throw new Error('短链接服务未返回有效链接');
        }
        this.result.shortUrl = normalizeRemoteConfigUrl(payload.ShortUrl);
        await this.toCopy(this.result.shortUrl, '短链接');
      } catch (error) {
        const reason = error.name === 'AbortError' ? '请求超时' : error.message;
        this.setFormMessage(`短链接生成失败：${reason}`);
      } finally {
        window.clearTimeout(timeoutId);
        this.isShortUrlLoading = false;
      }
    },
  },
};
</script>

<style scoped>
.converter-form {
  display: grid;
  gap: 20px;
}

.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 4px;
}

.section-kicker {
  display: block;
  margin-bottom: 7px;
  color: var(--accent-blue);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.13em;
  text-transform: uppercase;
}

.section-heading h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: clamp(1.45rem, 3vw, 1.85rem);
  line-height: 1.15;
  letter-spacing: -0.025em;
}

.section-badge {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  padding: 7px 12px;
  color: var(--text-primary);
  font-size: 0.78rem;
  font-weight: 700;
  background: var(--accent-soft);
  border: 1px solid color-mix(in srgb, var(--accent-blue) 22%, transparent);
  border-radius: 999px;
}

.field-grid,
.options-inputs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.field-grid {
  align-items: start;
}

.field {
  display: grid;
  min-width: 0;
  align-content: start;
  gap: 8px;
}

.field label,
.result-copy label {
  color: var(--text-secondary);
  font-size: 0.82rem;
  font-weight: 700;
}

.field-hint {
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.45;
}

.form-message {
  padding: 12px 14px;
  color: var(--danger);
  font-size: 0.86rem;
  font-weight: 700;
  line-height: 1.5;
  background: color-mix(in srgb, var(--danger) 10%, var(--surface-soft));
  border: 1px solid color-mix(in srgb, var(--danger) 30%, transparent);
  border-radius: 14px;
}

.backend-status {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  grid-column: 2;
  align-items: center;
  gap: 7px;
  margin-top: -8px;
  color: var(--text-muted);
  font-size: 0.76rem;
  font-weight: 700;
}

.backend-status span:last-child {
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.backend-status-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  background: currentColor;
  border-radius: 50%;
}

.backend-status.is-checking {
  color: var(--accent-blue);
}

.backend-status.is-checking .backend-status-dot {
  animation: status-pulse 1s ease-in-out infinite;
}

.backend-status.is-online {
  color: var(--success);
}

.backend-status.is-unreachable {
  color: var(--warning);
}

.backend-warning,
.capability-notice {
  padding: 11px 13px;
  color: var(--warning);
  font-size: 0.78rem;
  line-height: 1.5;
  background: color-mix(in srgb, var(--warning) 9%, var(--surface-soft));
  border: 1px solid color-mix(in srgb, var(--warning) 25%, transparent);
  border-radius: 13px;
}

.capability-notice code {
  color: inherit;
  font-weight: 700;
}

.compact-notice {
  margin-top: -8px;
}

input,
select,
textarea {
  display: block;
  width: 100%;
  min-width: 0;
  color: var(--text-primary);
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 16px;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}

input,
select {
  min-height: 50px;
  padding: 0 15px;
}

textarea {
  min-height: 126px;
  padding: 14px 15px;
  line-height: 1.55;
  resize: vertical;
}

input:hover,
select:hover,
textarea:hover {
  background: var(--control-hover);
}

input:focus,
select:focus,
textarea:focus {
  background: var(--control-hover);
  border-color: color-mix(in srgb, var(--accent-blue) 58%, transparent);
  box-shadow: 0 0 0 4px var(--accent-soft);
}

input::placeholder,
textarea::placeholder {
  color: var(--text-muted);
  opacity: 0.72;
}

.select-wrap {
  position: relative;
}

.select-wrap::after {
  position: absolute;
  top: 50%;
  right: 16px;
  width: 8px;
  height: 8px;
  pointer-events: none;
  border-right: 2px solid var(--text-muted);
  border-bottom: 2px solid var(--text-muted);
  content: '';
  transform: translateY(-70%) rotate(45deg);
}

select {
  padding-right: 42px;
  cursor: pointer;
  appearance: none;
}

.remote-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
}

.primary-button,
.secondary-button {
  display: inline-flex;
  min-height: 50px;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 12px 18px;
  color: var(--text-primary);
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 999px;
  box-shadow: var(--control-shadow);
  transition:
    transform 0.2s ease,
    background 0.2s ease,
    opacity 0.2s ease;
}

.primary-button {
  color: #f8fafc;
  background: var(--accent-gradient);
  border-color: transparent;
}

.primary-button:hover,
.secondary-button:hover:not(:disabled) {
  transform: translateY(-1px);
}

.secondary-button:hover:not(:disabled) {
  background: var(--control-hover);
}

.secondary-button:disabled,
.primary-button:disabled {
  cursor: wait;
  opacity: 0.62;
}

.primary-button svg,
.secondary-button svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.parameter-button {
  min-width: 132px;
}

.options-panel {
  display: grid;
  gap: 22px;
  padding: 18px;
  background: var(--surface-soft);
  border: 1px solid var(--inner-border);
  border-radius: 22px;
}

.options-section {
  display: grid;
  gap: 14px;
}

.options-section + .options-section {
  padding-top: 20px;
  border-top: 1px solid var(--inner-border);
}

.options-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.options-heading h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 0.94rem;
}

.options-heading span {
  color: var(--text-muted);
  font-size: 0.74rem;
  line-height: 1.4;
  text-align: right;
}

.options-heading-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.text-button {
  padding: 3px 0;
  color: var(--accent-blue);
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.text-button.is-danger {
  color: var(--danger);
}

.source-syntax-preview code {
  color: var(--accent-blue);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 800;
}

.source-syntax-preview {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--control-bg) 82%, transparent);
  border: 1px dashed var(--control-border);
  border-radius: 12px;
}

.source-syntax-preview span {
  color: var(--text-muted);
  font-size: 0.68rem;
  font-weight: 700;
}

.source-syntax-preview code {
  overflow-wrap: anywhere;
  white-space: normal;
}

.source-editor,
.diagnostic-panel {
  display: grid;
  gap: 16px;
  padding: 18px;
  background: var(--surface-soft);
  border: 1px solid var(--inner-border);
  border-radius: 22px;
}

.source-editor {
  background: color-mix(in srgb, var(--accent-blue) 5%, var(--surface-soft));
  border-color: color-mix(in srgb, var(--accent-blue) 22%, var(--inner-border));
}

.source-editor-heading {
  align-items: center;
}

.source-heading-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.source-import {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
  padding: 14px;
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 16px;
}

.source-import textarea {
  min-height: 96px;
}

.source-items {
  display: grid;
  gap: 14px;
}

.source-item {
  display: grid;
  gap: 13px;
  padding: 14px;
  background: color-mix(in srgb, var(--control-bg) 78%, transparent);
  border: 1px solid var(--control-border);
  border-radius: 16px;
}

.source-item-heading,
.diagnostic-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.source-item-heading strong {
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.source-parameter-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.compact-button {
  min-height: 42px;
  padding: 9px 16px;
  font-size: 0.8rem;
}

.diagnostic-actions {
  justify-content: flex-start;
}

.diagnostic-panel h3,
.diagnostic-panel p {
  margin: 0;
}

.diagnostic-panel p {
  color: var(--text-secondary);
  font-size: 0.84rem;
  line-height: 1.55;
}

.diagnostic-panel .diagnostic-error {
  color: var(--danger);
}

.diagnostic-panel summary {
  color: var(--accent-blue);
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}

.diagnostic-panel pre {
  max-height: 420px;
  margin: 12px 0 0;
  padding: 13px;
  overflow: auto;
  color: var(--text-secondary);
  font-size: 0.72rem;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--control-bg);
  border: 1px solid var(--control-border);
  border-radius: 12px;
}

.advanced-inputs {
  display: grid;
  gap: 14px;
}

.advanced-inputs textarea {
  min-height: 82px;
}

.toggle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.toggle-field {
  display: grid;
  min-width: 0;
  gap: 7px;
}

.toggle-field label {
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toggle-field.is-disabled,
input:disabled, textarea:disabled, select:disabled {
  opacity: 0.48;
}

.compact-select select {
  min-height: 42px;
  padding-left: 12px;
  font-size: 0.8rem;
}

.section-divider {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 13px;
  color: var(--text-muted);
}

.section-divider span {
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--inner-border));
}

.section-divider span:last-child {
  background: linear-gradient(90deg, var(--inner-border), transparent);
}

.section-divider svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.result-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
}

.result-copy {
  display: grid;
  min-width: 0;
  gap: 8px;
}

.result-group button {
  min-width: 164px;
}

.short-result {
  padding-top: 17px;
  border-top: 1px solid var(--inner-border);
}

.short-url-btn:disabled {
  cursor: progress;
  opacity: 0.72;
}

.spinner {
  width: 17px;
  height: 17px;
  border: 2px solid color-mix(in srgb, var(--text-primary) 25%, transparent);
  border-top-color: var(--accent-blue);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

.reveal-block {
  animation: reveal 0.24s ease-out;
}

@keyframes reveal {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes status-pulse {
  50% {
    opacity: 0.35;
  }
}

@media (max-width: 680px) {
  .converter-form {
    gap: 17px;
  }

  .section-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 11px;
  }

  .field-grid,
  .options-inputs,
  .remote-row,
  .result-group,
  .source-parameter-grid {
    grid-template-columns: 1fr;
  }

  .source-editor-heading,
  .diagnostic-actions {
    align-items: flex-start;
    flex-direction: column;
  }

  .source-heading-actions {
    width: 100%;
    align-items: stretch;
    flex-direction: column;
  }

  .source-heading-actions .secondary-button,
  .source-import .primary-button {
    width: 100%;
  }

  .source-import {
    grid-template-columns: 1fr;
  }

  .backend-status {
    grid-column: 1;
  }

  .toggle-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .options-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .options-heading-actions {
    align-items: flex-start;
    flex-direction: column;
  }

  .options-heading span {
    text-align: left;
  }

  .parameter-button,
  .result-group button {
    width: 100%;
  }

  .options-panel {
    padding: 15px;
    border-radius: 18px;
  }
}

@media (max-width: 420px) {
  .toggle-grid {
    grid-template-columns: 1fr;
  }
}
</style>
