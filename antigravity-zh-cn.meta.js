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
