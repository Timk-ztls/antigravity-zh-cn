// ==UserScript==
// @name         Google Antigravity 网页版汉化包
// @namespace    https://antigravity.google.com/
// @version      1.3.1
// @description  Google Antigravity 网页版 (含跨域主界面 iframe 与本地 --hub) 简体中文汉化，内置防误伤护栏（不翻译对话正文、代码块、终端与文件路径），支持增量扫描、浮层零闪烁直译、词库热更新（不升脚本版本）、一键中英切换、Alt+Shift+C 跨框架未汉化词条采集与 GitHub 自动更新。
// @author       Timk-ztls
// @license      MIT
// @homepageURL  https://github.com/Timk-ztls/antigravity-zh-cn
// @supportURL   https://github.com/Timk-ztls/antigravity-zh-cn/issues
// @updateURL    https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.meta.js
// @downloadURL  https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.user.js
// @icon         https://www.google.com/s2/favicons?sz=64&domain=antigravity.google.com
// @match        https://antigravity.google.com/*
// @match        https://antigravity.google/*
// @match        https://antigravity.static.usercontent.goog/web/*
// @match        http://localhost:4400/*
// @match        http://127.0.0.1:4400/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// @connect      cdn.jsdelivr.net
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_ENABLED_KEY = 'enabled';
  const STORAGE_KEY_DICT_CACHE = 'agy_zh_cn_dict_cache_v1';
  const DICT_CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 分钟静默检查一次
  const DICT_URLS = [
    {
      label: 'GitHub Raw',
      url: 'https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/dict/zh-CN.json',
    },
    {
      label: 'jsDelivr',
      url: 'https://cdn.jsdelivr.net/gh/Timk-ztls/antigravity-zh-cn@main/dict/zh-CN.json',
    },
  ];

  const IS_TOP = (function () {
    try {
      return window.self === window.top;
    } catch (_) {
      return false;
    }
  })();

  const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label'];

  // 对话正文、代码、终端、日志与文件展示容器：其内部文本与属性均不参与翻译
  const PROTECTED_CONTAINER_SELECTOR = [
    'code',
    'pre',
    'kbd',
    'samp',
    'var',
    'svg',
    'math',
    'canvas',
    'mat-icon',
    '[translate="no"]',
    '.xterm',
    '.monaco-editor',
    '.cm-editor',
    '.prism-code',
    '[data-testid="planner-response-text"]',
    '[data-testid="progress-update-response-text"]',
    '[data-testid="planner-response-debug-error"]',
    '[data-testid="user-message-content"]',
    '[data-testid="side-question-followup-user"]',
    '[data-testid="live-transcript-pane"]',
    '[data-testid="live-user-turn"]',
    '[data-testid="artifact-view"] .md-table-bleed',
    '[data-testid="artifact-pdf-view"]',
    '[data-testid="csv-file-viewer"]',
    '[data-testid="image-file-viewer"]',
    '[data-testid="sidecar-logs-content"]',
    '[data-testid="setup-script-output"]',
    '[data-testid="background-task-command"]',
    '[data-testid="terminal-surface"]',
    '[data-testid="terminal-tab-surface"]',
    '[data-testid="standalone-terminal-view"]',
    '[data-testid="bottom-terminal-panel-active-shell"]',
    '[data-testid="code-gutter"]',
    '[data-testid="code-gutter-diff"]',
    '[data-testid="file-title-name"]',
    '[data-testid="browser-url-display"]',
    '[data-testid="vcs-commit-message"]',
    '[data-testid="automation-instructions-markdown"]',
    '[data-testid="automation-instructions-text"]'
  ].join(',');

  // 文本节点额外保护：输入框、图标字体连字(.google-symbols 等)、脚本样式
  const TEXT_PROTECTED_SELECTOR = [
    PROTECTED_CONTAINER_SELECTOR,
    'script',
    'style',
    'noscript',
    'textarea',
    'input',
    '[contenteditable="true"]',
    '[contenteditable=""]',
    '[role="textbox"]',
    '.notranslate',
    '.google-symbols',
    '.material-icons',
    '.material-symbols-outlined',
    '.material-symbols-rounded',
    '.material-symbols-sharp'
  ].join(',');

  // 图标字体元素自身属性保护（允许翻译拥有图标子节点的 button / a 属性）
  const ATTR_SELF_PROTECTED_SELECTOR = [
    'script',
    'style',
    'noscript',
    'svg',
    'mat-icon',
    '.notranslate',
    '.google-symbols',
    '.material-icons',
    '.material-symbols-outlined',
    '.material-symbols-rounded',
    '.material-symbols-sharp'
  ].join(',');

  // 仅用于剪枝的纯非 UI 文本容器（不含 INPUT/TEXTAREA/SELECT/OPTION，以保留属性与下拉项翻译）
  const SKIP_SUBTREE_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'SVG',
    'MATH',
    'CANVAS',
    'MAT-ICON',
    'CODE',
    'PRE',
    'KBD',
    'SAMP',
    'VAR'
  ]);
  const FAST_SKIP_SELECTOR = PROTECTED_CONTAINER_SELECTOR + ',#agy-zh-toast';
  const OVERLAY_SELECTOR = '[role="menu"],[role="dialog"],[role="listbox"],[role="tooltip"],[data-base-ui-portal]';

  // ==================== 内置精简兜底词典 ====================
  // 完整词库独立托管于 dict/zh-CN.json，日常补词条无需递增脚本 @version
  const CORE_FALLBACK_DICT = {
    updatedAt: 'builtin-core',
    exact: {
      'Skip to main content': '跳转到主内容',
      'Download Desktop App': '下载桌面客户端',
      'Install as App': '安装为桌面应用',
      'Send feedback': '发送反馈',
      'Antigravity Remote Control': 'Antigravity 远程控制',
      'Sidebar': '侧边栏',
      'Toggle Sidebar': '切换侧边栏',
      'Toggle sidebar': '切换侧边栏',
      'Close Sidebar': '关闭侧边栏',
      'Customize Sidebar': '自定义侧边栏',
      'Customize Sections': '自定义分区',
      'New Conversation': '新建对话',
      'New conversation': '新建对话',
      'New Conversation in Project': '在项目中新建对话',
      'Projects': '项目',
      'Project': '项目',
      'Create New Project': '创建新项目',
      'Create Project': '创建项目',
      'New Project': '新建项目',
      'No Project': '无项目',
      'Not in Project': '未归属项目',
      'All Workspaces': '全部工作区',
      'CLI Project': 'CLI 项目',
      'Settings': '设置',
      'General': '常规',
      'Appearance': '外观',
      'Permissions': '权限',
      'Shortcuts': '快捷键',
      'Models': '模型',
      'Plugins': '插件',
      'Skills': '技能',
      'Automations': '自动化',
      'Conversations': '对话',
      'Archived': '已归档',
      'Pinned': '已置顶',
      'Recent': '最近',
      'Search': '搜索',
      'Cancel': '取消',
      'Confirm': '确认',
      'Save': '保存',
      'Saved': '已保存',
      'Delete': '删除',
      'Edit': '编辑',
      'Close': '关闭',
      'Open': '打开',
      'Retry': '重试',
      'Copy': '复制',
      'Copied': '已复制',
      'Done': '完成',
      'Loading...': '加载中...',
      'Refresh': '刷新',
      'Send': '发送',
      'Stop': '停止',
      'Proceed': '继续',
      'Allow': '允许',
      'Deny': '拒绝',
      'Ask': '询问',
      'Always allow': '始终允许',
      'This Computer': '此电脑',
      'This computer': '此电脑',
      'Remote': '远程',
      'Switch to This Computer': '切换到本机',
      'Add context': '添加上下文',
      'Add Context': '添加上下文',
      'Hide Seasonal Touches': '隐藏节日装饰',
      'Show Seasonal Touches': '显示节日装饰',
      'Seasonal Touches': '节日装饰',
      'Seasonal touches': '节日装饰',
      'Show More': '显示更多',
      'Show more': '显示更多',
      'Show Less': '收起',
      'Show less': '收起',
      'Voice Mode': '语音模式',
      'Start Voice mode': '开启语音模式',
      'Start Voice Mode': '开启语音模式',
      'Stop Voice mode': '停止语音模式',
      'Stop Voice Mode': '停止语音模式',
      'Exit Voice mode': '退出语音模式',
      'Exit Voice Mode': '退出语音模式',
      'The next evolution of Gemini models for efficient, fast tasks.': '新一代 Gemini 模型，专为高效、快速任务打造。',
      'Low': '低',
      'Medium': '中',
      'High': '高',
      'Extra High': '超高',
      'Default': '默认',
      'Minimal': '极简',
      'Orchestrator': '编排器',
      'Model': '模型',
      'Search settings': '搜索设置',
      'PREFERENCES': '偏好设置',
      'Keyboard Shortcuts': '键盘快捷键',
      'Yes': '是',
      'No': '否'
    },
    systemProjectLabels: ['No Project', 'Not in Project', 'All Workspaces', 'CLI Project']
  };

  // 运行时可变词库状态（由缓存或在线 dict/zh-CN.json 热替换）
  let EXACT_MAP = Object.assign(Object.create(null), CORE_FALLBACK_DICT.exact);
  let SYSTEM_PROJECT_LABELS = new Set(CORE_FALLBACK_DICT.systemProjectLabels);
  let DICT_REGEX_RULES = [];
  let lastAppliedRawText = '';
  let dictStats = {
    exactCount: Object.keys(EXACT_MAP).length,
    dictRegexCount: 0,
    updatedAt: CORE_FALLBACK_DICT.updatedAt,
    source: 'builtin'
  };

  function translateDuration(dur) {
    if (!dur) return dur;
    return String(dur)
      .replace(/(\d+)\s*d(?:ays?)?\b/gi, '$1 天')
      .replace(/(\d+)\s*h(?:ours?|rs?)?\b/gi, '$1 小时')
      .replace(/(\d+)\s*m(?:ins?|inutes?)?\b/gi, '$1 分钟')
      .replace(/(\d+)\s*s(?:ecs?|econds?)?\b/gi, '$1 秒')
      .replace(/,\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function translateInlineValue(val) {
    const t = String(val || '').trim();
    return EXACT_MAP[t] || t;
  }

  // ==================== 内置复杂逻辑正则规则 ====================
  // 依赖 translateDuration / translateInlineValue 或特定优先级的规则保留在脚本本体
  const CODE_REGEX_RULES = [
    [/^Select project, current: (.+)$/, (_, p) => `选择项目，当前：${translateInlineValue(p)}`],
    [/^Where the agent runs, current:\s*(.+)$/, (_, env) => `智能体运行位置，当前：${translateInlineValue(env)}`],
    [/^Resets? in <1m$/i, () => '不到 1 分钟后重置'],
    [/^Resets? in (.+)$/i, (_, dur) => `将于 ${translateDuration(dur)} 后重置`],
    [/^Thought for (.+)$/, (_, dur) => `已思考 ${translateDuration(dur)}`],
    [/^Worked for (.+?)\s*·\s*(\d+)\s*updates?$/, (_, dur, cnt) => `已执行 ${translateDuration(dur)} · ${cnt} 次更新`],
    [/^Worked for (.+)$/, (_, dur) => `已执行 ${translateDuration(dur)}`],
    [/^(.+) \(Remote\)$/, (_, label) => `${translateInlineValue(label)}（远程）`],
    [/^(.+) \(experimental\)$/, (_, label) => `${translateInlineValue(label)}（实验性）`],
    [/^(.+) \(required\)$/, (_, label) => `${translateInlineValue(label)}（必填）`],
    [/^Agent permissions preset selector, current:\s*(.+)$/, (_, p) => `智能体权限预设，当前：${translateInlineValue(p)}`],
    [/^You have used some of your weekly limit, it will fully refresh in (.+?)\.?$/, (_, d) => `你已使用部分每周配额，将在 ${translateDuration(d)} 后完全刷新。`],
    [/^You have used some of your 5-hour limit, it will fully refresh in (.+?)\.?$/, (_, d) => `你已使用部分 5 小时配额，将在 ${translateDuration(d)} 后完全刷新。`],
    [/^You have reached your weekly limit, it will (?:fully )?refresh in (.+?)\.?$/, (_, d) => `你已用完每周配额，将在 ${translateDuration(d)} 后刷新。`],
    [/^You have reached your 5-hour limit, it will (?:fully )?refresh in (.+?)\.?$/, (_, d) => `你已用完 5 小时配额，将在 ${translateDuration(d)} 后刷新。`],
    [/^Conflicts with "(.+)" \(press Enter to replace\)$/, (_, labels) => `与 "${labels}" 冲突（按 Enter 替换）`],
    [/^Conflicts with "(.+)" \((.+)\)$/, (_, labels, reason) => `与 "${labels}" 冲突（${translateInlineValue(reason)}）`],
    [/^Shortcut (.+) for (.+)$/, (_, k, label) => `${translateInlineValue(label)} 的快捷键 ${k}`],
    [/^Remove shortcut (.+) for (.+)$/, (_, k, label) => `移除 ${translateInlineValue(label)} 的快捷键 ${k}`],
    [/^Add shortcut for (.+)$/, (_, label) => `为 ${translateInlineValue(label)} 添加快捷键`],
    [/^Reset (.+) to default$/, (_, label) => `将 ${translateInlineValue(label)} 恢复默认`],
    [/^(.+?) needs? the terminal sandbox, which isn't available on this host\.$/, (_, presets) => `${presets.split(' and ').map(s => translateInlineValue(s)).join(' 和 ')} 需要终端沙箱，但当前主机不支持该功能。`],
    [/^(.+?):\s*([\d,]+)\s*tokens$/, (_, label, n) => `${translateInlineValue(label)}：${n} tokens`],
    [/^Install (.+)$/, (_, name) => `安装 ${translateInlineValue(name)}`],
    [/^More actions for (.+)$/, (_, name) => `${translateInlineValue(name)} 的更多操作`]
  ];

  // ==================== 在线词库缓存与热更新 ====================
  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function applyDictPayload(data, source) {
    if (!isPlainObject(data) || !isPlainObject(data.exact)) return false;

    const nextExact = Object.assign(Object.create(null), CORE_FALLBACK_DICT.exact, data.exact);
    const nextProjectLabels = new Set(
      Array.isArray(data.systemProjectLabels)
        ? data.systemProjectLabels.filter((s) => typeof s === 'string')
        : CORE_FALLBACK_DICT.systemProjectLabels
    );

    const nextRegexRules = [];
    if (Array.isArray(data.regexRules)) {
      for (let i = 0; i < data.regexRules.length; i++) {
        const entry = data.regexRules[i];
        if (!Array.isArray(entry) || typeof entry[0] !== 'string' || typeof entry[1] !== 'string') {
          continue;
        }
        try {
          const flags = typeof entry[2] === 'string' ? entry[2] : '';
          nextRegexRules.push([new RegExp(entry[0], flags), entry[1]]);
        } catch (_) {
          // 跳过异常正则，避免影响整体词库
        }
      }
    }

    EXACT_MAP = nextExact;
    SYSTEM_PROJECT_LABELS = nextProjectLabels;
    DICT_REGEX_RULES = nextRegexRules;
    dictStats = {
      exactCount: Object.keys(data.exact).length,
      dictRegexCount: nextRegexRules.length,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
      source: source || 'remote'
    };
    return true;
  }

  function getCachedDict() {
    try {
      if (typeof GM_getValue !== 'function') return null;
      const raw = GM_getValue(STORAGE_KEY_DICT_CACHE, null);
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : isPlainObject(raw) ? raw : null;
    } catch (_) {
      return null;
    }
  }

  function saveCachedDict(cacheObj) {
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(STORAGE_KEY_DICT_CACHE, cacheObj);
      }
    } catch (_) {
      // ignore
    }
  }

  function loadCachedDict() {
    const cached = getCachedDict();
    if (!cached || typeof cached.rawText !== 'string') return false;
    try {
      const data = JSON.parse(cached.rawText);
      const ok = applyDictPayload(data, 'cache');
      if (ok) {
        lastAppliedRawText = cached.rawText;
      }
      return ok;
    } catch (_) {
      return false;
    }
  }

  function extractHeader(rawHeaders, name) {
    if (!rawHeaders || typeof rawHeaders !== 'string') return '';
    const target = name.toLowerCase();
    const lines = rawHeaders.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const idx = lines[i].indexOf(':');
      if (idx === -1) continue;
      if (lines[i].slice(0, idx).trim().toLowerCase() === target) {
        return lines[i].slice(idx + 1).trim();
      }
    }
    return '';
  }

  function requestUrl(url, headers) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest unavailable'));
        return;
      }
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        headers: headers || {},
        timeout: 12000,
        onload(resp) {
          resolve({
            status: resp.status,
            responseText: resp.responseText || '',
            responseHeaders: resp.responseHeaders || ''
          });
        },
        onerror(err) {
          reject(err || new Error('Network error'));
        },
        ontimeout() {
          reject(new Error('Request timeout'));
        }
      });
    });
  }

  function hotReloadDict(data, source, rawText) {
    if (rawText && rawText === lastAppliedRawText) return false;
    if (isEnabled && document.body) {
      restoreSubtree(document.body);
      const ok = applyDictPayload(data, source);
      if (ok && rawText) lastAppliedRawText = rawText;
      scanDocument();
      if (IS_TOP) registerMenus();
      return ok;
    }
    const ok = applyDictPayload(data, source);
    if (ok && rawText) lastAppliedRawText = rawText;
    if (IS_TOP) registerMenus();
    return ok;
  }

  function broadcastDictUpdated() {
    if (!IS_TOP) return;
    const frames = document.querySelectorAll('iframe');
    for (let i = 0; i < frames.length; i++) {
      try {
        frames[i].contentWindow &&
          frames[i].contentWindow.postMessage({ type: 'AGY_ZH_DICT_UPDATED' }, '*');
      } catch (_) {}
    }
  }

  let dictUpdating = false;

  async function checkRemoteDict(force = false) {
    if (dictUpdating || typeof GM_xmlhttpRequest !== 'function') return false;

    const cached = getCachedDict();
    if (
      !force &&
      cached &&
      typeof cached.fetchedAt === 'number' &&
      Date.now() - cached.fetchedAt < DICT_CHECK_INTERVAL_MS
    ) {
      return false;
    }

    dictUpdating = true;
    try {
      for (let i = 0; i < DICT_URLS.length; i++) {
        const source = DICT_URLS[i];
        const reqUrl = force ? `${source.url}?t=${Date.now()}` : source.url;
        const headers = {};
        if (force) {
          headers['Cache-Control'] = 'no-cache';
        } else if (i === 0 && cached && cached.etag && cached.url === source.url) {
          headers['If-None-Match'] = cached.etag;
        }

        let resp;
        try {
          resp = await requestUrl(reqUrl, headers);
        } catch (_) {
          continue;
        }

        if (resp.status === 304 && cached) {
          saveCachedDict(Object.assign({}, cached, { fetchedAt: Date.now() }));
          if (force) {
            showToast(`在线词库已是最新（共 ${dictStats.exactCount} 条词条）`);
          }
          return true;
        }

        if (resp.status !== 200 || !resp.responseText) continue;

        let data;
        try {
          data = JSON.parse(resp.responseText);
        } catch (_) {
          continue;
        }
        if (!isPlainObject(data) || !isPlainObject(data.exact)) continue;

        const etag = extractHeader(resp.responseHeaders, 'etag');
        const changed = !cached || cached.rawText !== resp.responseText;

        saveCachedDict({
          url: source.url,
          rawText: resp.responseText,
          etag: etag || (cached && cached.url === source.url ? cached.etag : ''),
          fetchedAt: Date.now()
        });

        if (changed || resp.responseText !== lastAppliedRawText) {
          hotReloadDict(data, source.label, resp.responseText);
          broadcastDictUpdated();
          if (force) {
            showToast(`词库已更新：共 ${dictStats.exactCount} 条词条`);
          }
        } else if (force) {
          showToast(`在线词库已是最新（共 ${dictStats.exactCount} 条词条）`);
        }
        return true;
      }

      if (force) {
        showToast('在线词库拉取失败，继续使用本地缓存');
      }
      return false;
    } finally {
      dictUpdating = false;
    }
  }

  // ==================== 翻译引擎核心 ====================
  const textStore = new WeakMap();
  const attrStore = new WeakMap();

  let isEnabled = GM_getValue(STORAGE_ENABLED_KEY, true);
  let rafId = 0;
  const pendingRoots = new Set();
  let toastTimer = null;
  let menuIds = [];

  function translateText(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!match) return null;
    const [, lead, core, tail] = match;
    if (!core || core.length > 800) return null;
    if (!/[A-Za-z]/.test(core)) return null;

    const normalized = core.replace(/\r\n/g, '\n').replace(/[\u2018\u2019]/g, "'");
    if (Object.prototype.hasOwnProperty.call(EXACT_MAP, normalized)) {
      const zh = EXACT_MAP[normalized];
      return lead + zh + tail;
    }
    for (let i = 0; i < CODE_REGEX_RULES.length; i++) {
      const [re, formatter] = CODE_REGEX_RULES[i];
      const m = normalized.match(re);
      if (m) {
        const zh = formatter(...m);
        if (zh && zh !== normalized) {
          return lead + zh + tail;
        }
      }
    }
    for (let i = 0; i < DICT_REGEX_RULES.length; i++) {
      const [re, rep] = DICT_REGEX_RULES[i];
      if (re.test(normalized)) {
        const zh = normalized.replace(re, rep);
        if (zh && zh !== normalized) {
          return lead + zh + tail;
        }
      }
    }
    return null;
  }

  function isProtectedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    return Boolean(el.closest && el.closest(TEXT_PROTECTED_SELECTOR));
  }

  function isProtectedTextNode(node, trimmedCore) {
    const parent = node.parentElement;
    if (!parent) return true;
    if (parent.closest && parent.closest(TEXT_PROTECTED_SELECTOR)) return true;

    // 保护用户自定义项目名称，不覆盖其原名（系统占位名称除外）
    const projHeader = parent.closest && parent.closest('[data-project-label]');
    if (projHeader) {
      const projLabel = (projHeader.getAttribute('data-project-label') || '').trim();
      if (projLabel && trimmedCore === projLabel && !SYSTEM_PROJECT_LABELS.has(projLabel)) {
        return true;
      }
    }
    return false;
  }

  function isProtectedAttrElement(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.matches && el.matches(ATTR_SELF_PROTECTED_SELECTOR)) return true;
    if (el.closest && el.closest(PROTECTED_CONTAINER_SELECTOR)) return true;
    return false;
  }

  function processTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const raw = node.nodeValue;
    if (!raw || !raw.trim()) return;

    const tracked = textStore.get(node);
    if (!isEnabled) {
      if (tracked && raw === tracked.translated) {
        node.nodeValue = tracked.orig;
      }
      return;
    }

    if (tracked && raw === tracked.translated) {
      return;
    }

    const core = raw.trim();
    if (isProtectedTextNode(node, core)) {
      return;
    }

    const translated = translateText(raw);
    if (translated && translated !== raw) {
      textStore.set(node, { orig: raw, translated });
      node.nodeValue = translated;
    } else if (tracked) {
      // React 将文本改为了新的无需翻译字符串，清除旧缓存
      textStore.delete(node);
    }
  }

  function processElementAttrs(el) {
    if (!el || el.nodeType !== 1) return;
    if (isProtectedAttrElement(el)) return;

    let map = attrStore.get(el);
    for (let i = 0; i < ATTRS_TO_TRANSLATE.length; i++) {
      const attr = ATTRS_TO_TRANSLATE[i];
      if (!el.hasAttribute(attr)) continue;
      const raw = el.getAttribute(attr);
      if (!raw || !raw.trim()) continue;

      const rec = map && map.get(attr);
      if (!isEnabled) {
        if (rec && raw === rec.translated) {
          el.setAttribute(attr, rec.orig);
        }
        continue;
      }

      if (rec && raw === rec.translated) {
        continue;
      }

      const translated = translateText(raw);
      if (translated && translated !== raw) {
        if (!map) {
          map = new Map();
          attrStore.set(el, map);
        }
        map.set(attr, { orig: raw, translated });
        el.setAttribute(attr, translated);
      } else if (rec && map) {
        map.delete(attr);
      }
    }
  }

  function restoreSubtree(root) {
    if (!root) return;
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
    );
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 3) {
        const tracked = textStore.get(node);
        if (tracked && node.nodeValue === tracked.translated) {
          node.nodeValue = tracked.orig;
          textStore.delete(node);
        }
      } else {
        const map = attrStore.get(node);
        if (!map) continue;
        for (const [attr, rec] of map.entries()) {
          if (node.getAttribute(attr) === rec.translated) {
            node.setAttribute(attr, rec.orig);
          }
        }
        attrStore.delete(node);
      }
    }
  }

  function walkSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;

    if (root.nodeType === 1) {
      if (root.id === 'agy-zh-toast' || SKIP_SUBTREE_TAGS.has(root.tagName)) return;
      if (
        (root.matches && root.matches(PROTECTED_CONTAINER_SELECTOR)) ||
        (root.closest && root.closest(PROTECTED_CONTAINER_SELECTOR))
      ) {
        return;
      }
      processElementAttrs(root);
    }

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(n) {
          if (n.nodeType === 1) {
            if (n.id === 'agy-zh-toast' || SKIP_SUBTREE_TAGS.has(n.tagName)) {
              return NodeFilter.FILTER_REJECT;
            }
            if (n.matches && n.matches(PROTECTED_CONTAINER_SELECTOR)) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 3) {
        processTextNode(node);
      } else {
        processElementAttrs(node);
      }
    }
  }

  function scanDocument() {
    if (document.body) {
      walkSubtree(document.body);
    }
  }

  function isFastSkippedTarget(node) {
    if (!node) return true;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || el.id === 'agy-zh-toast' || SKIP_SUBTREE_TAGS.has(el.tagName)) return true;
    if (el.closest && el.closest(FAST_SKIP_SELECTOR)) return true;
    return false;
  }

  function isOverlayNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches && node.matches(OVERLAY_SELECTOR)) return true;
    if (node.closest && node.closest(OVERLAY_SELECTOR)) return true;
    if (node.querySelector && node.querySelector('[role="menu"],[role="dialog"]')) return true;
    return false;
  }

  function hasPendingAncestor(node, rootsSet) {
    let cur = node.parentNode;
    while (cur) {
      if (rootsSet.has(cur)) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  function scheduleFlush() {
    if (rafId || !isEnabled) return;
    const raf = window.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
    rafId = raf(function () {
      rafId = 0;
      if (!isEnabled) {
        pendingRoots.clear();
        return;
      }
      const rootsSet = new Set(pendingRoots);
      pendingRoots.clear();
      rootsSet.forEach(function (r) {
        if (!r || !r.isConnected) return;
        if (hasPendingAncestor(r, rootsSet)) return;
        walkSubtree(r);
      });
    });
  }

  // ==================== Toast 与提示 ====================
  function showToast(msg) {
    if (!IS_TOP || !document.body) return;
    let el = document.getElementById('agy-zh-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'agy-zh-toast';
      el.setAttribute('translate', 'no');
      Object.assign(el.style, {
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: '2147483647',
        padding: '10px 14px',
        borderRadius: '10px',
        background: 'rgba(24, 24, 27, 0.92)',
        color: '#f4f4f5',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
        fontSize: '13px',
        lineHeight: '1.4',
        fontFamily: 'system-ui, -apple-system, "Microsoft YaHei", sans-serif',
        pointerEvents: 'none',
        transition: 'opacity 0.2s ease'
      });
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (el) el.style.opacity = '0';
    }, 3200);
  }

  // ==================== 未汉化词条采集器 ====================
  function shouldIgnoreCollectedString(str, elForText) {
    if (!str || str.length < 2 || str.length > 140) return true;
    if (/[\u4e00-\u9fff]/.test(str)) return true; // 已含中文
    if (!/[A-Za-z]{2,}/.test(str)) return true; // 无英文单词
    if (/^(https?:|mailto:|data:|blob:|file:|chrome:|\/|\.\/|\.\.\/|[A-Za-z]:\\)/.test(str)) return true;
    if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(str)) return true; // 邮箱
    if (/^[0-9a-f]{7,64}(-[0-9a-f]{4,})*$/i.test(str)) return true; // SHA / UUID
    if (/^[\d\s.,:%+-]+$/.test(str)) return true;
    if (/^[^\s]+\.[a-z0-9]{1,5}$/i.test(str) && !/\s/.test(str)) return true; // 单一文件名
    if (/^(Antigravity(\s+(CLI|IDE|App|Desktop|Web))?|Gemini\s+(?:[\d.]+\s+)?(?:Neon|Carbon|Hydrogen|Helium|Pro|Flash|Ultra|Nano(?:\s+Banana)?)(?:\s+(?:Low|Medium|High|XHigh|Extra\s+High|Max|Minimal|Thinking|Preview|Experimental|\d+(?:\.\d+)?))?|Claude\s+[\w.-]+(?:\s+[\w.-]+){0,3}|GPT-[\w.-]+(?:\s+[\w.-]+){0,2})$/i.test(str)) return true; // 产品与模型品牌名
    if (elForText && isProtectedTextNode(elForText, str)) return true;
    return false;
  }

  function collectUntranslated() {
    const found = new Set();
    if (!document.body) return [];

    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let tn;
    while ((tn = tw.nextNode())) {
      const raw = tn.nodeValue;
      if (!raw) continue;
      const trimmed = raw.trim();
      const tracked = textStore.get(tn);
      if (tracked && raw === tracked.translated) continue;
      if (shouldIgnoreCollectedString(trimmed, tn)) continue;
      found.add(trimmed);
    }

    const ew = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    let el;
    while ((el = ew.nextNode())) {
      if (isProtectedAttrElement(el)) continue;
      const map = attrStore.get(el);
      for (let i = 0; i < ATTRS_TO_TRANSLATE.length; i++) {
        const attr = ATTRS_TO_TRANSLATE[i];
        const val = el.getAttribute(attr);
        if (!val) continue;
        const trimmed = val.trim();
        const rec = map && map.get(attr);
        if (rec && val === rec.translated) continue;
        if (shouldIgnoreCollectedString(trimmed, null)) continue;
        found.add(trimmed);
      }
    }

    return Array.from(found).sort((a, b) => a.localeCompare(b));
  }

  // ==================== 跨 Frame 通信与状态同步 ====================
  const pendingCollectRequests = new Map();

  function setupMessaging() {
    window.addEventListener('message', function (event) {
      const data = event && event.data;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'AGY_ZH_RESCAN') {
        scanDocument();
        return;
      }

      if (data.type === 'AGY_ZH_DICT_UPDATED') {
        const cached = getCachedDict();
        if (cached && typeof cached.rawText === 'string') {
          try {
            const parsed = JSON.parse(cached.rawText);
            hotReloadDict(parsed, 'sync', cached.rawText);
          } catch (_) {}
        }
        return;
      }

      if (data.type === 'AGY_ZH_COLLECT_REQ' && data.requestId) {
        const items = collectUntranslated();
        try {
          event.source &&
            event.source.postMessage(
              {
                type: 'AGY_ZH_COLLECT_RES',
                requestId: data.requestId,
                origin: window.location.origin,
                items
              },
              '*'
            );
        } catch (_) {}
        return;
      }

      if (IS_TOP && data.type === 'AGY_ZH_COLLECT_RES' && data.requestId) {
        const bucket = pendingCollectRequests.get(data.requestId);
        if (bucket && Array.isArray(data.items)) {
          for (const item of data.items) bucket.set.add(item);
        }
        return;
      }

      if (IS_TOP && data.type === 'AGY_ZH_COLLECT_PUSH' && Array.isArray(data.items)) {
        const merged = new Set(collectUntranslated());
        for (const item of data.items) merged.add(item);
        finalizeCollectedItems(merged);
        return;
      }
    });

    if (typeof GM_addValueChangeListener === 'function') {
      GM_addValueChangeListener(STORAGE_ENABLED_KEY, function (_name, _oldVal, newVal) {
        isEnabled = Boolean(newVal);
        scanDocument();
        if (IS_TOP) registerMenus();
      });

      GM_addValueChangeListener(STORAGE_KEY_DICT_CACHE, function (_name, _oldVal, newVal) {
        if (!newVal) return;
        try {
          const obj = typeof newVal === 'string' ? JSON.parse(newVal) : newVal;
          if (obj && typeof obj.rawText === 'string') {
            const parsed = JSON.parse(obj.rawText);
            hotReloadDict(parsed, 'sync', obj.rawText);
          }
        } catch (_) {}
      });
    }
  }

  function finalizeCollectedItems(merged) {
    const result = Array.from(merged).sort((a, b) => a.localeCompare(b));
    const payload = result.join('\n');
    console.log('[Antigravity 汉化包] 采集到未汉化词条 (' + result.length + ' 条):\n' + payload);
    if (typeof GM_setClipboard === 'function') {
      try {
        GM_setClipboard(payload, 'text');
      } catch (_) {}
    } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        navigator.clipboard.writeText(payload).catch(function () {});
      } catch (_) {}
    }
    showToast(`已采集 ${result.length} 条未汉化词条并复制到剪贴板（控制台也可查看）`);
  }

  function setupHotkey() {
    window.addEventListener(
      'keydown',
      function (e) {
        if (!e || e.repeat) return;
        const isC = e.key === 'C' || e.key === 'c' || e.code === 'KeyC';
        if (!(e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && isC)) return;
        e.preventDefault();
        if (IS_TOP) {
          triggerCrossFrameCollect();
          return;
        }
        const items = collectUntranslated();
        const payload = items.slice().sort((a, b) => a.localeCompare(b)).join('\n');
        if (typeof GM_setClipboard === 'function') {
          try {
            GM_setClipboard(payload, 'text');
          } catch (_) {}
        }
        try {
          if (window.top && window.top !== window) {
            window.top.postMessage(
              { type: 'AGY_ZH_COLLECT_PUSH', origin: window.location.origin, items },
              '*'
            );
          }
        } catch (_) {}
      },
      true
    );
  }

  function triggerCrossFrameCollect() {
    const requestId = 'agy_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const merged = new Set(collectUntranslated());
    pendingCollectRequests.set(requestId, { set: merged });

    const frames = document.querySelectorAll('iframe');
    for (let i = 0; i < frames.length; i++) {
      try {
        frames[i].contentWindow &&
          frames[i].contentWindow.postMessage({ type: 'AGY_ZH_COLLECT_REQ', requestId }, '*');
      } catch (_) {}
    }

    setTimeout(function () {
      pendingCollectRequests.delete(requestId);
      finalizeCollectedItems(merged);
    }, 280);
  }

  function triggerCrossFrameRescan() {
    scanDocument();
    const frames = document.querySelectorAll('iframe');
    for (let i = 0; i < frames.length; i++) {
      try {
        frames[i].contentWindow &&
          frames[i].contentWindow.postMessage({ type: 'AGY_ZH_RESCAN' }, '*');
      } catch (_) {}
    }
  }

  // ==================== 菜单与 DOM 监听初始化 ====================
  function registerMenus() {
    if (!IS_TOP) return;
    if (typeof GM_unregisterMenuCommand === 'function') {
      for (let i = 0; i < menuIds.length; i++) {
        try {
          GM_unregisterMenuCommand(menuIds[i]);
        } catch (_) {}
      }
    }
    menuIds = [];
    if (typeof GM_registerMenuCommand !== 'function') return;

    const statusLabel = isEnabled
      ? '🌐 汉化状态：已开启（点击关闭）'
      : '🌐 汉化状态：已关闭（点击开启）';

    menuIds.push(
      GM_registerMenuCommand(statusLabel, function () {
        isEnabled = !isEnabled;
        GM_setValue(STORAGE_ENABLED_KEY, isEnabled);
        scanDocument();
        triggerCrossFrameRescan();
        registerMenus();
        showToast(isEnabled ? '已开启 Antigravity 汉化' : '已切换为英文原版');
      })
    );
    menuIds.push(
      GM_registerMenuCommand('🔄 立即重新扫描并应用汉化', function () {
        triggerCrossFrameRescan();
        showToast('已重新扫描并应用汉化');
      })
    );
    menuIds.push(
      GM_registerMenuCommand('📋 采集当前页未汉化 UI 词条（复制到剪贴板）', function () {
        triggerCrossFrameCollect();
      })
    );
    menuIds.push(
      GM_registerMenuCommand(`⬇️ 立即更新在线词库（当前：${dictStats.exactCount} 条）`, function () {
        checkRemoteDict(true);
      })
    );
  }

  function startObserver() {
    const target = document.documentElement || document.body;
    if (!target || typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver(function (mutations) {
      if (!isEnabled) return;
      let dirty = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'childList') {
          if (isFastSkippedTarget(m.target)) continue;
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (isFastSkippedTarget(n)) continue;
            if (isOverlayNode(n)) {
              walkSubtree(n);
            } else {
              pendingRoots.add(n);
              dirty = true;
            }
          }
        } else if (m.type === 'characterData') {
          if (isFastSkippedTarget(m.target)) continue;
          if (m.target.parentElement && m.target.parentElement.closest && m.target.parentElement.closest(OVERLAY_SELECTOR)) {
            processTextNode(m.target);
          } else {
            pendingRoots.add(m.target);
            dirty = true;
          }
        } else if (m.type === 'attributes') {
          if (m.target.nodeType === 1 && !isProtectedAttrElement(m.target)) {
            processElementAttrs(m.target);
          }
        }
      }
      if (dirty) scheduleFlush();
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS_TO_TRANSLATE
    });
  }

  // 暴露只读调试辅助接口，方便排查与扩展
  window.__AGY_ZH_DEBUG__ = {
    translateText,
    isProtectedElement,
    collectUntranslated,
    rescan: scanDocument,
    checkRemoteDict,
    get exactCount() {
      return Object.keys(EXACT_MAP).length;
    },
    get codeRegexCount() {
      return CODE_REGEX_RULES.length;
    },
    get dictRegexCount() {
      return DICT_REGEX_RULES.length;
    },
    get dictStats() {
      return Object.assign({}, dictStats);
    }
  };

  // 1) 同步加载本地缓存词库（顶层与跨域子框架均零闪烁生效）
  loadCachedDict();
  setupMessaging();
  setupHotkey();
  registerMenus();
  scanDocument();
  startObserver();

  // 2) 异步检查在线词库热更新（ETag 静默校验，词库更新不升脚本版本号）
  if (IS_TOP) {
    checkRemoteDict(false);
  } else {
    setTimeout(function () {
      const cached = getCachedDict();
      if (
        !cached ||
        typeof cached.fetchedAt !== 'number' ||
        Date.now() - cached.fetchedAt >= DICT_CHECK_INTERVAL_MS
      ) {
        checkRemoteDict(false);
      }
    }, 2500);
  }
})();
