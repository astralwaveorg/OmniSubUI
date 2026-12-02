<template>
  <form class="converter-form" novalidate @submit.prevent="getSubUrl">
    <div v-if="formMessage.text" class="form-message" role="alert">
      {{ formMessage.text }}
    </div>

    <div v-if="!isSubConverterExtended || isManagedSelected" class="field main-source">
      <label for="subscription-urls">订阅链接或节点</label>
      <textarea
        id="subscription-urls"
        ref="urlsInput"
        v-model="sourceText"
        :aria-invalid="formMessage.field === 'urls'"
        :placeholder="placeholder"
        rows="4"
        spellcheck="false"
      ></textarea>
      <span class="field-hint">{{
        isManagedSelected
          ? '每行一条链接，也可粘贴含 proxies 的 YAML。'
          : '每行一条订阅地址或节点链接，也支持 | 分隔。'
      }}</span>
    </div>

    <section
      v-if="isSubConverterExtended && !isManagedSelected"
      class="source-editor"
      aria-label="OmniSub 订阅来源"
    >
      <div class="options-heading source-editor-heading">
        <div>
          <h3>OmniSub 订阅来源</h3>
        </div>
        <div class="source-heading-actions">
          <button type="button" class="btn btn-quiet" @click="toggleSourceImport">
            {{ isShowSourceImport ? '关闭批量导入' : '批量导入' }}
          </button>
          <button type="button" class="btn btn-quiet compact-button" @click="addSourceItem">添加来源</button>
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
          <span v-if="isManagedSelected" class="field-hint"
            >可单独粘贴一份带 proxies 的 YAML；它会作为一条来源导入。</span
          >
          <span v-else class="field-hint">导入会解析已有前缀；如果当前只有空白来源，则替换该空白项。</span>
        </div>
        <button type="button" class="btn btn-primary compact-button" @click="importSourceItems">
          导入来源
        </button>
      </div>

      <p v-if="isManagedSelected" class="field-hint">
        可粘贴订阅地址或节点链接；旧 HTTP 订阅地址会转为 HTTPS 读取。来源标签和 Provider
        参数可在独立部署中连接支持这些参数的后端使用。
      </p>
      <div class="source-items">
        <article v-for="(item, index) in sourceItems" :key="index" class="source-item">
          <div class="source-item-heading">
            <strong>来源 {{ index + 1 }}</strong>
            <button
              v-if="sourceItems.length > 1"
              type="button"
              class="btn btn-quiet is-danger"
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
              <input
                :id="`source-tag-${index}`"
                v-model.trim="item.tag"
                :disabled="isManagedSelected"
                placeholder="来源标签"
              />
            </div>
            <div v-if="sourceModifierAvailable('provider', item)" class="field">
              <label :for="`source-provider-${index}`">远程资源名称（provider）</label>
              <input
                :id="`source-provider-${index}`"
                v-model.trim="item.provider"
                :disabled="isManagedSelected"
                placeholder="资源名称"
              />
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
                placeholder="更新间隔秒数"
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
            <option
              v-for="option in targetOptions"
              :key="option.value"
              :value="option.value"
              :disabled="option.disabled"
            >
              {{ option.text }}{{ option.disabled ? '（本站暂不支持）' : '' }}
            </option>
          </select>
        </div>
      </div>
    </div>
    <dialog ref="publicRuleDialog" class="public-rule-dialog" aria-labelledby="public-rule-title">
      <h2 id="public-rule-title">{{ publicRuleTitle || '已发布规则' }}</h2>
      <pre v-if="publicRuleText">{{ publicRuleText }}</pre>
      <template v-else-if="publicRuleBody"
        ><table class="public-rules-table">
          <thead>
            <tr>
              <th>规则</th>
              <th>匹配内容</th>
              <th>策略</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(rule, index) in publicRuleBody.rules" :key="index">
              <td>{{ rule.type }}</td>
              <td>{{ rule.value }}</td>
              <td>{{ rule.action }}</td>
            </tr>
            <tr>
              <td>兜底</td>
              <td>其余流量</td>
              <td>{{ publicRuleBody.fallback }}</td>
            </tr>
          </tbody>
        </table></template
      >
      <p v-else>{{ publicRuleNote || '暂未提供此模板的规则内容。' }}</p>
      <button type="button" class="btn btn-quiet" @click="$refs.publicRuleDialog.close()">关闭</button>
    </dialog>
    <div v-if="isManagedSelected && hostedYamlOutput" class="field output-mode-field">
      <label for="output-mode">输出内容</label>
      <div class="select-wrap"><select id="output-mode" v-model="hostedOutputMode">
        <option value="config">完整配置（含分流规则）</option>
        <option value="node_list">仅节点</option>
      </select></div>
      <p v-if="hostedOutputMode === 'node_list'" class="field-hint">仅包含节点，不含分流规则和策略组。选择分流模板将切换为完整配置。</p>
    </div>
    <div class="remote-row">
      <div v-if="!isManagedSelected || hostedTemplateOptions.length" class="field">
        <label for="remote">{{ isManagedSelected ? '分流模板' : '远程配置' }}</label>
        <div class="select-wrap">
          <select
            id="remote"
            :value="isManagedSelected ? (hostedYamlOutput && hostedOutputMode === 'node_list' ? '' : hostedTemplate) : remoteSelection"
            @change="selectRemoteConfig"
          >
            <template v-if="isManagedSelected">
              <option v-if="hostedYamlOutput && hostedOutputMode === 'node_list'" value="" disabled>选择模板以生成完整配置</option>
              <option v-if="!hostedTemplateDisplayOptions.length" value="default">本站默认规则模板</option>
              <option v-for="preset in hostedTemplateDisplayOptions" :key="preset.id" :value="preset.id">
                {{ preset.locked ? `🔒 ${preset.label}` : preset.label }}
              </option>
            </template>
            <option
              v-for="option in isManagedSelected ? [] : remoteConfigOptions"
              :key="`${option.text}-${option.value}`"
              :value="option.value"
            >
              {{ option.text }}
            </option>
            <option v-if="!isManagedSelected" value="">不使用远程配置</option>
            <option v-if="!isManagedSelected" value="manual">自定义远程配置地址</option>
          </select>
        </div>
      </div>
      <div v-if="isManagedSelected && hostedTemplateOptions.length" class="rules-toolbar">
        <button type="button" class="btn btn-quiet" @click="viewPublicRule">查看规则</button>
      </div>
      <button
        class="btn btn-quiet parameter-button"
        type="button"
        :aria-expanded="isShowMoreConfig"
        @click="showMoreConfig"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" />
        </svg>
        {{ isShowMoreConfig ? '收起设置' : '更多设置'
        }}<span v-if="activeOptionCount">（{{ activeOptionCount }}）</span>
      </button>
    </div>

    <div v-if="isManagedSelected && !(hostedYamlOutput && hostedOutputMode === 'node_list') && selectedTemplateRouteUnlock" class="field route-unlock-field">
      <label class="route-unlock-option">
        <input v-model="routeUnlockSelected" type="checkbox" />
        <span>加入专用美国线路</span>
      </label>
    </div>
    <div v-if="isManagedSelected && !(hostedYamlOutput && hostedOutputMode === 'node_list') && selectedTemplateNeedsPin" class="field">
      <label for="template-pin">模板密码（六位数字）</label>
      <input id="template-pin" v-model="templatePin" type="password" inputmode="numeric"
        pattern="[0-9]{6}" maxlength="6" autocomplete="off" aria-describedby="template-pin-help" />
      <p id="template-pin-help" class="field-hint">{{ selectedTemplateLocked ? '此模板受限，' : '加入专用美国线路，' }}生成、检查订阅和真实预览前请输入密码。密码仅用于本次请求。</p>
    </div>
    <span v-if="isManagedSelected && !hostedYamlOutput && !hostedTemplateOptions.length" class="field-hint"
      >当前输出仅包含节点，不使用规则模板。</span
    >
    <div v-if="isShowRemoteConfig && !isManagedSelected" class="field reveal-block">
      <label for="manual-remote">自定义远程配置</label>
      <input
        id="manual-remote"
        ref="remoteInput"
        v-model.trim="remoteConfig"
        type="url"
        inputmode="url"
        :aria-invalid="formMessage.field === 'remote'"
        placeholder="https://example.com/template.yml"
      />
    </div>

    <section v-if="isShowMoreConfig" class="options-panel reveal-block" aria-label="可选参数">
      <div class="options-section">
        <div class="options-heading">
          <h3>筛选与输出</h3>
          <div class="options-heading-actions">
            <span>只需填写想更改的项目</span>
            <button v-if="activeOptionCount" type="button" class="btn btn-quiet" @click="resetMoreConfig">
              清空参数
            </button>
          </div>
        </div>
        <div class="options-inputs">
          <div v-if="isParameterAvailable('include')" class="field">
            <label for="include">{{ isManagedSelected ? '保留名称包含' : 'Include' }} <FieldHelp title="名称筛选" :explanation="isManagedSelected ? '按原文查找节点名称，不使用正则。示例匹配名称中包含 Transit 的节点。' : '可使用正则匹配名称，竖线表示任意一项。示例匹配 JP 或 GB。'" :example="isManagedSelected ? 'Transit' : 'JP|GB'" /></label>
            <input
              id="include"
              v-model="moreConfig.include"
              :disabled="!isParameterAvailable('include')"
              :placeholder="isManagedSelected ? '输入名称关键词（按原文匹配）' : '仅保留匹配节点'"
            />
          </div>
          <div v-if="isParameterAvailable('exclude')" class="field">
            <label for="exclude">{{ isManagedSelected ? '排除名称包含' : 'Exclude' }} <FieldHelp title="名称筛选" :explanation="isManagedSelected ? '按原文查找节点名称，不使用正则。示例匹配名称中包含 Transit 的节点。' : '可使用正则匹配名称，竖线表示任意一项。示例匹配 JP 或 GB。'" :example="isManagedSelected ? 'Transit' : 'JP|GB'" /></label>
            <input
              id="exclude"
              v-model="moreConfig.exclude"
              :disabled="!isParameterAvailable('exclude')"
              :placeholder="isManagedSelected ? '输入名称关键词（按原文匹配）' : '排除匹配节点'"
            />
          </div>
          <div v-if="isParameterAvailable('group')" class="field">
            <label for="group">节点分组名</label>
            <input
              id="group"
              v-model="moreConfig.group"
              :disabled="!isParameterAvailable('group')"
              placeholder="覆盖直接节点的分组名"
            />
          </div>
          <div v-if="isParameterAvailable('filename')" class="field">
            <label for="filename">下载文件名</label>
            <input
              id="filename"
              v-model="moreConfig.filename"
              :disabled="!isParameterAvailable('filename')"
              placeholder="例如 profile.yaml"
            />
          </div>
          <div v-if="isParameterAvailable('interval')" class="field">
            <label for="interval">更新间隔</label>
            <input
              id="interval"
              v-model="moreConfig.interval"
              :disabled="!isParameterAvailable('interval')"
              type="number"
              min="0"
              placeholder="秒"
            />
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

      <div v-if="isManagedSelected && isParameterAvailable('rename_rule')" class="options-section">
        <h3 class="subheading">节点命名</h3>
        <label v-if="renamePresetOptions.length" class="preset-field"
          >使用方案<select v-model="hostedRenamePreset" @change="selectRenamePreset">
            <option value="none">不改名（保留原名）</option>
            <option value="">自定义</option>
            <option
              v-for="preset in renamePresetOptions"
              :key="preset.id"
              :value="`${preset.id}@${preset.version}`"
            >
              {{ preset.title }}{{ preset.is_default ? '（默认）' : '' }}
            </option>
          </select></label
        ><RenameEditor
          @update:model-value="
            renameTouched = true;
            hostedRenamePreset = '';
          "
          v-model="hostedRenameRule"
          :local-names="localRenameNames"
        /><button class="btn preview-current" type="button" :disabled="batchPending" @click="previewBatch">
          {{ batchPending ? '正在读取本次节点' : '预览本次节点名称' }}
        </button>
        <p v-if="batchError" role="alert">{{ batchError }}</p>
        <p v-if="batchStale" role="status">来源或设置已变更，预览已过期。</p>
        <template v-if="batchRows.length"
          ><p>{{ batchSummary?.text || `最终名称 · 共 ${batchRows.length} 个` }} · 预览时间 {{ batchTime }}</p>
          <details v-if="batchSummary?.reasons.length">
            <summary>查看跳过原因</summary>
            <ul>
              <li v-for="[reason, count] in batchSummary.reasons" :key="reason">{{ reason }}：{{ count }} 个</li>
            </ul>
          </details>
          <ul class="batch-results">
            <li v-for="(row, index) in batchRows.slice((batchPage - 1) * 20, batchPage * 20)" :key="index">
              <span>{{ row.before }}</span> → <strong>{{ row.after }}</strong><small
                v-if="row.warnings?.length"
                >{{ row.warnings.join('；') }}</small
              >
            </li>
          </ul>
          <div class="rules-toolbar">
            <button type="button" class="btn btn-quiet" :disabled="batchPage === 1" @click="batchPage--">
              上一页</button
            ><span>{{ batchPage }} / {{ Math.ceil(batchRows.length / 20) }} 页</span
            ><button
              type="button"
              class="btn btn-quiet"
              :disabled="batchPage * 20 >= batchRows.length"
              @click="batchPage++"
            >
              下一页
            </button>
          </div></template
        >
      </div>
      <div
        v-if="!isManagedSelected || (isParameterAvailable('rename') && !isParameterAvailable('rename_rule'))"
        class="options-section"
      >
        <div class="options-heading">
          <h3>{{ isManagedSelected ? '节点名称替换' : '节点重命名与自定义配置' }}</h3>
          <span v-if="!isSubConverterExtended">自定义分组和规则会编码为 URL-safe Base64</span>
          <span v-else-if="!isManagedSelected">OmniSub 使用远程配置提供自定义分组和规则</span>
        </div>
        <div class="advanced-inputs">
          <div class="field">
            <label for="rename">{{ isManagedSelected ? '名称原文替换' : '节点重命名规则' }} <FieldHelp title="名称替换" :explanation="isManagedSelected ? '输入原文@新文字，仅替换一条文字。示例将 Transit 改为 Standard。' : '输入正则@替换文字，多条规则用反引号分隔。括号内容可用 $1、$2 引用。'" :example="isManagedSelected ? 'Transit@Standard' : '^([A-Z]{2})-([0-9]+)@$1 $2'" /></label>
            <textarea
              id="rename"
              v-model="moreConfig.rename"
              :disabled="!isParameterAvailable('rename')"
              rows="2"
              :placeholder="
                isManagedSelected ? '原文@新名称（仅一条原文替换）' : '正则@替换，多个规则使用 ` 分隔'
              "
            ></textarea>
          </div>
          <div v-if="!isSubConverterExtended" class="field">
            <label for="groups">自定义代理组</label>
            <textarea
              id="groups"
              v-model="moreConfig.groups"
              :disabled="!isParameterAvailable('groups')"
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
              v-model="moreConfig.ruleset"
              :disabled="!isParameterAvailable('ruleset')"
              rows="2"
              placeholder="ruleset=...，多个项目使用 @ 分隔"
            ></textarea>
          </div>
        </div>
      </div>

      <div class="options-section">
        <div class="options-heading">
          <h3>节点与连接</h3>
          <span>{{ isManagedSelected ? '仅显示此客户端支持的选项' : '' }}</span>
        </div>

        <p v-if="isManagedSelected && moreConfig.emoji" class="field-hint">
          要分别控制添加和移除 Emoji，请将 Emoji 设为「使用默认值」。
        </p>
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
                <option value="">使用默认值</option>
                <option value="true">开启</option>
                <option value="false">关闭</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </section>

    <details class="backend-settings">
      <summary>后端服务{{ isManagedSelected ? '' : ' · 自定义' }}</summary>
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
      <div
        v-if="api || isManagedSelected"
        class="backend-status"
        :class="`is-${backendProbe.state}`"
        role="status"
        aria-live="polite"
      >
        <span class="backend-status-dot" aria-hidden="true"></span>
        <span>{{ backendProbeText }}</span>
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
        <span class="field-hint">点击页面其他位置时会检测后端。</span>
      </div>
    </details>

    <div v-if="suppressedOptionCount" class="capability-notice compact-notice">
      已暂存 {{ suppressedOptionCount }} 项当前后端或目标不支持的参数；生成链接时不会发送。
      <button type="button" class="btn btn-quiet" @click="clearUnavailableOptions">清除不适用参数</button>
    </div>

    <p v-if="isManagedSelected && backendProbe.state === 'unreachable'" class="form-message" role="status">
      本站订阅服务暂不可用，请稍后刷新重试。
    </p>
    <div class="submit-actions">
      <button
        v-if="isSubConverterExtended"
        class="btn btn-quiet"
        type="button"
        :disabled="
          diagnostics.loading || hostedPending || (isManagedSelected && backendProbe.state !== 'online')
        "
        @click="runDiagnostics"
      >
        {{ diagnostics.loading ? '正在检查…' : '检查订阅' }}
      </button>
      <button
        class="btn btn-primary"
        type="submit"
        :disabled="hostedPending || (isManagedSelected && backendProbe.state !== 'online')"
      >
        {{ hostedPending ? '正在生成…' : '生成订阅' }}
      </button>
    </div>
    <section v-if="result.subUrl" class="generated-result" aria-live="polite">
      <label for="result-url">订阅链接</label>
      <div class="result-actions">
        <input id="result-url" v-model.trim="result.subUrl" readonly /><button
          class="btn btn-primary"
          type="button"
          @click="toCopy(result.subUrl, '订阅链接')"
        >
          复制</button
        ><a class="btn btn-quiet" :href="hostedViewUrl ? hostedViewUrl + '?download=1' : result.subUrl" download>下载</a>
        <a v-if="hostedViewUrl" class="btn btn-quiet" :href="hostedViewUrl" target="_blank" rel="noopener noreferrer">查看内容</a>
      </div>
      <p v-if="generatedOutput" role="status">{{ generatedOutput }}</p>
      <p v-if="generatedSummary" role="status">{{ generatedSummary.text }}</p>
      <details v-if="generatedSummary?.reasons.length">
        <summary>查看跳过原因</summary>
        <ul>
          <li v-for="[reason, count] in generatedSummary.reasons" :key="reason">{{ reason }}：{{ count }} 个</li>
        </ul>
      </details>
      <p class="field-hint">持有链接的人可以获取配置，请妥善保管。</p>
    </section>

    <section
      v-if="diagnostics.payload || diagnostics.error"
      class="diagnostic-panel reveal-block"
      aria-live="polite"
    >
      <h3>检查结果</h3>
      <p v-if="diagnostics.error" class="diagnostic-error">{{ diagnostics.error }}</p>
      <template v-else>
        <p>{{ diagnosticSummary }}</p>
        <details v-if="diagnosticSkipSummary?.reasons.length">
          <summary>查看跳过原因</summary>
          <ul>
            <li v-for="[reason, count] in diagnosticSkipSummary.reasons" :key="reason">{{ reason }}：{{ count }} 个</li>
          </ul>
        </details>
        <details>
          <summary>查看检查详情</summary>
          <section v-for="group in diagnosticGroups" :key="group.title" class="diagnostic-group">
            <h4>{{ group.title }}</h4>
            <dl>
              <div v-for="[label, value] in group.rows" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
            </dl>
          </section>
          <p class="diagnostic-note">仅展示本次检查返回的结果；节点数不代表延迟或连通性测试。检查不会生成更新链接。</p>
        </details>
      </template>
    </section>

    <div v-if="!isManagedSelected && isShortUrlEnabled && result.subUrl" class="result-group short-result">
      <div class="result-copy">
        <label for="short-url">短链接</label>
        <input id="short-url" v-model.trim="result.shortUrl" readonly placeholder="生成便于分享的短链接" />
      </div>
      <button v-if="result.shortUrl" type="button" class="btn" @click="toCopy(result.shortUrl, '短链接')">
        复制短链
      </button>
      <button
        class="btn btn-quiet short-url-btn"
        type="button"
        :disabled="isShortUrlLoading || hostedPending || (isManagedSelected && backendProbe.state !== 'online')"
        @click="getShortUrl"
      >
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
import { diagnosticDetails, diagnosticSummary, hostedContentUrl, outputDescription } from '@/converter/diagnostics.js';
import { skipSummary } from '@/converter/skip-summary.js';
import { previewSources, snapshotIsFresh } from '@/converter/batch-preview.js';
import { templateChoices, templateDisplayChoices, withTemplatePin } from '@/converter/rules.js';
import { localNodeNames } from '@/converter/rename-preview.js';
import FieldHelp from '@/components/FieldHelp.vue';
import RenameEditor from '@/components/RenameEditor.vue';
import {
  MANAGED_REQUEST_TIMEOUT,
  buildHostedRequest,
  createManagedLink,
  diagnoseManaged,
  hostedSupportsNodeList,
  hostedParameterAvailable,
  normalizeManagedCapabilities,
} from '@/converter/managed.js';
import { getSubLink, normalizeApiBaseUrl, normalizeRemoteConfigUrl, toStandardBase64 } from './index.js';
import showNotification from '@/components/notification';
import { getRuntimeConfig } from '@/config/runtime.js';
import {
  BACKEND_TYPES,
  normalizeBackendType,
  parseBackendIdentity,
  resolveBackendType,
} from '@/converter/backend.js';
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
  components: { FieldHelp, RenameEditor },
  data() {
    const runtimeConfig = getRuntimeConfig();
    return {
      placeholder: '粘贴订阅地址、节点链接或节点 YAML',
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
      hostedOutputMode: 'config',
      generatedOutput: '',
      templatePin: '',
      routeUnlockSelected: false,
      hostedRenameRule: null,
      publicRuleText: '',
      publicRuleBody: null,
      publicRuleTitle: '',
      publicRuleNote: '',
      publicRules: [],
      templateTouched: false,
      renameTouched: false,
      hostedRenamePreset: '',
      batchRows: [],
      batchSummary: null,
      generatedSummary: null,
      batchPending: false,
      batchRequestController: null,
      batchError: '',
      batchStale: false,
      batchSnapshot: null,
      batchExpiresAt: null,
      batchTime: '',
      batchGeneration: 0,
      batchPage: 1,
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
    sourceText: {
      get() {
        return this.isManagedSelected ? this.urls || serializePlainSourceItems(this.sourceItems) : this.urls;
      },
      set(value) {
        this.urls = value;
        this.sourceItems = parseSourceItems(value);
        this.batchSnapshot = null;
        this.clearGeneratedResults();
      },
    },
    hasHostedBackend() {
      return this.runtimeConfig.mode !== 'direct';
    },
    isManagedSelected() {
      return this.hasHostedBackend && this.backendSelection === 'managed';
    },
    isShortUrlEnabled() {
      return this.isManagedSelected || this.runtimeConfig.enableShortUrl;
    },
    activeOptionCount() {
      return this.isManagedSelected
        ? Object.entries(this.moreConfig).filter(
            ([key, value]) => this.isParameterAvailable(key) && value !== '',
          ).length + (this.hostedRenameRule ? 1 : 0)
        : countActiveOptions(this.moreConfig, this.backendType, this.target);
    },
    suppressedOptionCount() {
      return this.isManagedSelected
        ? Object.entries(this.moreConfig).filter(
            ([key, value]) => !this.isParameterAvailable(key) && value !== '',
          ).length
        : countSuppressedOptions(this.moreConfig, this.backendType, this.target);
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
      const options = getTargetOptions(
        this.backendType,
        this.isManagedSelected
          ? parseBackendIdentity('OmniSub ' + (this.hostedCapabilities?.version || 'v1.12.1') + ' backend')
          : this.backendIdentity,
      );
      return this.isManagedSelected
        ? options.map((option) => ({
            ...option,
            disabled: !this.hostedCapabilities?.targets.includes(option.value),
          }))
        : options;
    },
    availableBooleanParameters() {
      return availableBooleanParameters(
        this.backendType,
        this.target,
        this.isManagedSelected ? (key) => key !== 'list' && this.isParameterAvailable(key) : undefined,
      );
    },
    localRenameNames() {
      return localNodeNames(this.sourceItems.map((x) => x.url).join('\n'));
    },
    renamePresetOptions() {
      return this.publicRules.filter(row => row.kind === 'rename' && (!row.targets || row.targets.includes(String(this.target).split('&')[0])));
    },
    hostedYamlOutput() { return hostedSupportsNodeList(String(this.target).split('&')[0]); },
    hostedTemplateDisplayOptions() {
      const base = String(this.target).split('&')[0];
      return templateDisplayChoices(this.hostedCapabilities?.templates, this.publicRules, this.target);
    },
    selectedTemplateRouteUnlock() {
      return this.hostedTemplateOptions.some(row => row.id === this.hostedTemplate && row.site_profile === true && !row.locked && row.route_unlock === true);
    },
    selectedTemplateNeedsPin() {
      return this.selectedTemplateLocked || (this.selectedTemplateRouteUnlock && this.routeUnlockSelected);
    },
    selectedTemplateLocked() {
      return this.hostedTemplateOptions.some(row => row.id === this.hostedTemplate && row.locked);
    },
    hostedTemplateOptions() {
      const base = String(this.target).split('&')[0];
      return templateChoices(this.hostedCapabilities?.templates, this.publicRules, base);
    },
    targetLabel() {
      return this.targetOptions.find((option) => option.value === this.target)?.text || this.target;
    },
    backendProbeText() {
      if (this.isManagedSelected) {
        if (this.backendProbe.state === 'checking') return '正在检查本站 OmniSub 能力';
        if (this.backendProbe.state === 'online')
          return '在线 · 本站后端';
        return '无法确认本站后端能力，请刷新页面重试';
      }
      if (this.backendProbe.state === 'checking') {
        return '正在探测后端';
      }
      if (this.backendProbe.state === 'online') {
        if (this.backendProbe.type === BACKEND_TYPES.SUBCONVERTER_EXTENDED) {
          return '在线 · 已启用专用适配';
        }
        if (this.backendProbe.type === BACKEND_TYPES.LEGACY) {
          return '在线 · 传统后端';
        }
        return '在线 · 后端类型未确认';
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
    hostedViewUrl() {
      return this.isManagedSelected ? hostedContentUrl(this.result.subUrl, window.location.origin) : '';
    },
    diagnosticSkipSummary() {
      return this.isManagedSelected ? skipSummary(this.diagnostics.payload) : null;
    },
    diagnosticSummary() {
      return diagnosticSummary(this.diagnostics.payload, this.isManagedSelected);
    },
    diagnosticGroups() {
      return diagnosticDetails(this.diagnostics.payload, this.isManagedSelected, this.target);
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
  activated() {
    if (this.isManagedSelected) this.refreshPublicRules();
  },
  deactivated() {
    this.templatePin = '';
    this.routeUnlockSelected = false;
  },
  beforeUnmount() {
    this.templatePin = '';
    this.routeUnlockSelected = false;
    this.backendProbeRequestId += 1;
    this.cancelBackendProbe();
    this.hostedRequestController?.abort();
    this.hostedRequestId += 1;
  },
  watch: {
    routeUnlockSelected() {
      this.templatePin = '';
      this.clearGeneratedResults();
    },
    selectedTemplateRouteUnlock(value) {
      if (!value) this.routeUnlockSelected = false;
    },
    templatePin() {
      this.clearGeneratedResults();
    },
    remoteConfig() {
      this.clearGeneratedResults();
    },
    hostedRenameRule: {
      deep: true,
      handler() {
        this.moreConfig.rename = '';
        this.clearGeneratedResults();
      },
    },
    hostedOutputMode() {
      this.templatePin = '';
      this.routeUnlockSelected = false;
      this.clearGeneratedResults();
    },
    hostedTemplate() {
      this.templatePin = '';
      this.routeUnlockSelected = false;
      this.clearGeneratedResults();
    },
    hostedTemplateOptions(options) {
      this.reconcileRuleChoices();
    },
    moreConfig: {
      deep: true,
      handler() {
        this.clearGeneratedResults();
      },
    },
    'moreConfig.emoji'(value) {
      if (value) {
        this.moreConfig.add_emoji = '';
        this.moreConfig.remove_emoji = '';
      }
    },
    api: {
      flush: 'sync',
      handler() {
        this.resetBackendProbe();
      },
    },
    target(value) {
      this.templatePin = '';
      this.routeUnlockSelected = false;
      if (this.isManagedSelected) {
        this.hostedOutputMode = 'config';
        this.clearUnavailableOptions();
        this.reconcileRuleChoices();
      }
      this.lastTargetByBackend[this.backendType] = value;
      this.clearGeneratedResults();
      this.clearFormMessage();
    },
    sourceItems: {
      deep: true,
      handler() {
        this.batchSnapshot = null;
        this.clearGeneratedResults();
        if (this.isSubConverterExtended && !this.isManagedSelected) {
          this.urls = serializePlainSourceItems(this.sourceItems);
        }
      },
    },
  },
  methods: {
    refreshPublicRules() {
      return fetch('/api/rules', { credentials: 'same-origin', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((data) => {
          this.publicRules = data.items || [];
          this.reconcileRuleChoices();
        })
        .catch(() => {});
    },
    viewPublicRule() {
      const id = this.hostedTemplate.split('@')[0];
      const row = this.publicRules.find((x) => x.id === id);
      this.publicRuleTitle = row?.title || '分流规则';
      this.publicRuleText = row?.locked ? '' : row?.site_profile
        ? (row.display_rules || []).filter((rule) => typeof rule === 'string').join('\n')
        : row?.template_yaml || '';
      this.publicRuleBody = !row?.locked && row?.body?.rules ? row.body : null;
      this.publicRuleNote = row?.locked ? '受限模板，规则详情不公开。使用前请输入六位数字密码。' : row?.template_yaml_note || '';
      this.$refs.publicRuleDialog.showModal();
    },
    reconcileRuleChoices() {
      const options = this.hostedTemplateOptions;
      if (options.length) {
        const exists = options.some((x) => x.id === this.hostedTemplate);
        if (!exists) this.templateTouched = false;
        if (!this.templateTouched)
          this.hostedTemplate =
            options.find((x) => x.is_default)?.id ||
            options.find((x) => x.id === 'default')?.id ||
            options[0].id;
      }
      const presets = this.publicRules.filter(
        (x) => x.kind === 'rename' && (!x.targets || x.targets.includes(String(this.target).split('&')[0])),
      );
      if (this.hostedRenamePreset && this.hostedRenamePreset !== 'none' && !presets.some((x) => `${x.id}@${x.version}` === this.hostedRenamePreset)) {
        this.hostedRenamePreset = '';
        this.hostedRenameRule = null;
        this.renameTouched = false;
      }
      if (!this.renameTouched && this.isParameterAvailable('rename_rule')) {
        const preset = presets.find((x) => x.is_default);
        if (preset) {
          this.hostedRenamePreset = `${preset.id}@${preset.version}`;
          this.hostedRenameRule = JSON.parse(JSON.stringify(preset.body));
        }
      }
    },
    selectRenamePreset() {
      this.renameTouched = true;
      const preset = this.publicRules.find((x) => `${x.id}@${x.version}` === this.hostedRenamePreset);
      this.hostedRenameRule = preset ? JSON.parse(JSON.stringify(preset.body)) : null;
    },
    async previewBatch() {
      if (this.batchPending) return;
      const controller = new AbortController();
      this.batchRequestController = controller;
      const timeout = window.setTimeout(() => controller.abort(), MANAGED_REQUEST_TIMEOUT);
      const generation = ++this.batchGeneration;
      this.batchPending = true;
      this.batchError = '';
      try {
        const data = await previewSources(this.hostedRecipe(), {
          signal: controller.signal,
          snapshot: this.batchSnapshot,
          expiresAt: this.batchExpiresAt,
          isCurrent: () => generation === this.batchGeneration,
          onSnapshotExpired: () => {
            this.batchSnapshot = null;
            this.batchExpiresAt = null;
            this.batchStale = this.batchRows.length > 0;
          },
        });
        if (generation !== this.batchGeneration || !data) return;
        this.batchRows = data.rows || [];
        this.batchSummary = skipSummary(data);
        this.batchPage = 1;
        this.batchSnapshot = data.snapshot;
        this.batchExpiresAt = data.expires_at;
        this.batchStale = false;
        this.batchTime = new Date().toLocaleTimeString();
      } catch (e) {
        if (generation === this.batchGeneration)
          this.batchError = e.name === 'AbortError' ? '本站请求超时，请重试。' : e.message;
      } finally {
        window.clearTimeout(timeout);
        if (generation === this.batchGeneration) {
          this.batchPending = false;
          this.batchRequestController = null;
        }
      }
    },
    clearUnavailableOptions() {
      for (const key of Object.keys(this.moreConfig)) {
        if (!this.isParameterAvailable(key)) this.moreConfig[key] = '';
      }
      this.clearGeneratedResults();
    },
    hasSourceModifiers(item) {
      return ['tag', 'provider', 'interval', 'proxyDirect'].some((key) => String(item?.[key] || '').trim());
    },
    clearSourceModifiers(item) {
      for (const key of ['tag', 'provider', 'interval', 'proxyDirect']) item[key] = '';
      this.clearGeneratedResults();
    },
    async probeHostedBackend() {
      this.cancelBackendProbe();
      const requestId = ++this.backendProbeRequestId;
      const controller = new AbortController();
      this.backendProbeController = controller;
      this.backendProbe = {
        state: 'checking',
        version: '',
        type: BACKEND_TYPES.SUBCONVERTER_EXTENDED,
        warning: '',
      };
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      try {
        const response = await fetch('/healthz?capabilities=1', {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'error',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const capabilities = normalizeManagedCapabilities(await response.json());
        if (requestId !== this.backendProbeRequestId || !this.isManagedSelected) return;
        this.hostedCapabilities = capabilities;
        this.reconcileRuleChoices();
        this.backendProbe = {
          state: 'online',
          version: capabilities.version,
          type: BACKEND_TYPES.SUBCONVERTER_EXTENDED,
          warning: '',
        };
        if (!capabilities.targets.includes(this.target)) {
          this.target =
            capabilities.targets.find((target) =>
              this.targetOptions.some((option) => option.value === target),
            ) || 'clash';
        }
      } catch {
        if (requestId !== this.backendProbeRequestId || !this.isManagedSelected) return;
        this.hostedCapabilities = null;
        this.backendProbe = {
          state: 'unreachable',
          version: '',
          type: BACKEND_TYPES.SUBCONVERTER_EXTENDED,
          warning: '本站能力检查失败，请刷新重试。',
        };
      } finally {
        window.clearTimeout(timeout);
        if (this.backendProbeController === controller) this.backendProbeController = null;
      }
    },
    hostedRecipe() {
      if (this.sourceItems.some((item) => this.hasSourceModifiers(item))) {
        throw new TypeError('来源含本站暂不支持的前缀，请删除 tag:、provider: 等来源前缀后重试。');
      }
      const recipe = buildHostedRequest(
        serializePlainSourceItems(this.sourceItems),
        this.target,
        { ...this.moreConfig, list: this.hostedYamlOutput && this.hostedOutputMode === 'node_list' ? 'true' : 'false' },
        { ...this.hostedCapabilities, templates: this.hostedTemplateOptions },
        this.hostedTemplate,
        this.hostedRenameRule,
      );
      if (!this.templateTouched && !this.publicRules.length && recipe.template === 'default') delete recipe.template;
      const preset = this.publicRules.find((x) => `${x.id}@${x.version}` === this.hostedRenamePreset);
      if (preset && JSON.stringify(preset.body) === JSON.stringify(this.hostedRenameRule))
        recipe.rename_preset = this.hostedRenamePreset;
      if (snapshotIsFresh(this.batchSnapshot, this.batchExpiresAt) && !this.batchStale)
        recipe.snapshot = this.batchSnapshot;
      if (recipe.list) return recipe;
      return withTemplatePin(recipe, this.hostedTemplateOptions, this.templatePin, globalThis.location?.protocol, this.routeUnlockSelected);
    },
    generateHostedLink(copy = true) {
      return this.submitHosted('generate', copy);
    },
    runHostedDiagnostics() {
      return this.submitHosted('diagnose', false);
    },
    async submitHosted(action, copy) {
      this.clearFormMessage();
      if (action === 'generate') this.clearGeneratedResults(false);
      else this.diagnostics = { loading: false, payload: null, error: '' };
      let recipe;
      try {
        recipe = this.hostedRecipe();
      } catch (error) {
        this.setFormMessage(error.message, 'urls');
        return;
      }
      const requestId = ++this.hostedRequestId;
      const controller = new AbortController();
      this.hostedRequestController = controller;
      this.hostedPending = true;
      if (action === 'diagnose') this.diagnostics.loading = true;
      const timeout = window.setTimeout(() => controller.abort(), MANAGED_REQUEST_TIMEOUT);
      try {
        if (action === 'diagnose') {
          const payload = await diagnoseManaged(recipe, { signal: controller.signal });
          if (requestId === this.hostedRequestId) this.diagnostics = { loading: false, payload, error: '' };
        } else {
          const converted = await createManagedLink(recipe, { signal: controller.signal });
          if (requestId !== this.hostedRequestId) return;
          this.result.subUrl = converted.link;
          this.generatedSummary = skipSummary(converted, true);
          this.generatedOutput = outputDescription(converted);
          if (copy) await this.toCopy(converted.link, '订阅链接');
        }
      } catch (error) {
        if (requestId !== this.hostedRequestId) return;
        const message = error.name === 'AbortError' ? '本站请求超时，请重试。' : error.message;
        if (action === 'diagnose') this.diagnostics = { loading: false, payload: null, error: message };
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
      this.hostedRenamePreset = '';
      this.renameTouched = true;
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
      if (this.isManagedSelected) {
        const selected = this.hostedTemplateDisplayOptions.find(row => row.id === event.target.value);
        if (!selected) return;
        const base = String(this.target).split('&')[0];
        if (selected.targets && !selected.targets.includes(base)) {
          if (selected.targets.length !== 1 || !this.hostedCapabilities?.targets.includes(selected.targets[0])) {
            this.setFormMessage('此模板不适用于当前客户端，请先选择兼容的客户端。');
            return;
          }
          this.target = selected.targets[0];
        }
        this.templatePin = '';
        this.routeUnlockSelected = false;
        this.hostedOutputMode = 'config';
        this.templateTouched = true;
        this.hostedTemplate = event.target.value;
        this.clearGeneratedResults();
        return;
      }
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
      return (
        (this.isManagedSelected
          ? this.isYamlSource(item.url)
            ? 'YAML 节点配置'
            : item.url
          : serializeSourceItem(item, this.target)) || '填写来源后显示最终组合形式'
      );
    },
    syncSourceItemsFromUrls() {
      if (
        this.urls === serializePlainSourceItems(this.sourceItems) &&
        this.sourceItems.some((item) => this.hasSourceModifiers(item))
      )
        return;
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
      const imported =
        this.isManagedSelected && this.isYamlSource(this.sourceImportText)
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
    clearGeneratedResults(invalidatePreview = true) {
      if (invalidatePreview) {
        this.batchStale = this.batchRows.length > 0;
        this.batchSummary = null;
      }
      this.generatedSummary = null;
      this.generatedOutput = '';
      this.batchGeneration++;
      this.batchRequestController?.abort();
      this.batchRequestController = null;
      this.batchPending = false;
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
        if (!response.ok) throw new Error(`后端检查失败（HTTP ${response.status}）`);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('后端返回了无效的检查结果');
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
.field.route-unlock-field { grid-template-columns: minmax(0, 1fr); }
.route-unlock-option { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; white-space: nowrap; width: max-content; max-width: 100%; }
.route-unlock-option span { flex: 0 0 auto; }
.route-unlock-option input { flex: 0 0 auto; }
.converter-form .btn svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  flex: none;
}
.converter-form {
  display: grid;
  gap: 18px;
  color: var(--text);
  max-width: 900px;
  margin: 0 auto;
}
.field {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  align-items: start;
  gap: 8px 16px;
  min-width: 0;
}
.field > label {
  padding-top: 10px;
  font-size: 14px;
  font-weight: 600;
}
.field > input,
.field > textarea,
.field > .select-wrap {
  grid-column: 2;
  min-width: 0;
}
.field > .field-hint {
  grid-column: 2;
}
.field-grid {
  display: grid;
  gap: 16px;
}
.main-source textarea {
  min-height: 132px;
  resize: vertical;
}
.field-hint {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
.select-wrap {
  min-width: 0;
}
.remote-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}
.remote-row > .field {
  grid-column: 1/-1;
}
.rules-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-left: 136px;
}
.parameter-button {
  justify-self: end;
}
.parameter-button svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
}
.options-panel {
  display: grid;
  gap: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}
.options-section {
  display: grid;
  gap: 14px;
  min-width: 0;
}
.options-section + .options-section {
  padding-top: 18px;
  border-top: 1px solid var(--line);
}
.options-heading,
.options-heading-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
}
.options-heading h3 {
  font-size: 14px;
  margin: 0;
}
.options-heading span {
  font-size: 12px;
  color: var(--muted);
}
.options-inputs,
.advanced-inputs {
  display: grid;
  gap: 12px;
}
.toggle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.toggle-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
}
.toggle-field.is-disabled {
  opacity: 0.5;
}
.backend-settings {
  border-top: 1px solid var(--line);
  padding-top: 14px;
  font-size: 13px;
}
.backend-settings summary {
  cursor: pointer;
  color: var(--muted);
  margin-bottom: 12px;
}
.backend-settings > .field {
  margin-top: 14px;
}
.backend-status {
  font-size: 12px;
  color: var(--muted);
  margin: 10px 0 0 136px;
}
.backend-warning,
.capability-notice,
.form-message {
  padding: 10px 12px;
  background: var(--surface-alt);
  border-radius: var(--radius);
  font-size: 13px;
  line-height: 1.6;
}
.form-message,
.diagnostic-error {
  color: var(--danger);
}
.submit-actions {
  display: flex;
  gap: 10px;
  margin-left: 136px;
  justify-content: flex-end;
}
.submit-actions > button { min-width: 0; }
.generated-result {
  padding-top: 18px;
  border-top: 1px solid var(--line);
}
.generated-result > label {
  font-size: 14px;
  font-weight: 600;
}
.result-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
}
.result-actions input {
  flex: 1;
  min-width: 0;
}
.generated-result p {
  margin-bottom: 0;
}
.diagnostic-panel {
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.diagnostic-panel h3 {
  font-size: 15px;
}
.diagnostic-group h4 { font-size: 13px; margin: 16px 0 8px; }
.diagnostic-group dl { margin: 0; }
.diagnostic-group dl > div { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.diagnostic-group dt, .diagnostic-group dd { margin: 0; overflow-wrap: anywhere; }
.diagnostic-group dd { text-align: right; }
.diagnostic-note { font-size: 12px; color: var(--muted); }
.diagnostic-panel pre,
.public-rule-dialog pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 1.6;
  max-height: 60vh;
  overflow: auto;
}
.diagnostic-panel summary {
  cursor: pointer;
  font-size: 13px;
}
.source-editor,
.source-items,
.source-item,
.source-import {
  display: grid;
  gap: 14px;
}
.source-item {
  padding: 14px 0;
  border-top: 1px solid var(--line);
}
.source-item-heading,
.source-heading-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}
.source-parameter-grid {
  display: grid;
  gap: 10px;
}
.result-group {
  display: flex;
  gap: 12px;
  align-items: end;
}
.result-copy {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 7px;
}
.short-result {
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.public-rule-dialog {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  width: min(760px, 90vw);
  max-height: 85vh;
  overflow: auto;
}
.public-rule-dialog::backdrop {
  background: #0007;
}
.public-rules-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  text-align: left;
}
.public-rules-table td,
.public-rules-table th {
  padding: 10px;
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.batch-results {
  list-style: none;
  padding: 0;
  max-height: 320px;
  overflow: auto;
  font-size: 13px;
}
.batch-results li {
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.batch-results small {
  display: block;
  color: var(--muted);
}
@media (max-width: 680px) {
  .converter-form {
    gap: 16px;
  }
  .field {
    grid-template-columns: 1fr;
    gap: 7px;
  }
  .field > label {
    padding-top: 0;
  }
  .field > input,
  .field > textarea,
  .field > .select-wrap,
  .field > .field-hint {
    grid-column: 1;
  }
  .rules-toolbar,
  .submit-actions,
  .backend-status {
    margin-left: 0;
  }
  .toggle-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .result-actions {
    flex-wrap: wrap;
  }
  .result-actions input {
    flex-basis: 100%;
  }
  .remote-row {
    grid-template-columns: 1fr auto;
  }
  .source-editor-heading {
    flex-wrap: wrap;
  }
  .result-group {
    flex-wrap: wrap;
  }
  .result-copy {
    flex-basis: 100%;
  }
}
.subheading {
  margin: 0;
  font-size: 15px;
}
.preset-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}
.preview-current {
  justify-self: start;
}
.public-rule-dialog {
  padding: 20px;
}
.public-rule-dialog h2 {
  margin: 0 0 12px;
  font-size: 19px;
}
.public-rule-dialog .btn {
  margin-top: 12px;
}
.generated-result {
  overflow-wrap: anywhere;
}
.remote-row .parameter-button {
  grid-column: 2;
}
.remote-row .rules-toolbar {
  grid-column: 1;
}
.options-section .rules-toolbar {
  margin-left: 0;
}
</style>
