# Google Antigravity 网页版简体中文汉化包

面向 Google Antigravity 网页版（含 Remote Control 跨域主界面 `iframe` 及本地 `agy --hub` 默认端口 `http://localhost:4400` / `http://127.0.0.1:4400`）的简体中文 Tampermonkey（篡改猴）汉化脚本，支持 **词库热更新（不升脚本版本）** 与 **脚本逻辑自动更新** 双层更新机制。

## 一键安装（支持双层自动更新）

> 前置条件：浏览器已安装 [Tampermonkey（篡改猴）](https://www.tampermonkey.net/) 或兼容的用户脚本管理器（Violentmonkey / ScriptCat）。

- **GitHub Raw 主安装链接（推荐）**：
  [点击安装 antigravity-zh-cn.user.js](https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.user.js)
- **jsDelivr 国内镜像安装链接（备用）**：
  [点击安装（镜像）antigravity-zh-cn.user.js](https://cdn.jsdelivr.net/gh/Timk-ztls/antigravity-zh-cn@main/antigravity-zh-cn.user.js)

> **从 `1.2.3` / `1.3.0` 升级至 `1.3.1`**：本版保持 `@name` 与 `@namespace`（`https://antigravity.google.com/`）不变，并将 `@version` 递增至 **`1.3.1`**，已安装的 Tampermonkey 会自动检测到新版本并平滑升级（保留原有的汉化开关状态）；**`1.3.1` 新增增量扫描、浮层弹窗同步直译与本地 `agy --hub` 默认端口（`localhost:4400` / `127.0.0.1:4400`）原生 `@match` 支持，后续纯词条更新仍通过在线词库热更新，不再递增脚本版本号**。

## 双层自动更新机制

### 1. 词库热更新（日常补词条，不升脚本版本号）
- 完整词库独立托管于 [`dict/zh-CN.json`](https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/dict/zh-CN.json)（备用镜像：[jsDelivr](https://cdn.jsdelivr.net/gh/Timk-ztls/antigravity-zh-cn@main/dict/zh-CN.json)）。
- 仅增删/修正词条、系统项目占位名或声明式正则规则时，**只需修改 `dict/zh-CN.json` 并推送到 `main`**，`antigravity-zh-cn.user.js` 与 `antigravity-zh-cn.meta.js` 的 `@version` 保持不变。
- 客户端（含顶层框架与跨域 `iframe`）启动时同步读取本地缓存（零闪烁），并在后台每 **10 分钟**通过 ETag 静默检查在线词库；有更新时会通过 `GM_addValueChangeListener` 与 `postMessage` 自动向子框架广播并无损热替换当前页面文字。也可通过油猴菜单 **「⬇️ 立即更新在线词库」** 手动强制拉取。

### 2. 脚本逻辑更新（仅改核心逻辑/权限时递增 `@version`）
- 仅在修改脚本核心逻辑、`@grant` / `@connect` 权限或内置复杂规则函数时，递增 `antigravity-zh-cn.user.js` 的 `@version` 并运行 `node scripts/verify-and-sync.mjs --sync` 同步 [`antigravity-zh-cn.meta.js`](https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/antigravity-zh-cn.meta.js)。
- Tampermonkey 会通过 `@updateURL` / `@downloadURL` 自动检查并更新脚本本体。

## 核心特性

- **跨域 `iframe` 与本地 `--hub` 完整生效**：未设置 `@noframes`，同时覆盖 `antigravity.google.com/*`、`antigravity.google/*`、真实渲染工作区 UI 的跨域子框架 `antigravity.static.usercontent.goog/web/*`，以及本地 `agy --hub` 默认端口 `http://localhost:4400/*` 与 `http://127.0.0.1:4400/*`，通过 `GM_addValueChangeListener` + `postMessage` 实现开关状态、词库热更新与词条采集的跨框架同步。
- **增量扫描与浮层零闪烁直译**：`MutationObserver` 仅将变动节点加入 `pendingRoots` 批处理，并通过单次 `TreeWalker` 的 `FILTER_REJECT` 对受保护容器整棵剪枝；针对菜单、对话框、提示框等浮层（`[role="menu"]`、`[role="dialog"]`、`[data-base-ui-portal]` 等）在微任务内同步直译，消除先英文定位再被汉化撑宽引发的跳闪与卡顿。
- **防误伤护栏**：
  - 保护智能体正文（`[data-testid="planner-response-text"]`）、用户消息、代码块（`pre` / `code`）、终端（`.xterm`）、编辑器与输入框（`textarea` / `input` / `[contenteditable="true"]`）不被翻译。
  - 过滤 Material / `.google-symbols` 图标字体连字，保护用户自定义项目名称（仅翻译 `systemProjectLabels` 中的系统占位名，含 `No Project`、`Not in Project`、`All Workspaces`、`CLI Project`）。
  - 支持多行换行与长达 800 字符的设置页及技能长描述，同时解锁原生 `<select>` / `<option>` 下拉菜单翻译。
  - 全程零 `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `eval` / `new Function` / `document.write`，兼容严格 Trusted Types 与 CSP 环境。
- **高质量分离式词库**：内置精简兜底词典 + 外置 [`dict/zh-CN.json`](https://raw.githubusercontent.com/Timk-ztls/antigravity-zh-cn/main/dict/zh-CN.json)（**1905 条**精确 UI 词条 + **111 条**声明式正则规则 + **25 条**内置复杂逻辑正则规则，涵盖设置页、项目设置、插件扩展市场与官方/伙伴插件说明、自定义扩展 Token 明细、项目菜单、界面布局、快捷键、权限弹窗、型号配额、语音模式、节日装饰、运行环境位置、`@` 引用、`mcp:rea:*` MCP 提示词与常见 `/` 命令及内置技能说明等）。
- **实用菜单与快捷键**：
  1. `🌐 汉化状态：已开启/已关闭（点击切换）` — 基于 `WeakMap` 保存原文，关闭后无损恢复英文。
  2. `🔄 立即重新扫描并应用汉化` — 手动触发顶层与子框架补扫。
  3. `📋 采集当前页未汉化 UI 词条（复制到剪贴板）` — 也可在浮层保持打开时按下 **`Alt + Shift + C`**，跨框架无损采集未汉化词条（已自动忽略常见产品/模型品牌名如 `Antigravity CLI`、`Gemini Neon High` 等）。
  4. `⬇️ 立即更新在线词库（当前：N 条）` — 绕过 10 分钟检查间隔与缓存，立即拉取并热应用最新 `dict/zh-CN.json`。

## 维护与发布流程

- **只更新词条（不升 `@version`）**：
  1. 编辑 `dict/zh-CN.json`（可按需更新 `updatedAt` 字段），保持 `antigravity-zh-cn.user.js` 的 `@version` 不变。
  2. 运行校验：`node scripts/verify-and-sync.mjs`。
  3. 提交并推送至 `main`，已安装脚本的浏览器会自动或手动热更新词库。
- **修改脚本逻辑（需升 `@version`）**：
  1. 修改 `antigravity-zh-cn.user.js` 并递增 `@version`。
  2. 运行 `node --check antigravity-zh-cn.user.js` 和 `node scripts/verify-and-sync.mjs --sync`。
  3. 提交并推送至 `main`，GitHub Actions CI 校验通过后 Tampermonkey 客户端即可更新脚本本体。

## License

[MIT](./LICENSE)
