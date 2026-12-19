import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const userScriptPath = path.join(rootDir, 'antigravity-zh-cn.user.js');
const metaPath = path.join(rootDir, 'antigravity-zh-cn.meta.js');
const dictPath = path.join(rootDir, 'dict', 'zh-CN.json');

const syncMode = process.argv.includes('--sync');

const rawUserJs = fs.readFileSync(userScriptPath, 'utf8');
const userJs = rawUserJs.replace(/\r\n/g, '\n');

// ---------------------------------------------------------------------------
// 1. Validate Userscript header & metadata sync
// ---------------------------------------------------------------------------
const headerMatch = userJs.match(/^\/\/ ==UserScript==\n[\s\S]*?\n\/\/ ==\/UserScript==\n/);
assert.ok(headerMatch, 'Userscript metadata header not found in antigravity-zh-cn.user.js');
const headerBlock = headerMatch[0];

if (syncMode) {
  fs.writeFileSync(metaPath, headerBlock, 'utf8');
}

const versionMatch = headerBlock.match(/^\/\/ @version\s+(\S+)\s*$/m);
const homepageUrlMatch = headerBlock.match(/^\/\/ @homepageURL\s+(\S+)\s*$/m);
const supportUrlMatch = headerBlock.match(/^\/\/ @supportURL\s+(\S+)\s*$/m);
const updateUrlMatch = headerBlock.match(/^\/\/ @updateURL\s+(\S+)\s*$/m);
const downloadUrlMatch = headerBlock.match(/^\/\/ @downloadURL\s+(\S+)\s*$/m);

assert.ok(versionMatch, 'Missing @version in header');
assert.equal(homepageUrlMatch?.[1], 'https://github.com/Timk-ztls/antigravity-zh-cn', 'Unexpected @homepageURL');
assert.equal(supportUrlMatch?.[1], 'https://github.com/Timk-ztls/antigravity-zh-cn/issues', 'Unexpected @supportURL');
assert.equal(
  updateUrlMatch?.[1],
  'https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.meta.js',
  'Unexpected @updateURL'
);
assert.equal(
  downloadUrlMatch?.[1],
  'https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.user.js',
  'Unexpected @downloadURL'
);

const matchLines = Array.from(headerBlock.matchAll(/^\/\/ @match\s+(\S+)\s*$/gm)).map((m) => m[1]);
assert.deepEqual(
  matchLines,
  [
    'https://antigravity.google.com/*',
    'https://antigravity.google/*',
    'https://antigravity.static.usercontent.goog/web/*',
    'http://localhost:4400/*',
    'http://127.0.0.1:4400/*',
  ],
  `Unexpected @match entries: ${matchLines.join(', ')}`
);
assert.ok(!/^\/\/ @noframes\b/m.test(headerBlock), '@noframes must NOT be present');
assert.ok(/^\/\/ @grant\s+GM_xmlhttpRequest\s*$/m.test(headerBlock), 'Missing @grant GM_xmlhttpRequest');
assert.ok(/^\/\/ @grant\s+GM_unregisterMenuCommand\s*$/m.test(headerBlock), 'Missing @grant GM_unregisterMenuCommand');
assert.ok(/^\/\/ @grant\s+GM_addValueChangeListener\s*$/m.test(headerBlock), 'Missing @grant GM_addValueChangeListener');
assert.ok(/^\/\/ @connect\s+raw\.githubusercontent\.com\s*$/m.test(headerBlock), 'Missing @connect raw.githubusercontent.com');
assert.ok(/^\/\/ @connect\s+cdn\.jsdelivr\.net\s*$/m.test(headerBlock), 'Missing @connect cdn.jsdelivr.net');

assert.ok(fs.existsSync(metaPath), 'antigravity-zh-cn.meta.js is missing; run with --sync');
const metaText = fs.readFileSync(metaPath, 'utf8').replace(/\r\n/g, '\n');
assert.equal(metaText, headerBlock, 'antigravity-zh-cn.meta.js is out of sync with antigravity-zh-cn.user.js');

// ---------------------------------------------------------------------------
// 2. Validate CODE_REGEX_RULES & Trusted Types / CSP safety in userscript
// ---------------------------------------------------------------------------
const codeRegexMatch = userJs.match(/const CODE_REGEX_RULES = \[([\s\S]*?)\n  \];/);
assert.ok(codeRegexMatch, 'CODE_REGEX_RULES block not found');
const codeRegexRules = vm.runInNewContext(
  'const translateDuration = s => s; const translateInlineValue = s => s; [' +
    codeRegexMatch[1] +
    ']'
);
for (const [idx, rule] of codeRegexRules.entries()) {
  assert.ok(Array.isArray(rule) && rule.length === 2, `Invalid CODE_REGEX_RULES entry at index ${idx}`);
  assert.equal(Object.prototype.toString.call(rule[0]), '[object RegExp]', `CODE_REGEX_RULES[${idx}][0] is not a RegExp`);
  assert.equal(typeof rule[1], 'function', `CODE_REGEX_RULES[${idx}][1] is not a function`);
}

const codeNoComments = userJs
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter((line) => !/^\s*\/\//.test(line))
  .join('\n');

const bannedPatterns = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['eval(', /\beval\s*\(/],
  ['new Function', /\bnew\s+Function\b/],
  ['document.write', /\bdocument\.write\b/],
];
for (const [label, re] of bannedPatterns) {
  assert.ok(!re.test(codeNoComments), `Banned Trusted Types / CSP unsafe API found: ${label}`);
}

// ---------------------------------------------------------------------------
// 3. Validate external dictionary dict/zh-CN.json (including duplicate keys)
// ---------------------------------------------------------------------------
assert.ok(fs.existsSync(dictPath), 'dict/zh-CN.json is missing');
const rawDict = fs.readFileSync(dictPath, 'utf8').replace(/\r\n/g, '\n');

function assertNoDuplicateJsonKeys(src) {
  const stack = [];
  let i = 0;
  let expectingKey = false;
  const duplicates = [];

  const readString = () => {
    assert.equal(src[i], '"', `Expected opening quote at offset ${i}`);
    const start = i;
    i++;
    while (i < src.length) {
      if (src[i] === '\\') {
        i += 2;
        continue;
      }
      if (src[i] === '"') {
        i++;
        return JSON.parse(src.slice(start, i));
      }
      i++;
    }
    throw new Error(`Unterminated JSON string starting at offset ${start}`);
  };

  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '{') {
      stack.push({ type: 'obj', keys: new Set() });
      expectingKey = true;
      i++;
      continue;
    }
    if (ch === '[') {
      stack.push({ type: 'arr' });
      expectingKey = false;
      i++;
      continue;
    }
    if (ch === '}' || ch === ']') {
      stack.pop();
      expectingKey = false;
      i++;
      continue;
    }
    if (ch === ',') {
      const top = stack[stack.length - 1];
      expectingKey = Boolean(top && top.type === 'obj');
      i++;
      continue;
    }
    if (ch === ':') {
      expectingKey = false;
      i++;
      continue;
    }
    if (ch === '"') {
      const val = readString();
      const top = stack[stack.length - 1];
      if (expectingKey && top && top.type === 'obj') {
        if (top.keys.has(val)) duplicates.push(val);
        top.keys.add(val);
        expectingKey = false;
      }
      continue;
    }
    i++;
  }

  assert.deepEqual(duplicates, [], `Duplicate JSON keys found in dict/zh-CN.json: ${duplicates.join(', ')}`);
}

assertNoDuplicateJsonKeys(rawDict);

const dict = JSON.parse(rawDict);
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

assert.equal(dict.schemaVersion, 1, 'dict.schemaVersion must be 1');
assert.ok(typeof dict.updatedAt === 'string' && dict.updatedAt.trim().length > 0, 'dict.updatedAt must be a non-empty string');
assert.ok(isPlainObject(dict.exact), 'dict.exact must be a plain object');
assert.ok(
  Array.isArray(dict.systemProjectLabels) && dict.systemProjectLabels.every((s) => typeof s === 'string'),
  'dict.systemProjectLabels must be a string array'
);
assert.ok(Array.isArray(dict.regexRules), 'dict.regexRules must be an array');

const lowercaseLigatures = [];
for (const [k, v] of Object.entries(dict.exact)) {
  assert.equal(typeof v, 'string', `dict.exact[${JSON.stringify(k)}] must be a string`);
  if (/^[a-z][a-z0-9_]*$/.test(k)) {
    lowercaseLigatures.push(k);
  }
}
assert.deepEqual(lowercaseLigatures, [], `Lowercase icon ligature keys in dict.exact: ${lowercaseLigatures.join(', ')}`);

const compiledDictRegexRules = [];
for (const [idx, entry] of dict.regexRules.entries()) {
  assert.ok(
    Array.isArray(entry) && (entry.length === 2 || entry.length === 3),
    `Invalid dict.regexRules[${idx}]`
  );
  assert.equal(typeof entry[0], 'string', `dict.regexRules[${idx}][0] must be a string`);
  assert.equal(typeof entry[1], 'string', `dict.regexRules[${idx}][1] must be a string`);
  if (entry.length === 3) {
    assert.equal(typeof entry[2], 'string', `dict.regexRules[${idx}][2] flags must be a string`);
  }
  compiledDictRegexRules.push([new RegExp(entry[0], entry[2] || ''), entry[1]]);
}

// ---------------------------------------------------------------------------
// 4. Translation smoke-test assertions (EXACT_MAP + CODE_REGEX_RULES + DICT_REGEX_RULES)
// ---------------------------------------------------------------------------
const translateDurationFnMatch = userJs.match(/function translateDuration\(dur\) \{[\s\S]*?\n  \}/);
const translateInlineValueFnMatch = userJs.match(/function translateInlineValue\(val\) \{[\s\S]*?\n  \}/);
assert.ok(translateDurationFnMatch, 'translateDuration helper not found');
assert.ok(translateInlineValueFnMatch, 'translateInlineValue helper not found');

const runtime = vm.runInNewContext(
  `
  const EXACT_MAP = Object.assign(Object.create(null), dictExact);
  ${translateDurationFnMatch[0]}
  ${translateInlineValueFnMatch[0]}
  const CODE_REGEX_RULES = [${codeRegexMatch[1]}];
  ({ CODE_REGEX_RULES });
  `,
  { dictExact: dict.exact }
);

function smokeTranslate(raw) {
  const normalized = raw.trim().replace(/\r\n/g, '\n').replace(/[\u2018\u2019]/g, "'");
  if (Object.prototype.hasOwnProperty.call(dict.exact, normalized)) {
    return dict.exact[normalized];
  }
  for (const [re, formatter] of runtime.CODE_REGEX_RULES) {
    const m = normalized.match(re);
    if (m) {
      const zh = formatter(...m);
      if (zh && zh !== normalized) return zh;
    }
  }
  for (const [re, rep] of compiledDictRegexRules) {
    if (re.test(normalized)) {
      const zh = normalized.replace(re, rep);
      if (zh && zh !== normalized) return zh;
    }
  }
  return null;
}

const smokeCases = [
  ['Add Context', '添加上下文'],
  ['CLI Project', 'CLI 项目'],
  ['Hide Seasonal Touches', '隐藏节日装饰'],
  ['Introducing Gemini Helium', '全新推出 Gemini Helium'],
  ['Show 66 More', '显示其余 66 项'],
  ['Start Voice mode', '开启语音模式'],
  ['The next evolution of Gemini models for efficient, fast tasks.', '新一代 Gemini 模型，专为高效、快速任务打造。'],
  ['Where the agent runs, current: This Computer', '智能体运行位置，当前：此电脑'],
  ['Resets in <1m', '不到 1 分钟后重置'],
  ['Conflicts with "foo" (press Enter to replace)', '与 "foo" 冲突（按 Enter 替换）'],
  ['Failed to save project settings: disk full', '保存项目设置失败：disk full'],
  ['Failed to delete workspace: busy', '删除工作区失败：busy'],
  ['Hey there, what should we build today?', '你好，今天想做点什么？'],
  ['Created automation "nightly"', '已创建自动化任务 "nightly"'],
  ['Switch to This Computer (Remote)', '切换到本机（远程）'],
  ['Orchestrator', '编排器'],
  ['Model', '模型'],
  ['Extra High', '超高'],
  ['Refresh plan and quota', '刷新方案与配额'],
  ['Search settings', '搜索设置'],
  ['Load older messages, showing 50 of 313', '加载更早的消息（已显示 50 / 313 条）'],
  ['(1,535 tokens) 7.7%', '（1,535 tokens，占 7.7%）'],
  ['5,109 / 20,000 tokens (25.5%)', '5,109 / 20,000 tokens（占 25.5%）'],
  ['6/6 steps. Show plan', '6/6 步骤 · 查看计划'],
  ['6/6 steps', '6/6 步骤'],
  ['Plugin: agy-powerline', '插件：agy-powerline'],
  ['Project: CLI Project', '项目：CLI 项目'],
  ['Send feedback as user@example.com', '以 user@example.com 的身份发送反馈'],
  ['Show 13 breakdowns', '展开 13 项明细'],
  ['Turn 3 of 7', '第 3 / 7 轮'],
  ['When toggled on, Antigravity CLI collects usage data to help Google enhance performance and features.', '开启后，Antigravity CLI 将收集使用数据，帮助 Google 改进性能与功能。'],
  ['Receive product updates, tips, and promotions from Google Antigravity CLI via email.', '通过电子邮件接收来自 Google Antigravity CLI 的产品更新、使用技巧和优惠信息。'],
];

for (const [input, expected] of smokeCases) {
  assert.equal(
    smokeTranslate(input),
    expected,
    `Smoke test failed for ${JSON.stringify(input)}: got ${JSON.stringify(smokeTranslate(input))}, expected ${JSON.stringify(expected)}`
  );
}

assert.ok(dict.systemProjectLabels.includes('CLI Project'), 'CLI Project must be in dict.systemProjectLabels');
assert.ok(
  !Object.prototype.hasOwnProperty.call(dict.exact, 'Orca Remote Server Connection'),
  'Personal conversation title "Orca Remote Server Connection" must NOT be in dict.exact'
);
assert.ok(
  !Object.prototype.hasOwnProperty.call(dict.exact, 'PCB Component Inventory Management'),
  'Personal conversation title "PCB Component Inventory Management" must NOT be in dict.exact'
);

console.log(`scriptVersion=${versionMatch[1]}`);
console.log(`dictUpdatedAt=${dict.updatedAt}`);
console.log(`exactCount=${Object.keys(dict.exact).length}`);
console.log(`codeRegexCount=${codeRegexRules.length}`);
console.log(`dictRegexCount=${dict.regexRules.length}`);
console.log('verify-and-sync OK');
