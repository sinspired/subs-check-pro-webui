// admin.js

/**
 * @typedef {Object} WindowWithSfetch
 * @property {(input: RequestInfo, init?: RequestInit) => Promise<Response>} sfetch
 */

/** @type {Window & WindowWithSfetch} */
const w = window;

import { initConfigForm, renderConfigForm, collectConfigForm, invalidateReportCache } from './config-form.js';
import { initQuickPreview } from './cfg-quickpreview.js';

; (function () {
  'use strict'

  // ==================== 常量定义 ====================
  const API = {
    status: '/api/status',
    logs: '/api/logs',
    config: '/api/config',
    version: '/api/version',
    trigger: '/api/trigger-check',
    forceClose: '/api/force-close',
    singboxVersions: '/api/singbox-versions',
    publicVersion: '/admin/version',
    analysis: '/api/analysis-report'
  }

  // --- 动态轮询配置 ---
  const STATUS_INTERVAL_FAST = 800 // 检测中：状态刷新 0.8秒
  const STATUS_INTERVAL_SLOW = 3000 // 空闲时：状态刷新 3秒

  const LOG_INTERVAL_FAST = 1000 // 检测中：日志刷新 1秒
  const LOG_INTERVAL_SLOW = 3000 // 空闲时：日志刷新 3秒

  const MAX_LOG_LINES = 300
  const MAX_FAILURE_DURATION_MS = 10000
  const ACTION_CONFIRM_TIMEOUT_MS = 600000

  /**
   * openInternalURL: 桌面端通过 /gui/popup 打开内部页面；
   * 安卓端直接跳转 fullURL；
   * 浏览器环境用 window.open。
   * @param {string} path   相对路径，如 '/files'
   * @param {string} [size] 窗口尺寸：tiny/small/medium/large/extraLarge/wide，默认 medium
   */
  function openInternalURL(path, size) {
    const theme = document.documentElement.getAttribute('data-theme') || 'light'
    const separator = path.includes('?') ? '&' : '?'
    const pathWithTheme = path + separator + 'theme=' + theme

    if (window.__WAILS_ANDROID_GUI) {
      path = path + ".html"
    }

    if (window.__WAILS_GUI?.baseURL) {
      const fullURL = window.__WAILS_GUI.baseURL.replace(/\/$/, '') + pathWithTheme

      if (window.__WAILS_ANDROID_GUI) {
        window.location.href = path
        return
      } else {
        // 桌面环境：走 /gui/popup
        let qs = '/gui/popup?url=' + encodeURIComponent(fullURL)
        if (size) qs += '&size=' + encodeURIComponent(size)
        fetch(qs).catch(() => { })
        return
      }
    } else {
      // 普通浏览器环境
      window.open(pathWithTheme, '_blank', 'noopener,noreferrer')
    }
  }


  // ==================== DOM 元素缓存 ====================
  const $ = s => document.querySelector(s)
  // ── 版本号元素分组 ──────────────────────────────────────────────
  // 侧边栏组（post-auth，行内角标 B）
  const sidebarVersionEls = {
    versionInline: $('#versionInline'),
    versionInlineAnalysis: $('#versionInline-analysis'),
  }
  // 小屏顶栏（与 .version-badge 共用绝对角标 A，pre-auth 即可见）
  const versionInlineMobileEl = $('#versionInline-mobile')

  function applyToSidebarVersionEls(action) {
    Object.values(sidebarVersionEls).forEach(el => { if (el) action(el) })
  }
  const els = {
    statusEl: $('#status'),
    logContainer: $('#logContainer'),
    versionBadge: $('#version-badge'),
    versionLogin: $(`#version-login`),
    toggleBtn: $('#btnToggleCheck'),
    logsCardTitle: $('#logsCardTitle'),
    downloadLogsBtn: $('#downloadLogsBtn'),
    clearLogsBtn: $(`#clearLogsBtn`),
    refreshLogsBtn: $('#refreshLogs'),
    saveCfgBtn: $('#saveCfg'),
    reloadCfgBtn: $('#reloadCfg'),
    configEditor: $('#configEditor'),
    editorContainer: $('#editorContainer'),
    progressBar: $('#progress'),
    progressText: $('#progressText'),
    progressPercentTitle: $(`#progressPercentTitle`),
    successTitle: $(`#successTitle`),
    successText: $('#successText'),
    progressPercent: $('#progressPercent'),
    subStoreBtn: $('#sub-store'),
    subStoreBtnMobile: $('#btnSubStore'),
    fileManagerBtn: $('#file-manager'),
    btnFiles: $('#btnFiles'),
    analysisBtn: $('#analysisBtn'),
    btnAnalysis: $('#btnAnalysis'),
    projectInfoBtn: $('#project-info'),
    projectInfoText: $('#project-info-text'),
    btnProjectInfo: $('#btnProjectInfo'),
    downloadLogsBtnSide: $('#downloadLogsBtnSide'),
    searchBtn: $('#searchBtn'),
    logoutBtn: $('#logoutBtn'),
    logoutBtnMobile: $('#btnlogoutMobile'),
    logoutText: $('#logoutText'),
    siderBarCheckupdate: $('#siderBarCheckupdate'),
    openEditorBtn: $('#openEditor'),
    themeToggleBtn: $('#mainThemeToggle'),
    sidebarThemeToggle: $('#sidebarThemeToggle'),
    iconMoon: $('#iconMoon'),
    iconSun: $('#iconSun'),
    iconSystem: $('#iconSystem'),
    sidebarIconMoon: $('#sidebarIconMoon'),
    sidebarIconSun: $('#sidebarIconSun'),
    sidebarIconSystem: $('#sidebarIconSystem'),
    projectMenu: $('#projectMenu'),
    githubMenuBtn: $('#githubMenuBtn'),
    dockerMenuBtn: $('#dockerMenuBtn'),
    telegramMenuBtn: $('#telegramMenuBtn'),
    githubUrlBtn: $('#githubUrlBtn'),
    dockerUrlBtn: $('#dockerUrlBtn'),
    telegramUrlBtn: $('#telegramUrlBtn'),
    lastCheckTime: $('#lastCheckTime'),
    lastCheckDuration: $('#lastCheckDuration'),
    lastCheckTotal: $('#lastCheckTotal'),
    lastCheckAvailable: $('#lastCheckAvailable'),
    historyPlaceholder: $('#historyPlaceholder'),
    historyTitle: $('#history-title'),
    historyLine: $(`#history-line`),
    analysisCard: $('#analysisCard'),
    analysisSummary: $('#analysisSummary'),

    toggleEditorModeBtn: $('#toggleEditorMode'),
    cfgTabBar: $('#cfgTabBar'),
    cfgPanelsWrap: $('#cfgPanels'),
    editorWrapper: $('#editorWrapper'),
    toastContainer: document.getElementById('toastContainer') || createToastContainer()

  }

  // ==================== 全局状态 ====================
  let sessionKey = null
  let logoutInProgress = false
  let timers = { logs: null, status: null }

  // 动态间隔控制
  let currentStatusInterval = STATUS_INTERVAL_SLOW
  let currentLogInterval = LOG_INTERVAL_SLOW

  let lastLogLines = []
  let logsPollRunning = false
  let statusPollRunning = false
  let _wasChecking = false;

  let apiFailureCount = 0
  let firstFailureAt = null

  let actionState = 'unknown'
  let actionInFlight = false

  let lastCheckInfo = null
  let checkStartTime = null
  let codeMirrorView = null
  let editorMode = 'form'   // 'form' | 'yaml'  — 当前视图模式
  let _rawConfigYaml = ''     // 保存最近一次加载的原始 YAML 字符串（含注释）

  // 全局状态缓存，用于防止重复渲染详细摘要
  let cachedHistoryData = null
  let cachedSummaryText = null
  let isPageVisible = !document.hidden
  let _scrollRafId = 0
  let _summaryMapRaf = 0
  let _currentUIState = ''

  /* ── 解锁平台品牌色映射 ── */
  const PLATFORM_COLORS = {
    'Netflix': 'var(--unlock-netflix)', 'netflix': 'var(--unlock-netflix)',
    'YouTube': 'var(--unlock-youtube)', 'youtube': 'var(--unlock-youtube)',
    'Disney+': 'var(--unlock-disney)', 'disney': 'var(--unlock-disney)', 'disney+': 'var(--unlock-disney)',
    'TikTok': 'var(--unlock-tiktok)', 'tiktok': 'var(--unlock-tiktok)',
    'GPT+': 'var(--unlock-gpt)',
    'GPT': 'var(--unlock-gpt)',
    'Gemini': 'var(--unlock-gemini)', 'gemini': 'var(--unlock-gemini)',
    'Copilot': 'var(--unlock-copilot)', 'copilot': 'var(--unlock-copilot)', 'Copilotˀ': 'var(--unlock-copilot)',
    'iprisk': 'var(--unlock-iprisk)',
    'x': 'var(--unlock-x)',
    'openai': 'var(--unlock-openai)',
    'Spotify': 'var(--unlock-spotify)', 'spotify': 'var(--unlock-spotify)',
    'Muse': 'var(--unlock-muse)', 'muse': 'var(--unlock-muse)', 'Muse AI': 'var(--unlock-muse)',
    'Claude': 'var(--unlock-claude)', 'claude': 'var(--unlock-claude)', 'Claudeˀ': 'var(--unlock-claude)',
  };

  function platformColor(name, category = 'media') {
    if (PLATFORM_COLORS[name]) return PLATFORM_COLORS[name];
    return category === 'ai'
      ? 'var(--unlock-ai-fallback)'
      : 'var(--unlock-media-fallback)';
  }

  const colors = Object.fromEntries(
    Object.keys(PLATFORM_COLORS).map(name => [name, platformColor(name)])
  );

  // ==================== 核心工具函数 ====================

  /**
   * 自定义风格的确认弹窗 (替代默认 confirm)
   * @param {string} msg 提示文本
   * @param {string} type 弹窗类型: 'warn' | 'info'
   * @returns {Promise<boolean>}
   */
  function showConfirm(msg, type = 'warn') {
    return new Promise((resolve) => {
      const existing = document.getElementById('customConfirmOverlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'customConfirmOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:999999;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.25s ease;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);';

      const card = document.createElement('div');
      card.className = 'card';
      card.style.cssText = 'width:88%;max-width:320px;padding:24px 24px 20px;position:relative;transform:translateY(15px) scale(0.95);transition:all 0.3s cubic-bezier(0.16, 1, 0.3, 1);display:flex;flex-direction:column;gap:18px;box-shadow:var(--glass-shadow);border:1px solid var(--border);background:var(--card);text-align:center;';

      const iconColor = type === 'warn' ? 'var(--warning)' : 'var(--accent)';
      const iconSvg = type === 'warn'
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="${iconColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:36px;height:36px;margin:0 auto;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="${iconColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:36px;height:36px;margin:0 auto;"><circle cx="12" cy="12" r="10"></circle><path d="M9 12l2 2 4-4"></path></svg>`;

      card.innerHTML = `
        ${iconSvg}
        <div style="font-size:15px;font-weight:600;color:var(--fg);letter-spacing:0.5px;line-height:1.5;">${msg}</div>
        <div style="display:flex;gap:12px;justify-content:center;margin-top:6px;">
          <button id="confirmCancelBtn" class="btn" style="flex:1;background:var(--input-bg);color:var(--muted);border:none;">取消</button>
          <button id="confirmOkBtn" class="btn" style="flex:1;background:var(--accent);color:#fff;border:none;">确定</button>
        </div>
      `;

      overlay.appendChild(card);
      document.body.appendChild(overlay);

      requestAnimationFrame(() => {
        overlay.style.opacity = '1';
        card.style.transform = 'translateY(0) scale(1)';
      });

      const close = (result) => {
        overlay.style.opacity = '0';
        card.style.transform = 'translateY(10px) scale(0.95)';
        setTimeout(() => overlay.remove(), 250);
        resolve(result);
      };

      card.querySelector('#confirmCancelBtn').onclick = () => close(false);
      card.querySelector('#confirmOkBtn').onclick = () => close(true);
    });
  }

  /**
 * 切换表单 / YAML 编辑器视图
 * 使用 document.getElementById 而不依赖 els，避免引用失效
 */
  function switchEditorMode(mode) {
    editorMode = mode
    const isForm = (mode === 'form')

    // 分段按钮高亮
    document.querySelectorAll('.cfg-mode-btn[data-mode]').forEach(btn =>
      btn.classList.toggle('active', btn.dataset.mode === mode)
    )

    // Tab 导航栏 / 表单面板 / YAML 编辑器
    const tabBar = document.getElementById('cfgTabBar')
    const panels = document.getElementById('cfgPanels')
    const edWrap = document.getElementById('editorWrapper')
    if (tabBar) tabBar.style.display = isForm ? '' : 'none'
    if (panels) panels.style.display = isForm ? '' : 'none'
    if (edWrap) edWrap.style.display = isForm ? 'none' : ''

    // 搜索按钮
    const srchBtn = document.getElementById('searchBtn')
    if (srchBtn) {
      srchBtn.style.display = isForm ? 'none' : ''
      srchBtn.disabled = !sessionKey
    }

    if (isForm) {
      // ★ Bug 修复：切到表单时，从编辑器当前内容重渲，保证数据最新
      const src = (codeMirrorView ? codeMirrorView.state.doc.toString() : '') || _rawConfigYaml
      if (src) {
        _rawConfigYaml = src
        try { renderConfigForm(window.YAML.parse(src)) }
        catch (e) { console.warn('表单渲染失败:', e) }
      }
    } else {
      // 切到 YAML：填充最新原始串（含注释）
      if (_rawConfigYaml) {
        codeMirrorView ? setEditorContent(_rawConfigYaml) : initCodeMirror(_rawConfigYaml)
        if (codeMirrorView?.scrollDOM) codeMirrorView.scrollDOM.scrollTop = 0
      }
    }
  }
  /**
   * 创建并返回 Toast 容器
   * @returns {HTMLDivElement} Toast 容器元素
   */
  function createToastContainer() {
    const c = document.createElement('div')
    c.id = 'toastContainer'
    document.body.appendChild(c)
    return c
  }

  /**
   * 安全操作 localStorage (读/写/删)
   * @param {string} key 键名
   * @param {string|null|undefined} [value] 值；undefined=读，null=删，其他=写
   * @returns {string|null} 获取的值或 null
   */
  function safeLS(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key)
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch (e) {
      return null
    }
  }

  /**
   * 显示 Toast 消息
   * @param {string} msg 提示文本
   * @param {string} [type='info'] 消息类型 (info/success/warn/error)
   * @param {number} [timeout=3000] 显示时长 (毫秒)
   * @returns {void}
   */
  function showToast(msg, type = 'info', timeout = 3000) {
    const c = els.toastContainer
    if (!c) return
    const el = document.createElement('div')
    el.className = 'toast ' + (type || 'info')
    const ico = document.createElement('span')
    ico.className = 'icon'
    el.appendChild(ico)
    const t = document.createElement('div')
    t.style.flex = '1'
    t.textContent = msg
    el.appendChild(t)
    const bar = document.createElement('div')
    bar.className = 'progress-bar'
    bar.style.animationDuration = timeout + 'ms'
    el.appendChild(bar)
    c.appendChild(el)
    setTimeout(() => {
      el.style.opacity = '0'
      el.style.transform = 'translateX(6px)'
    }, timeout)
    setTimeout(() => {
      try {
        c.removeChild(el)
      } catch (e) { }
    }, timeout + 420)
  }

  /**
       * 渲染 Cloudflare 路由映射建议弹窗
       * @param {boolean} isLegacy 是否为旧版兼容模式
       * @param {string} subStorePath Sub-Store路径
       * @param {string} subStorePort Sub-Store端口
       * @param {boolean} allowDismiss 是否允许显示"以后提醒/不再提醒"记忆按钮
       * @param {string} [customBaseUrl] 自定义公网入口地址（若有）
       */
  function showCfTunnelRouteWarning(isLegacy, subStorePath = '', subStorePort = '8299', allowDismiss = false, customBaseUrl = '') {
    return new Promise((resolve) => {
      if (document.getElementById('cfTunnelWarnOverlay')) return resolve(false);

      const hostname = window.location.hostname;
      const parts = hostname.split('.');
      const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(hostname);

      let rootDomain = '你的域名.com';
      if (!isIp && parts.length >= 2) {
        rootDomain = parts.length > 2 ? parts.slice(1).join('.') : hostname;
      }

      const overlay = document.createElement('div');
      overlay.id = 'cfTunnelWarnOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);z-index:99999;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.25s ease;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);';

      const modal = document.createElement('div');
      modal.className = 'card';
      modal.style.cssText = 'width:92%;max-width:480px;padding:24px;position:relative;transform:translateY(15px);transition:transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);display:flex;flex-direction:column;gap:18px;box-shadow:var(--glass-shadow);border:1px solid var(--border);';

      const incyLink = '<a href="https://incy.cc/" target="_blank" style="color:var(--accent);text-decoration:none;font-weight:600;">INCY</a>';

      // 优化网络预检失败的文案（兼容自定义公网入口探测失败场景）
      const desc = isLegacy
        ? `原订阅管理子域名 <b style="color:var(--accent);">sub_store_for_subs_check</b> 包含下划线，不符合 RFC 规范，会导致 ${incyLink} 等代理软件无法拉取订阅。`
        : customBaseUrl
          ? `自定义公网入口 <b style="color:var(--accent);word-break:break-all;">${escapeHtml(customBaseUrl)}</b> 及默认路由网络预检均失败。可能因跨域策略(CORS)、路由未生效，或因网络波动/广告拦截导致探测被阻断。如果您确定入口可用，请直接继续。`
          : `网络预检失败。可能未设置专属路由，或因网络波动/广告拦截导致探测被阻断。如果您确定已设置映射，请直接继续。`;

      // 无论何种情况，都提供【取消】和【强行继续】的选项
      const actionButtons = `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:0 4px;margin-top:4px;">
          <button id="cfNeverBtn" style="background:none;border:none;color:var(--muted);font-size:12px;cursor:pointer;text-decoration:underline;">已设置，不再提醒</button>
          <div style="display:flex;gap:16px;">
            <button id="cfCloseBtn" style="background:none;border:none;color:var(--muted);font-size:13px;cursor:pointer;">取消</button>
            <button id="cfContinueBtn" style="background:none;border:none;color:var(--accent);font-size:13px;font-weight:700;cursor:pointer;">强行继续</button>
          </div>
        </div>
      `;

      modal.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-alert-triangle"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          <span style="font-size:16px;font-weight:800;letter-spacing:0.5px;">路由映射建议</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;">
          <p style="font-size:12px;color:var(--fg);opacity:0.55;line-height:1.6;margin:0;">
            ${desc}
          </p>
          <p style="font-size:13px;color:var(--fg);opacity:0.85;line-height:1.6;margin:0;">
            请在 Cloudflare Tunnel 添加以下 <b>HTTP</b> 映射：
          </p>
        </div>

        <div style="background:var(--input-bg);border:1px solid var(--border);border-radius:12px;overflow:hidden;font-family:var(--font-code);font-size:12px;">
          <table style="width:100%;border-collapse:collapse;text-align:left;">
            <thead style="background:color-mix(in srgb, var(--fg) 5%, transparent);color:var(--muted);">
              <tr>
                <th style="padding:8px 12px;font-weight:600;font-size:11px;">应用程序路由</th>
                <th style="padding:8px 12px;font-weight:600;font-size:11px;">服务</th>
              </tr>
            </thead>
            <tbody style="color:var(--fg);">
              <tr style="border-bottom:1px solid var(--border);">
                <td style="padding:10px 12px;word-break:break-all;"><span style="color:var(--accent);font-weight:600;">scp-store</span>.${rootDomain}</td>
                <td style="padding:10px 12px;color:var(--success);">localhost:${subStorePort}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;gap:10px;">
             <button id="cfGoBtn" class="btn" style="flex:1.2;background:var(--accent);color:#fff;border:none;font-weight:600;height:38px;">前往 Cloudflare</button>
             <button id="cfWikiBtn" class="btn" style="flex:1;height:38px;">查看文档</button>
          </div>
          ${actionButtons}
        </div>
      `;

      overlay.appendChild(modal);
      document.body.appendChild(overlay);
      requestAnimationFrame(() => { overlay.style.opacity = '1'; modal.style.transform = 'translateY(0)'; });

      const closeOverlay = (result) => {
        overlay.style.opacity = '0';
        modal.style.transform = 'translateY(10px)';
        setTimeout(() => { overlay.remove(); resolve(result); }, 250);
      };

      document.getElementById('cfWikiBtn').onclick = () => window.open('https://sinspired.github.io/subs-check-pro/docs/Cloudflare-Tunnel', '_blank');
      document.getElementById('cfGoBtn').onclick = () => window.open('https://one.dash.cloudflare.com/', '_blank');

      // 绑定新的按钮交互
      document.getElementById('cfContinueBtn').onclick = () => closeOverlay(true);
      document.getElementById('cfCloseBtn').onclick = () => closeOverlay(false);
      document.getElementById('cfNeverBtn').onclick = () => {
        localStorage.setItem('scp_cftunnel_warn_forever', 'true');
        closeOverlay(true); // 记录状态并强行继续
      };
    });
  }

  /**
     * 检查是否需要显示路由映射的预检弹窗
     */
  function checkAndShowRouteWarning(status, path, port, customBaseUrl = '') {
    if (localStorage.getItem('scp_cftunnel_warn_forever') === 'true') return;
    const dismissedAt = localStorage.getItem('scp_cftunnel_warn_dismissed');
    if (dismissedAt && (Date.now() - parseInt(dismissedAt, 10) < 24 * 60 * 60 * 1000)) return;

    // 从预检或兼容模式调用的弹窗，允许显示记忆按钮 (true)
    showCfTunnelRouteWarning(status === 'legacy', path, port, true, customBaseUrl);
  }

  /**
   * 检查是否需要显示兼容模式的弹窗
   */
  function checkAndShowLegacyWarning(path, port) {
    if (localStorage.getItem('scp_cftunnel_warn_forever') === 'true') return;
    const dismissedAt = localStorage.getItem('scp_cftunnel_warn_dismissed');
    if (dismissedAt && (Date.now() - parseInt(dismissedAt, 10) < 24 * 60 * 60 * 1000)) return;
    showCfTunnelRouteWarning(true, path, port);
  }

  /**
   * 转义 HTML 字符串
   * @param {string} s 原始字符串
   * @returns {string} 转义后的安全字符串
   */
  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
  }

  /**
   * 延迟执行
   * @param {number} ms 毫秒数
   * @returns {Promise<void>} Promise 延迟
   */
  function sleep(ms) {
    return new Promise(res => setTimeout(res, ms))
  }

  // ==================== 状态栏与历史区渲染 ====================

  // 定义带旋转动画的 SVG 图标 (用于状态栏，动画样式位于 admin.css)
  const STATUS_SPINNER = `
    <svg class="status-spinner-simple" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
  `

  // 定义带旋转动画的 SVG 图标,用于检测任务
  const checking_SPINNER = `
    <svg class="status-spinner-checking" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
    </svg>
  `

  /**
   * 从日志解析订阅统计数据
   * @param {string[]} logs 日志数组
   * @returns {Object|null} 包含 local/remote/history/total 的统计信息或 null
   */
  function parseSubStats(logs) {
    if (!logs || !logs.length) return null

    const MAX_DELAY_MS = 5000 // 时间窗口兜底值
    const now = Date.now()

    // 倒序遍历寻找订阅数据
    for (let i = logs.length - 1; i >= 0; i--) {
      const line = logs[i]

      // 1. 查找目标：订阅统计行
      if (line.includes('订阅数量') && line.includes('总计')) {
        let isValid = false

        // --- [验证逻辑 A]：通过日志上下文验证---
        // 从当前行(i) 往前倒推，寻找“启动任务”的标志
        for (let j = i - 1; j >= 0; j--) {
          const prevLine = logs[j]
          // 如果在订阅数据之前找到了启动标志，说明这条数据属于当前正在运行的任务
          if (
            prevLine.includes('手动触发检测') ||
            prevLine.includes('启动检测任务') ||
            line.includes('开始检测') ||
            line.includes('配置文件读取成功')
          ) {
            isValid = true
            break
          }
          // 如果在找到启动标志前，先遇到了“检测完成”，说明这条订阅数据是上一次任务的遗留
          if (prevLine.includes('检测完成')) {
            isValid = false
            break
          }
        }

        // --- [验证逻辑 B]：通过时间验证 (兜底) ---
        // 如果日志被截断找不到启动标志，或者刚刷新页面，则检查时间是否在允许范围内
        if (!isValid) {
          const timeMatch = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/)
          if (timeMatch) {
            const logTimeStr = timeMatch[1].replace(/-/g, '/')
            const logTime = new Date(logTimeStr).getTime()
            // 只有当数据非常新鲜 (5秒内) 才认为是有效的
            if (now - logTime <= MAX_DELAY_MS) {
              isValid = true
            }
          }
        }

        // 如果验证未通过，跳过此行，继续往旧日志找（虽然一般情况下一条不对后面的也不对，但逻辑上跳过更严谨）
        // 或者直接 return null 认为无有效数据
        if (!isValid) return null

        // --- 提取数据 ---
        const getVal = regex => {
          const m = line.match(regex)
          return m ? m[1] : null
        }

        return {
          local: getVal(/本地=(\d+)/),
          remote: getVal(/远程=(\d+)/),
          history: getVal(/历史=(\d+)/),
          total: getVal(/总计.*?=(\d+)/) || getVal(/去重=(\d+)/)
        }
      }

      // 如果在找到数据前就先碰到了启动标志，说明还没运行到数据输出那一步
      if (
        line.includes('手动触发检测') ||
        line.includes('启动检测任务') ||
        line.includes('开始检测') ||
        line.includes('配置文件读取成功')
      ) {
        return null
      }
    }
    return null
  }

  /**
   * 从日志中寻找当前正在进行的任务的开始时间
   * @param {string[]} logs 日志数组
   * @returns {number|null} 时间戳 (ms) 或 null
   */
  function findActiveTaskStartTime(logs) {
    if (!logs || !logs.length) return null

    // 倒序查找最近的一次启动标志
    for (let i = logs.length - 1; i >= 0; i--) {
      const line = logs[i]
      // 如果先遇到了“检测完成”，说明没有正在运行的任务，或者任务已结束
      if (line.includes('检测完成') || line.includes('启动检测任务')) {
        return null
      }

      if (line.includes('开始检测')) {
        const timeMatch = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/)
        if (timeMatch) {
          // 兼容性处理：将 - 替换为 / 以确保 Safari 等浏览器能正确解析
          const timeStr = timeMatch[1].replace(/-/g, '/')
          const ts = new Date(timeStr).getTime()
          if (!isNaN(ts)) return ts
        }
      }
    }
    return null
  }

  /**
   * 恢复历史区域 UI (当离开 Prepare 阶段时调用)
   * 负责：恢复标题、隐藏准备数据行、显示正常历史数据行
   */
  function restoreHistoryTitle() {
    // 1. 恢复标题文字
    if (els.historyTitle) {
      els.historyTitle.textContent = '上次检测'
    }

    // 2. 隐藏订阅获取阶段的临时数据行
    const prepLine = document.getElementById('prepare-line')
    if (prepLine) {
      prepLine.style.display = 'none'
    }

    // 不操作 historyLine，也不重置 _lastKey。
    // historyLine 的显示状态完全交由 showLastCheckResult 管理：
    // - hideLastCheckResult（整体隐藏时）会重置 _lastKey，确保恢复时能重新渲染
    // - 平时轮询时 _lastKey 保持有效，showLastCheckResult 直接跳过，无闪烁
  }

  // ==================== API 通信 ====================

  /**
 * 通用安全解析函数
 * @param {string|Object} input 原始数据
 * @returns {Object|string} 解析后的对象或原始字符串
 */
  function safeParse(input) {
    if (typeof input !== 'string') return input

    const clean = input.replace(/^\uFEFF/, '').trim()

    // 如果看起来是 JSON，直接用 JSON.parse（更快）
    if (/^[\[{]/.test(clean)) {
      try {
        return JSON.parse(clean)
      } catch (e) {
        console.warn("JSON 解析失败，尝试 YAML", e)
      }
    }

    // 否则尝试 YAML
    try {
      return window.YAML.parse(clean)
    } catch (e) {
      console.warn("YAML 解析失败，返回原始字符串", e)
      showToast(`API 返回数据解析失败，返回原始文本`, "error")
      return clean
    }
  }

  /**
   * 安全请求封装
   * @param {string} url   请求地址（相对路径，如 /api/config）
   * @param {Object} [opts] fetch 配置项
   * @returns {Promise<Object>} 包含 ok、status、payload、error
   */
  async function sfetch(url, opts = {}) {
    if (!sessionKey) {
      doLogout('未认证：请登录或输入 API 密钥')
      return { ok: false, status: 401, error: '未认证' }
    }

    // ── 安卓 Wails GUI 环境：改走 Go 原生绑定（window.WailsBridge.APIProxy）──
    // 根因：Android 的 WebResourceRequest API 从未暴露过 POST 请求体，任何经由
    // shouldInterceptRequest 拦截转发的 POST 请求，到达 Go 侧时 body 必然是空的
    // （EOF）。window.WailsBridge.APIProxy 是通过 Wails 原生 JS↔Go 桥
    // （$Call.ByID）直接传参调用的，从始至终不是一次被拦截的网络请求，body 能
    // 完整送达。桌面端 / 普通浏览器不受此限制影响，继续走原来的 fetch。
    if (window.__WAILS_ANDROID_GUI && window.WailsBridge?.APIProxy) {
      try {
        const method = (opts.method || 'GET').toUpperCase()
        const body = opts.body
          ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body))
          : ''
        const raw = await window.WailsBridge.APIProxy(method, url, body)
        const parsed = JSON.parse(raw)
        const status = parsed.status ?? 0
        const payload = safeParse(parsed.body ?? '')

        if (status === 401) {
          doLogout('未授权：API Key 错误或已失效')
          return { ok: false, status: 401, payload }
        }
        if (status >= 200 && status < 300) {
          resetApiFailures()
          return { ok: true, status, payload }
        }
        handleApiFailure()
        return { ok: false, status, payload }
      } catch (e) {
        handleApiFailure()
        return { ok: false, error: e }
      }
    }

    opts.headers = { ...opts.headers, 'X-API-Key': sessionKey }
    try {
      const r = await fetch(url, opts)
      const ct = r.headers.get('content-type') || ''
      const text = await r.text()
      const payload = safeParse(text)

      if (r.status === 401) {
        doLogout('未授权：API Key 错误或已失效')
        return { ok: false, status: 401, payload }
      }
      if (r.ok) {
        resetApiFailures()
        return { ok: true, status: r.status, payload }
      }
      handleApiFailure()
      return { ok: false, status: r.status, payload }
    } catch (e) {
      handleApiFailure()
      return { ok: false, error: e }
    }
  }

  function handleApiFailure() {
    apiFailureCount++
    if (!firstFailureAt) firstFailureAt = Date.now()
    if (
      firstFailureAt &&
      Date.now() - firstFailureAt >= MAX_FAILURE_DURATION_MS
    ) {
      doLogout('连续无法连接 API 超过 10 秒')
    }
  }

  function resetApiFailures() {
    apiFailureCount = 0
    firstFailureAt = null
  }

  // ==================== 轮询控制 (全动态变速) ====================

  function startPollers() {
    if (!sessionKey || !isPageVisible) return
    startLogPoller()
    if (!timers.status) {
      const statusLoop = async () => {
        if (!sessionKey || !isPageVisible) { timers.status = null; return }
        if (!statusPollRunning) {
          await loadStatus().catch(() => { })
        }
        if (sessionKey && isPageVisible) {
          timers.status = setTimeout(statusLoop, currentStatusInterval)
        } else {
          timers.status = null
        }
      }
      statusLoop()
    }
  }

  function stopPollers() {
    if (timers.status) {
      clearTimeout(timers.status)
      timers.status = null
    }
    if (timers.logs) {
      clearTimeout(timers.logs)
      timers.logs = null
    }
  }

  function startLogPoller() {
    if (timers.logs || !isPageVisible) return
    const logLoop = async () => {
      if (!sessionKey || !isPageVisible) { timers.logs = null; return }
      if (!logsPollRunning) {
        await loadLogsIncremental(true).catch(() => { })
      }
      if (sessionKey && isPageVisible) {
        timers.logs = setTimeout(logLoop, currentLogInterval)
      } else {
        timers.logs = null
      }
    }
    logLoop()
  }

  function handleVisibilityChange(visible) {
    const next = !!visible
    if (isPageVisible === next) return
    isPageVisible = next

    if (!next) {
      stopPollers()
      if (_scrollRafId) { cancelAnimationFrame(_scrollRafId); _scrollRafId = 0 }
      if (_summaryMapRaf) { cancelAnimationFrame(_summaryMapRaf); _summaryMapRaf = 0 }
      _summaryMapInstance?.pause?.()
      return
    }

    if (!sessionKey) return
    loadStatus().catch(() => { })
    loadLogsIncremental(true).catch(() => { })
    startPollers()

    // 若摘要卡片与地理分布区均处于展开状态，恢复地图动画
    const summaryCard = $('#analysisSummaryCard')
    const geoSection = summaryCard?.querySelector('#smr-geo-section')
    if (summaryCard && !summaryCard.classList.contains('collapsed') && geoSection?.classList.contains('smr-sub-open')) {
      _summaryMapInstance?.resume?.()
    }
  }

  document.addEventListener('visibilitychange', () => {
    handleVisibilityChange(!document.hidden)
  })
  window.addEventListener('pagehide', stopPollers)

  // ==================== 业务逻辑 ====================

  /**
   * 加载并更新检测状态。
   *
   * 该函数会轮询后端接口获取当前检测任务的状态，
   * 并根据返回数据动态调整 UI（状态栏、进度条、历史区等）。
   * 包含准备阶段、检测阶段和空闲阶段的不同渲染逻辑。
   *
   * @async
   * @returns {Promise<void>} 异步操作，无返回值
   *
   * @example
   * // 在初始化时调用，开始状态轮询
   * await loadStatus();
   */
  async function loadStatus() {
    if (!sessionKey || statusPollRunning) return
    statusPollRunning = true
    try {
      const r = await sfetch(API.status)
      if (!r.ok) {
        if (els.statusEl) {
          els.statusEl.textContent = '获取状态失败'
          els.statusEl.className = 'muted status-label status-error'
        }
        return
      }

      const d = r.payload || {}

      // 将后端推流的数据存为全局变量，供秒开菜单使用
      const prevPublicUrl = window.__scp_subStorePublicUrl;
      const nextPublicUrl = String(d.subStorePublicUrl || '').trim();

      window.__scp_subStoreRunning = !!d.isSubStoreRunning;
      window.__scp_subStorePort = d.subStorePort || '';
      window.__scp_subStorePath = d.subStorePath || '';
      window.__scp_subStorePublicUrl = nextPublicUrl;
      window.__scp_singboxExtra = d.singboxExtra || '';
      window.__scp_singboxLatest = d.singboxLatest || '';

      // 检测中若修改并保存了 subStorePublicUrl，静默失效缓存并重新探测
      if (prevPublicUrl !== undefined && prevPublicUrl !== nextPublicUrl && getBaseUrl._prefetchPromise) {
        getBaseUrl._cacheExpire = 0;
        prefetchShareDomain(true).catch(() => { });
      }

      const checking = !!d.checking
      const fetching = !!d.fetching

      const justFinished = (_wasChecking === true && checking === false);
      _wasChecking = checking; // 更新状态，供下一次轮询比对

      const forceClose = !!d.forceClose
      const successlimited = !!d.successlimited
      const processResults = !!d.processResults

      let realStartTime = null
      if (checking && lastLogLines && lastLogLines.length > 0) {
        realStartTime = findActiveTaskStartTime(lastLogLines)
      }
      if (!realStartTime && checkStartTime) {
        realStartTime = checkStartTime
      }

      // --- 动态调整频率 ---
      if (checking) {
        currentStatusInterval = STATUS_INTERVAL_FAST
        currentLogInterval = LOG_INTERVAL_FAST
      } else {
        currentStatusInterval = STATUS_INTERVAL_SLOW
        currentLogInterval = LOG_INTERVAL_SLOW
      }

      const lastChecked = d.lastCheck && typeof d.lastCheck.total === 'number'

      if (checking) {
        els.logsCardTitle.classList.add('hidden')
        els.downloadLogsBtn?.classList.add('hidden')
        els.clearLogsBtn.classList.add('hidden')
        els.refreshLogsBtn.classList.add('hidden')
        const processed = d.progress || 0
        const total = d.proxyCount || 0

        if (forceClose) {
          if (successlimited || processResults) {
            updateToggleUI('stopping')
          } else {
            updateToggleUI('forcing')
          }
        } else if (successlimited || processResults) {
          updateToggleUI('stopping')
        } else if (fetching) {
          updateToggleUI('preparing')
        } else if (processed === 0 && total === 0) {
          updateToggleUI('preparing')
        } else {
          updateToggleUI('checking')
        }

        // ==================== 阶段 1: 准备阶段 (Progress = 0 且非 fetching) ====================
        // 进度为 0 不代表准备阶段：DNS 补充轮等阶段会重新从 0 开始计数。
        // 只有总数也为 0 时才隐藏进度条，避免把“0/N”误判为“准备中”。
        const isPreparingPhase = processed === 0 && total === 0 && !forceClose && !successlimited && !processResults && !fetching;

        if (isPreparingPhase) {
          switchUIState('preparing')
          showProgressUI(false) // 隐藏进度条，保留 History 面板
          restoreHistoryTitle() // 确保清理掉可能残留的界面影响
        }
        // ==================== 阶段 2: 进度展示阶段 ====================
        else {
          switchUIState('checking')
          showProgressUI(true) // 隐藏 History 面板，显示进度条
          restoreHistoryTitle() // 恢复原有的卡片视图

          // 渲染进度条与基础文本
          updateProgress(
            d.stepName || "检测中",
            total,
            processed,
            d.available || 0,
            d.processed || 0,
            true,
            lastChecked,
            lastCheckInfo,
            realStartTime,
            forceClose,
            successlimited,
            processResults,
            d.eta ?? 0
          )
          hideLastCheckResult() // 确保检测时 History 隐藏
        }

        // === 用缓存解决日志滚动导致的状态栏闪烁与冲突 ===
        if (fetching || (processed === 0 && total === 0)) {
          let stats = parseSubStats(lastLogLines)

          // 如果解析到了新数据，更新缓存；否则尝试读取缓存 (防止日志超100行被截断引发覆盖冲突)
          if (stats) {
            loadStatus.cachedStats = stats;
          } else {
            stats = loadStatus.cachedStats;
          }

          if (stats) {
            let parts = []
            if (stats.local) parts.push(`本地: <span class="history-subs-info">${stats.local}</span>`)
            if (stats.remote) parts.push(`远程: <span class="history-subs-info">${stats.remote}</span>`)
            if (stats.history) parts.push(`历史: <span class="history-subs-info">${stats.history}</span>`)

            if (stats.total) {
              const sumTotal = Number(stats.total) || 0
              const sum = ['local', 'remote', 'history']
                .map(key => Number(stats[key]) || 0)
                .reduce((a, b) => a + b, 0)
              const dupCount = sum > sumTotal ? sum - sumTotal : 0

              if (dupCount) {
                parts.push(
                  `总计: <span class="history-subs-info">${stats.total}</span>` +
                  ` | <span class="history-subs-info-muted">已去重: ${dupCount}</span>`
                )
              } else {
                parts.push(`总计: <span class="history-subs-info">${stats.total}</span>`)
              }
            }
            // 安全覆盖 statusEl
            if (parts.length > 0 && els.statusEl) {
              els.statusEl.innerHTML = `${checking_SPINNER}<span>${d.stepName || '获取'} 丨 ${parts.join(' | ')}</span>`
              els.statusEl.className = 'muted status-label status-prepare'
            }
          } else if (isPreparingPhase && els.statusEl) {
            // 纯准备且还没有日志数据兜底时的显示
            els.statusEl.innerHTML = `${checking_SPINNER}<span>${d.stepName || '准备中'}...</span>`
            els.statusEl.className = 'muted status-label status-prepare'
          }
        }

        if (realStartTime && !checkStartTime) checkStartTime = realStartTime

      } else {
        els.logsCardTitle.classList.remove('hidden')
        els.downloadLogsBtn?.classList.remove('hidden')
        els.clearLogsBtn.classList.remove('hidden')
        els.refreshLogsBtn.classList.remove('hidden')
        // ==================== 空闲状态 ====================
        loadStatus.cachedStats = null; // 检测结束时清空状态缓存

        showProgressUI(false)
        switchUIState('idle')
        updateToggleUI('idle')
        restoreHistoryTitle()

        // 仅在首次加载、检测刚结束、状态摘要变化、或兜底 60 秒才请求全量报告
        const now = Date.now()
        if (!loadStatus.lastReportFetchTime) loadStatus.lastReportFetchTime = 0
        const reportKey = d.lastCheck
          ? `${d.lastCheck.time ?? ''}_${d.lastCheck.total ?? ''}_${d.lastCheck.available ?? ''}`
          : ''
        const reportChanged = reportKey !== '' && loadStatus._lastReportKey !== reportKey
        if (justFinished || !cachedHistoryData || reportChanged || (now - loadStatus.lastReportFetchTime > 60000)) {
          loadStatus._lastReportKey = reportKey
          await syncHistoryFromYaml()
          loadStatus.lastReportFetchTime = now
        }

        // 在检测完成瞬间触发全局无感刷新
        if (justFinished) {
          // 1. 清理 config-form 里的订阅 URL 气泡状态缓存
          if (typeof invalidateReportCache === 'function') invalidateReportCache();

          // 2. 发送全域广播：让独立打开的分析报告页面自动刷新
          localStorage.setItem('scp_report_updated', Date.now().toString());

          showToast('订阅链接评级已更新', 'success', 3000);
        }

        updateProgress(
          d.stepName || "检测中",
          d.proxyCount || 0,
          d.progress || 0,
          d.available || 0,
          d.processed || 0,
          false,
          lastChecked,
          lastCheckInfo,
          null,
          false,
          false,
          false,
          0
        )

        if (els.progressBar && (d.progress === 0 || d.proxyCount === 0)) {
          els.progressBar.value = 0
        }

        if (lastChecked || checkStartTime) {
          checkStartTime = null
        } else if (!lastCheckInfo) {
          showLastCheckResult(null)
        }
      }
    } finally {
      statusPollRunning = false
    }
  }

  /**
   * 提取本次/最近一次检测周期的展示日志，兼顾完整性与前端 DOM 性能
   * @param {string[]} lines 后端返回的原始日志行
   * @param {number} [maxLines=MAX_LOG_LINES] 最大展示行数上限
   * @returns {string[]}
   */
  function extractDisplayLogs(lines, maxLines = MAX_LOG_LINES) {
    if (!Array.isArray(lines) || lines.length === 0) return []

    const isColdStart = l => l.includes('当前版本') && l.includes('Version=')
    const isTaskStart = l => l.includes('手动触发检测') || l.includes('启动检测任务')
    const isTaskEnd = l => l.includes('检测完成')

    let startIdx = -1
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i]
      if (isTaskStart(line)) {
        startIdx = i
        // 向前合并同批触发标志（如 手动触发检测 -> 启动检测任务）或冷启动首行
        for (let j = i - 1; j >= 0; j--) {
          const prev = lines[j]
          if (isTaskEnd(prev)) break
          if (isColdStart(prev)) {
            startIdx = j
            break
          }
          if (isTaskStart(prev)) {
            startIdx = j
          }
        }
        break
      }
      if (isColdStart(line)) {
        startIdx = i
        break
      }
    }

    const sliced = startIdx > 0 ? lines.slice(startIdx) : lines
    return sliced.length > maxLines ? sliced.slice(-maxLines) : sliced
  }

  /**
   * 增量载入日志
   *
   * @param {*} IntervalRun
   * @return {*}
   */
  async function loadLogsIncremental(IntervalRun) {
    if (!sessionKey || logsPollRunning) return
    logsPollRunning = true
    try {
      const r = await sfetch(API.logs)
      if (!r.ok) return

      let lines = []
      const p = r.payload
      if (Array.isArray(p?.logs)) lines = p.logs.map(String)
      else if (typeof p?.logs === 'string') lines = p.logs.split('\n')
      else if (typeof p === 'string') lines = p.split('\n')
      else lines = [JSON.stringify(p)]

      const rawTail = lines
      const newTail = extractDisplayLogs(rawTail, MAX_LOG_LINES)

      if (lastLogLines.length === 0) {
        lastLogLines = newTail
        renderLogLines(lastLogLines, IntervalRun)
        if (!lastCheckInfo) {
          const parsed = parseCheckResultFromLogs(rawTail)
          if (parsed) {
            lastCheckInfo = parsed
            showLastCheckResult(parsed)
          }
        }
        return
      }

      const oldStr = lastLogLines.join('\n')
      const newStr = newTail.join('\n')

      // 内容无任何变化，直接跳过
      if (newStr === oldStr) {
        return
      }

      // 查找 oldLines 尾部与 newTail 头部的最大重叠行数
      let overlap = 0
      const maxOverlap = Math.min(lastLogLines.length, newTail.length)
      for (let k = maxOverlap; k >= 1; k--) {
        let matched = true
        for (let i = 0; i < k; i++) {
          if (lastLogLines[lastLogLines.length - k + i] !== newTail[i]) {
            matched = false
            break
          }
        }
        if (matched) { overlap = k; break }
      }

      if (overlap > 0) {
        const added = newTail.slice(overlap).filter(s => s !== '')
        if (added.length > 0) {
          appendLogLines(added)
          if (added.some(line => line.includes('检测完成'))) {
            const parsed = parseCheckResultFromLogs(rawTail)
            if (parsed) {
              lastCheckInfo = parsed
              showLastCheckResult(parsed)
            }
          }
        }
        lastLogLines = newTail
      } else {
        lastLogLines = newTail
        renderLogLines(lastLogLines, IntervalRun)
      }
    } finally {
      logsPollRunning = false
    }
  }

  // ==================== 进度条逻辑 ====================

  /**
   * 格式化秒数为易读字符串
   */
  function formatDuration(seconds) {
    if (!seconds || seconds < 0) return '...'
    if (seconds > 3600) {
      const h = Math.floor(seconds / 3600)
      const m = Math.round((seconds % 3600) / 60)
      return `${h}小时 ${m}分`
    } else if (seconds >= 60) {
      return Math.round(seconds / 60) + '分钟'
    } else {
      return Math.floor(seconds) + '秒'
    }
  }

  function updateProgress(
    stepName,
    total,
    progressValue,
    available,
    processed,
    checking,
    lastChecked,
    lastCheckData,
    serverStartTime = null,
    forceClose = false,
    successlimited = false,
    processResults = false,
    eta = 0   // 后端提供：-1=计算中, 0=完成/空闲, >0=剩余秒数
  ) {
    // 初始化状态对象（保留，供运行时长 title 使用）
    if (!updateProgress.etaState) {
      updateProgress.etaState = {
        startTime: 0,
        isRunning: false,
      }
    }
    const state = updateProgress.etaState
    const now = Date.now()

    total = Number(total) || 0
    progressValue = Number(progressValue) || 0
    processed = Number(processed) || 0

    // --- 1. 状态管理（保留 startTime 用于 title 显示） ---
    if (checking) {
      if (!state.isRunning ||
        (serverStartTime && Math.abs(state.startTime - serverStartTime) > 1000)) {
        state.isRunning = true
        state.startTime = serverStartTime || now
      }
    } else {
      state.isRunning = false
      state.startTime = 0
    }

    // --- 2. 基础 UI 更新（原样保留） ---
    const pct = total > 0 ? Math.min(100, (progressValue / total) * 100) : 0
    if (els.progressBar) els.progressBar.value = pct
    if (els.progressText) els.progressText.textContent = `${progressValue}/${total}`
    if (els.progressPercentTitle) els.progressPercentTitle.textContent = stepName
    if (els.progressPercent) {
      els.progressPercent.textContent = pct.toFixed(1) + '%'
      els.progressPercent.style.display = processResults ? 'none' : ''
    }

    if (els.successTitle) els.successTitle.textContent = '可用：'
    if (els.successText) {
      els.successText.classList.add('success-highlight')
      els.successText.textContent = available
    }

    // --- 3. ETA 文字（后端值，替换原计算段） ---
    let etaText = ''
    if (forceClose) {
      etaText = '等待检测完成...'
      if (els.statusEl) els.statusEl.className = 'muted status-label status-forcing'
    } else if (successlimited) {
      etaText = '数量达标，正在结束...'
      if (els.statusEl) els.statusEl.className = 'muted status-label status-stopping'
    } else if (checking && total > 0 && processed < total) {
      if (eta === -1) etaText = '计算中...'
      else if (eta > 0) etaText = formatDuration(eta)
      // eta === 0 且仍在检测中：视为后端尚未推送，保持空
    }

    // --- 4. 状态栏文字（原样保留） ---
    if (els.statusEl) {
      if (checking) {
        const runSec = state.startTime ? Math.floor((now - state.startTime) / 1000) : 0
        els.statusEl.title = runSec > 0 ? `已运行: ${runSec}s` : ''

        if (processResults) {
          els.statusEl.innerHTML = `${checking_SPINNER}<span>${etaText}</span>`
          els.statusEl.className = 'muted status-label status-process'
        } else if (forceClose || successlimited) {
          els.statusEl.innerHTML = `${checking_SPINNER}<span>${etaText}</span>`
        } else if (etaText === '计算中...') {
          els.statusEl.innerHTML = `${checking_SPINNER}<span>已启动, 计算剩余时间...</span>`
          els.statusEl.className = 'muted status-label status-calculating'
        } else if (!etaText) {
          if (els.progressPercentTitle) {
            els.progressPercentTitle.textContent = stepName;
          }

          const percentValue = parseFloat(els.progressPercent.textContent) || 0;
          if (stepName.includes("代理")) {
            els.progressPercent.textContent = '';
          }

          els.progressPercent.style.display = '';
          els.statusEl.innerHTML = `<span>${stepName}...</span>`;
          els.statusEl.className = 'muted status-label status-process';

        } else if (etaText) {
          els.statusEl.innerHTML = `${checking_SPINNER}<span>检测中, 预计剩余: ${etaText}</span>`
          els.statusEl.className = 'muted status-label status-checking'
        } else {
          // stage 模式：eta=0 且仍在检测，只显示 spinner + 阶段名
          els.statusEl.innerHTML = `${checking_SPINNER}<span>${stepName}即将完成...</span>`
          els.statusEl.className = 'muted status-label status-checking'
        }
      } else if (lastChecked || (processed >= total && total > 0)) {
        if (els.statusEl.textContent !== '检测完成') {
          els.statusEl.textContent = '检测完成'
          els.statusEl.title = ''
          els.statusEl.className = 'muted status-label status-logged'
        }
      } else {
        if (els.statusEl.textContent !== '空闲') {
          els.statusEl.textContent = '空闲'
          els.statusEl.title = ''
          els.statusEl.className = 'muted status-label status-idle'
        }
      }
    }
  }

  // ==================== 界面辅助函数 ====================

  /**
   *显示隐藏进度信息
   *
   * @param {*} visible
   */
  function showProgressUI(visible) {
    const v = !!visible
    try {
      const progWrapper =
        document.querySelector('#mainContent .progress-wrapper') ||
        document.querySelector('.progress-wrapper')
      const progBarWrap =
        document.querySelector('#mainContent .progress-bar-wrap') ||
        document.querySelector('.progress-bar-wrap')

      if (progWrapper) progWrapper.style.display = v ? 'flex' : 'none'
      if (progBarWrap) progBarWrap.style.display = v ? 'flex' : 'none'
      if (els.historyPlaceholder)
        els.historyPlaceholder.style.display = v ? 'none' : ''
      if (els.historyLine) {
        // 仅当切到进度区时(v=true)强制隐藏；空闲时保持原状，交由 showLastCheckResult 决定显隐
        if (v) els.historyLine.style.display = 'none'
        els.historyLine.classList.add("idle")
      }

      if (!v) {
        if (els.progressBar) els.progressBar.value = 0
          ;[
            'progressText',
            'progressPercent',
            'progressPercentTitle',
            'successTitle'
          ].forEach(k => {
            if (els[k]) els[k].textContent = ''
          })
        if (els.successText) {
          els.successText.classList.remove('success-highlight')
          els.successText.textContent = ''
        }
        // 历史记录由 syncHistoryFromYaml 统一负责渲染，
        // 此处只确保容器可见，不主动写入内容，避免闪烁
        if (els.historyPlaceholder) els.historyPlaceholder.style.display = ''
      } else {
        hideLastCheckResult()
      }
    } catch (e) {
      console.warn(e)
    }
  }

  /**
     * 从 YAML 同步历史数据
     */
  async function syncHistoryFromYaml() {
    if (!sessionKey) return
    try {
      const r = await sfetch(API.analysis)

      if (
        !r.ok ||
        !r.payload ||
        !r.payload.report ||
        r.payload.report.trim() === ''
      ) {
        showLastCheckResult(null)
        const summaryCard = $('#analysisSummaryCard')
        if (summaryCard) {
          summaryCard.style.display = 'none'
          summaryCard.innerHTML = ''
        }
        cachedHistoryData = null
        cachedSummaryText = null
        return
      }

      // 原始文本未变化：数据没变，但 historyLine 可能被 restoreHistoryTitle 隐藏了，
      // 仍需调用 showLastCheckResult 让它根据 _lastKey 决定是否重新显示
      if (cachedHistoryData === r.payload.report) {
        if (lastCheckInfo) showLastCheckResult(lastCheckInfo)
        return
      }
      cachedHistoryData = r.payload.report

      const data = window.YAML.parse(r.payload.report)
      if (!data) {
        showLastCheckResult._lastKey = undefined
        showLastCheckResult(null)
        return
      }

      const info = data.check_info || {}
      const global = data.global_analysis || {}

      const newInfo = {
        lastCheckTime: info.check_time_raw,
        duration: info.check_duration_raw,
        total: info.check_count_raw,
        available: global.alive_count
      }

      const newSummaryString = JSON.stringify(newInfo)
      if (cachedSummaryText !== newSummaryString) {
        showLastCheckResult(newInfo)
        cachedSummaryText = newSummaryString
        lastCheckInfo = newInfo
      } else {
        // 内容相同但 _lastKey 可能被重置，仍需补调
        showLastCheckResult(lastCheckInfo)
      }

      if (data && (data.global_analysis || data.summary)) {
        renderAnalysisSummary(data)
      } else {
        const summaryCard = $('#analysisSummaryCard')
        if (summaryCard) {
          summaryCard.style.display = 'none'
          summaryCard.innerHTML = ''
        }
      }

    } catch (e) {
      console.error('YAML Sync Error:', e)
      showLastCheckResult._lastKey = undefined
      showLastCheckResult(null)
    }
  }


  function switchUIState(state) {
    if (_currentUIState === state) return;
    _currentUIState = state;

    const uis = {
      idle: $('#idleUI'),
      preparing: $('#preparingUI'),
      checking: $('#runningUI'),
      summary: $('#analysisSummaryCard')
    };

    if (uis.idle) uis.idle.style.display = 'none';
    if (uis.preparing) uis.preparing.style.display = 'none';
    if (uis.checking) uis.checking.style.display = 'none';

    if (state === 'idle') {
      if (uis.idle) uis.idle.style.display = 'block';

      // 只有当 summary 内部确实有“非空白”的 HTML 内容时才显示
      // 增加对 children 长度的判断，防止只有换行符
      if (uis.summary && uis.summary.innerHTML.trim() !== "" && uis.summary.children.length > 0) {
        uis.summary.style.display = 'flex';
      } else {
        if (uis.summary) uis.summary.style.display = 'none';
      }
    } else {
      if (uis.summary) uis.summary.style.display = 'none';
      if (state === 'preparing' && uis.preparing) uis.preparing.style.display = 'block';
      if (state === 'checking' && uis.checking) uis.checking.style.display = 'block';
    }
  }

  /**
     * 显示历史检测结果
     */
  function showLastCheckResult(info) {
    if (!els.historyPlaceholder) return

    // 缓存上次的显示状态，相同数据直接跳过，避免无意义 DOM 切换导致闪烁
    const infoKey = info
      ? JSON.stringify({ t: info.lastCheckTime, a: info.available, tot: info.total })
      : 'null'
    if (showLastCheckResult._lastKey === infoKey) return
    showLastCheckResult._lastKey = infoKey

    let notFoundEl = document.getElementById('historyNotFound')
    if (!notFoundEl) {
      notFoundEl = document.createElement('div')
      notFoundEl.id = 'historyNotFound'
      notFoundEl.className = 'muted'
      notFoundEl.style.cssText = 'font-size: 12px; margin-top: 6px; text-align: left; width: 100%;'
      notFoundEl.textContent = '未发现检测记录'
      const summaryContainer = els.historyPlaceholder.querySelector('.history-summary')
      if (summaryContainer) summaryContainer.appendChild(notFoundEl)
    }

    try {
      if (!actionInFlight && actionState !== 'checking') {
        els.historyPlaceholder.style.display = ''

        if (!info) {
          if (els.historyLine) els.historyLine.style.display = 'none'
          notFoundEl.style.display = 'block'
          return
        }

        notFoundEl.style.display = 'none'
        if (els.historyLine) els.historyLine.style.display = 'block'

        function parseDate(str) {
          // 如果字符串里已经有年份 (例如 2025-03-06 14:33)，直接交给 Date 解析
          if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
            return new Date(str.replace(' ', 'T'))
          }

          // 如果是没有年份的格式 MM-DD HH:mm
          const match = str.match(/^(\d{2})-(\d{2}) (\d{2}):(\d{2})$/)
          if (match) {
            const [, month, day, hour, minute] = match
            const year = new Date().getFullYear()
            return new Date(`${year}-${month}-${day}T${hour}:${minute}`)
          }

          // 其他情况尝试直接解析
          return new Date(str.replace(' ', 'T'))
        }

        // 完整时间：2026-03-14 21:30
        const prettyTime = (() => {
          try {
            let dt = info.lastCheckTime ? parseDate(info.lastCheckTime) : null
            return dt && !isNaN(dt)
              ? dt.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
              : (info.lastCheckTime || '-')
          } catch (e) { return info.lastCheckTime || '未知' }
        })()

        // 精简时间：03-14 21:30（去掉年份）
        const prettyTimeShort = (() => {
          try {
            let dt = info.lastCheckTime ? parseDate(info.lastCheckTime) : null
            return dt && !isNaN(dt)
              ? dt.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
              : (info.lastCheckTime || '-')
          } catch (e) { return info.lastCheckTime || '-' }
        })()

        const raw = info.duration
        // 完整用时
        const prettyDuration = (typeof raw === 'number' && raw >= 0)
          ? (raw >= 3600
            ? Math.floor(raw / 60) + ' 分'
            : (raw >= 60
              ? Math.floor(raw / 60) + ' 分 ' + (raw % 60) + ' 秒'
              : raw + ' 秒'))
          : (info.duration || '0')

        // 精简用时：分钟达到 2 位数（≥10分）时不显示秒
        const prettyDurationShort = (typeof raw === 'number' && raw >= 0)
          ? (raw >= 600
            ? Math.floor(raw / 60) + ' 分'         // ≥10分：只显示分
            : (raw >= 60
              ? Math.floor(raw / 60) + ' 分 ' + (raw % 60) + ' 秒'  // 1-9分：显示分秒
              : raw + ' 秒'))
          : (info.duration || '0')

        // 大屏：百万级1位小数，十万级1位小数，万级2位小数
        const prettyTotal = (typeof info.total === 'number')
          ? (info.total >= 1000000
            ? (info.total / 10000).toFixed(1) + '万'   // ≥100万：416.1万
            : (info.total >= 100000
              ? (info.total / 10000).toFixed(2) + '万'  // ≥10万：41.6万
              : info.total))                             // <10万：99999
          : (info.total || '0')

        // 小屏：统一1位小数
        const prettyTotalShort = (typeof info.total === 'number')
          ? (info.total >= 10000
            ? (info.total / 10000).toFixed(1) + '万'
            : info.total)
          : (info.total || '0')

        // ==================== 由 JS 生成完整历史记录 ====================

        const available = info.available ?? 0

        // 大屏：
        // 09/16 05:42 用时 15分20秒 | 总数 22.32万 | 可用 121
        const fullText = `${prettyTime} 用时 ${prettyDuration} | 总数 ${prettyTotal} | 可用 ${available}`

        // 小屏：
        // 09/16 05:42 用时 15分20秒 | 总数 22.3万 | 可用 121
        const shortText = `${prettyTimeShort} 用时 ${prettyDurationShort} | 总数 ${prettyTotalShort} | 可用 ${available}`

        const fullEl = document.querySelector('.history-full')
        const shortEl = document.querySelector('.history-short')

        if (fullEl) {
          fullEl.textContent = ''

          const time = document.createElement('span')
          time.textContent = prettyTime

          const duration = document.createTextNode(` 用时 ${prettyDuration} | 总数 ${prettyTotal} | `)

          const availableEl = document.createElement('span')
          availableEl.style.color = 'var(--success)'
          availableEl.style.fontWeight = '700'
          availableEl.textContent = String(available)

          fullEl.appendChild(time)
          fullEl.appendChild(duration)
          fullEl.appendChild(document.createTextNode('可用 '))
          fullEl.appendChild(availableEl)
        }

        if (shortEl) {
          shortEl.textContent = ''

          const time = document.createElement('span')
          time.textContent = prettyTimeShort

          const duration = document.createTextNode(` 用时 ${prettyDurationShort} | 总数 ${prettyTotalShort} | `)

          const availableEl = document.createElement('span')
          availableEl.style.color = 'var(--success)'
          availableEl.style.fontWeight = '700'
          availableEl.textContent = String(available)

          shortEl.appendChild(time)
          shortEl.appendChild(duration)
          shortEl.appendChild(document.createTextNode('可用 '))
          shortEl.appendChild(availableEl)
        }
      }
    } catch (e) {
      console.error('Render history error:', e)
    }
  }

  let _summaryMapInstance = null;

  /**
   * 结构化渲染分析摘要 - 含迷你地图 & 协议总览
   */
  function renderAnalysisSummary(data) {
    if (_summaryMapRaf) { cancelAnimationFrame(_summaryMapRaf); _summaryMapRaf = 0; }
    if (_summaryMapInstance) { _summaryMapInstance.destroy(); _summaryMapInstance = null; }
    const summaryCard = $('#analysisSummaryCard');
    if (!summaryCard || !data) return;

    if (_summaryMapInstance) { _summaryMapInstance.destroy(); _summaryMapInstance = null; }

    const info = data.check_info || {};
    const global = data.global_analysis || {};
    const rawSummary = data.summary || "";
    const configuredPlatforms = Array.isArray(data.configured_platforms) ? data.configured_platforms : (Array.isArray(info.configured_platforms) ? info.configured_platforms : (Array.isArray(global.configured_platforms) ? global.configured_platforms : []));

    if (!global.alive_count && !rawSummary && !configuredPlatforms.length) {
      summaryCard.style.display = 'none';
      summaryCard.innerHTML = "";
      return;
    }

    // ── 基础数据 ──────────────────────────────────────────────────
    const cfVal = parseFloat(global.quality_metrics?.cf_consistent_ratio || 0);
    const vpsVal = parseFloat((100 - cfVal).toFixed(1));
    const qm = global.quality_metrics || {};
    const cfd = qm.cf_details || {};
    const cfCon = cfd['consistent_¹⁺'] || {};
    const cfConTotal = Object.values(cfCon).reduce((a, b) => a + b, 0);
    let vpsObj = {};
    for (const [k, v] of Object.entries(qm)) {
      if (k.startsWith('vps_details') && typeof v === 'object') { vpsObj = v; break; }
    }
    const vpsTotal = Object.values(vpsObj).reduce((a, b) => a + b, 0);
    const aliveCount = global.alive_count || 0;
    const geoCount = Object.keys(global.geography_distribution || {}).length;
    const protoCount = Object.keys(global.protocol_distribution || {}).length;
    const checked = parseCount(info.check_count_raw);
    const passRate = checked > 0 ? Math.min(100, aliveCount / checked * 100) : 0;

    // 解锁状态直接读取 subs-analysis.yaml 的结构化 platform_results。
    // summary 文本只保留 Top 项（流媒体最多 7 项、AI 最多 5 项），不能用于完整展示。
    const platformResults = global.platform_results || {};
    const platformOrder = [
      'GPT+', 'GPT',
      'Claude', 'Claudeˀ', 'Gemini', 'Geminiˀ', 'Copilot', 'Copilotˀ', 'Muse AI', 'YouTube', 'Netflix', 'Disney+', 'TikTok', 'Spotify', 'X'
    ];
    const mediaList = platformOrder
      .filter(name => Number(platformResults[name] || 0) > 0)
      .map(name => ({ name, count: Number(platformResults[name]) }));

    // 兼容旧版报告：仅在没有结构化 platform_results 时回退解析 summary。
    if (!Object.keys(platformResults).length) {
      const mediaRaw = rawSummary.match(/流媒体\/社交解锁: \[(.*?)\]/)?.[1]
        || rawSummary.match(/流媒体解锁: \[(.*?)\]/)?.[1] || "";
      const aiRaw = rawSummary.match(/AI 解锁\[(.*?)\]/)?.[1] || "";
      const parseUnlock = raw => raw
        ? raw.split(',').map(item => {
          const match = item.trim().match(/^(.*?):\s*(\d+)$/);
          return match ? { name: match[1].trim(), count: Number(match[2]) } : null;
        }).filter(item => item && item.name !== 'OpenAI')
        : [];
      mediaList.push(...parseUnlock(mediaRaw), ...parseUnlock(aiRaw));
    }

    // ── 胶囊辅助 ──────────────────────────────────────────────────
    const chip = (label, value, colorVar = '--fg') =>
      `<span class="smr-chip">
       <span class="smr-chip-label">${label}</span>
       <span class="smr-chip-val" style="color:var(${colorVar})">${value}</span>
     </span>`;

    const unlockChip = (name, count, color = 'var(--unlock-media-fallback)') =>
      `<span class="smr-chip smr-chip-unlock">
     <span class="smr-chip-label">${name}</span>
     <span class="smr-chip-val" style="color:${color}">${count}</span>
   </span>`;

    // ── 胶囊行 ────────────────────────────────────────────────────
    // 行1：检测参数
    const passColor = passRate >= 5 ? '--success' : passRate > 0 ? '--warning' : '--danger';
    const row1 = `<div class="smr-chip-row">
    ${chip('检测', info.check_count_raw || '-', '--chip-sub')}
    ${chip('可用', aliveCount, '--success')}
    ${chip('通过率', fmtRate(passRate), passColor)}
    ${info.check_min_speed > 0
        ? chip('测速下限', info.check_min_speed + ' KB/s', '--accent')
        : chip('模式', '仅测活', '--muted')}
    ${chip('流量', info.check_traffic_total || '-', '--chip-traffic')}
    ${chip('耗时', info.check_duration || '-', '--idle')}
    </div>`;

    // 行2：节点分布
    const row2 = `<div class="smr-chip-row">
    ${chip('地区', geoCount, '--chip-geo')}
    ${chip('协议', protoCount, '--chip-proto')}
    ${chip('CF中转', cfVal.toFixed(1) + '%' + (cfConTotal ? ' · ' + cfConTotal : ''), '--chip-cf')}
    ${chip('VPS', vpsVal.toFixed(1) + '%' + (vpsTotal ? ' · ' + vpsTotal : ''), '--chip-vps')}
    </div>`;

    const unlockChips = mediaList
      .map(u => unlockChip(u.name, u.count, platformColor(u.name, 'media')))
      .join('');

    const unlockRow = unlockChips
      ? `<div class="smr-group"><div class="smr-group-title">解锁状态</div><div class="smr-chip-row smr-unlock-chip-row">${unlockChips}</div></div>`
      : '';
    const row3 = unlockRow;

    // ── CHEVRON ───────────────────────────────────────────────────
    const CHEVRON_SVG = `<svg class="smr-sub-chevron" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="6 9 12 15 18 9"/>
    </svg>`;

    // ── 迷你协议总览 ──────────────────────────────────────────────
    const protoData = global.protocol_distribution || {};
    const protoEntries = Object.entries(protoData).sort((a, b) => b[1] - a[1]);

    let miniProtoHTML = '';
    if (protoEntries.length && typeof buildDonutSVG === 'function') {
      const top1 = protoEntries[0], top2 = protoEntries[1];
      const statItems = [
        { val: aliveCount, label: '节点总量' },
        { val: protoEntries.length, label: '协议种类' },
        top1 ? { val: top1[0].toUpperCase(), label: `主力 ${Math.round(top1[1] / Math.max(1, aliveCount) * 100)}%`, color: getProtoColor(top1[0]) } : null,
        top2 ? { val: top2[0].toUpperCase(), label: `次要 ${Math.round(top2[1] / Math.max(1, aliveCount) * 100)}%`, color: getProtoColor(top2[0]) } : null,
      ].filter(Boolean);

      const miniProtoStatRow = `<div class="smr-proto-stat-row">
      ${statItems.map(s => `
        <div class="smr-proto-stat-item">
          <div class="smr-proto-stat-val"${s.color ? ` style="color:${s.color}"` : ''}>${s.val}</div>
          <div class="smr-proto-stat-label">${s.label}</div>
        </div>`).join('')}
    </div>`;

      const donutSVG = buildDonutSVG(protoEntries, aliveCount, 72);
      const donutList = protoEntries.map(([k, v]) => {
        const pct = Math.round(v / Math.max(1, aliveCount) * 100);
        const color = getProtoColor(k);
        return `<div class="smr-proto-row">
        <span class="smr-proto-dot"  style="background:${color}"></span>
        <span class="smr-proto-name" style="color:${color}">${k.toUpperCase()}</span>
        <div class="smr-proto-bar-wrap"><div class="smr-proto-bar" style="width:${pct}%;background:${color}"></div></div>
        <span class="smr-proto-pct">${pct}%</span>
      </div>`;
      }).join('');

      const stackBar = protoEntries.map(([k, v]) =>
        `<div style="flex:${Math.max(2, Math.round(v / Math.max(1, aliveCount) * 100))};background:${getProtoColor(k)};height:100%;border-radius:1px;" title="${k}:${v}"></div>`
      ).join('');

      miniProtoHTML = `
      <div class="smr-section" id="smr-proto-section">
        <div class="smr-sub-header">
          <span class="smr-section-title">协议总览</span>
          ${CHEVRON_SVG}
        </div>
        <div class="smr-sub-body">
          ${miniProtoStatRow}
          <div class="smr-proto-wrap">${donutSVG}<div class="smr-proto-list">${donutList}</div></div>
          <div class="smr-stack-bar">${stackBar}</div>
        </div>
      </div>`;
    }

    // ── 迷你地图 + 大区分布 ───────────────────────────────────────
    const geoEntries = Object.entries(global.geography_distribution || {})
      .sort((a, b) => b[1] - a[1]);

    let miniMapHTML = '';
    if (geoEntries.length && typeof GeoFlightMap !== 'undefined') {
      const geoTotal = geoEntries.reduce((s, [, v]) => s + v, 0) || 1;
      const regionMap = {};
      for (const [code, count] of geoEntries) {
        const r = (typeof GEO_REGIONS !== 'undefined' && GEO_REGIONS[code]) || '其他';
        regionMap[r] = (regionMap[r] || 0) + count;
      }
      const regionEntries = Object.entries(regionMap).sort((a, b) => b[1] - a[1]);

      const regionBar = regionEntries.map(([r, v]) =>
        `<div class="smr-region-seg"
        style="flex:${Math.max(1, v)};background:${(typeof REGION_COLORS !== 'undefined' && REGION_COLORS[r]) || '#64748b'}"
        title="${r}: ${v}"></div>`
      ).join('');

      const regionLabels = regionEntries.map(([r, v]) => {
        const color = (typeof REGION_COLORS !== 'undefined' && REGION_COLORS[r]) || '#64748b';
        return `<span class="smr-region-item">
        <span class="smr-region-dot" style="background:${color}"></span>
        <span class="smr-region-name">${r}</span>
        <span class="smr-region-val">${v}</span>
        <span class="smr-region-pct">${Math.round(v / geoTotal * 100)}%</span>
      </span>`;
      }).join('');

      miniMapHTML = `
      <div class="smr-section" id="smr-geo-section">
        <div class="smr-sub-header">
          <span class="smr-section-title">地理分布</span>
          ${CHEVRON_SVG}
        </div>
        <div class="smr-sub-body">
          <div class="smr-map-slot" id="summaryMiniMapSlot"></div>
          <div class="smr-region-bar">${regionBar}</div>
          <div class="smr-region-labels">${regionLabels}</div>
        </div>
      </div>`;
    }

    const miniGridHTML = (miniMapHTML || miniProtoHTML) ? `
    <div class="smr-grid">
      ${miniMapHTML}
      ${miniProtoHTML}
    </div>` : '';

    function closeIpRiskSegments() {
      document.querySelectorAll('.ip-risk-segment.is-open').forEach(item => item.classList.remove('is-open'));
      const active = document.activeElement;
      if (active && active.classList && active.classList.contains('ip-risk-segment')) active.blur();
    }

    function ensureIpRiskDismissHandlers() {
      if (window.__ipRiskDismissBound) return;
      window.__ipRiskDismissBound = true;

      // 点击分段条以外的任意位置时关闭；点击其他分段则由其 click 事件切换。
      document.addEventListener('pointerdown', event => {
        if (!event.target.closest || !event.target.closest('.ip-risk-indicator')) closeIpRiskSegments();
      }, true);

      // 页面滚动、触屏滑动时关闭，避免提示框悬停在不相关的位置。
      document.addEventListener('scroll', closeIpRiskSegments, true);
      document.addEventListener('touchmove', closeIpRiskSegments, { capture: true, passive: true });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeIpRiskSegments();
      });
    }

    function previewIpRiskSegment(segment) {
      ensureIpRiskDismissHandlers();
      segment.parentElement.querySelectorAll('.ip-risk-segment').forEach(item => {
        if (item !== segment) item.classList.remove('is-open');
      });
    }

    function toggleIpRiskSegment(segment) {
      ensureIpRiskDismissHandlers();
      const parent = segment.parentElement;
      const wasOpen = segment.classList.contains('is-open');
      parent.querySelectorAll('.ip-risk-segment').forEach(item => item.classList.remove('is-open'));
      if (!wasOpen) segment.classList.add('is-open');
    }

    // IP 风险分段条：每段独立显示自身数据，避免一次展示整组分布。
    const ipRisk = global.ip_risk || {};
    const ipRiskDistribution = ipRisk.score_distribution || {};
    const ipRiskBuckets = [
      { label: '0–19', meaning: '低风险', min: 0, max: 19, color: '#16a34a' },
      { label: '20–39', meaning: '较低风险', min: 20, max: 39, color: '#84a90b' },
      { label: '40–59', meaning: '中等风险', min: 40, max: 59, color: '#d6a329' },
      { label: '60–79', meaning: '较高风险', min: 60, max: 79, color: '#ea8a24' },
      { label: '80–100', meaning: '高风险', min: 80, max: 100, color: '#dc4545' },
    ];
    const riskTotal = Number(ipRisk.scored_count || 0);
    const riskCounts = ipRiskBuckets.map(bucket => Object.entries(ipRiskDistribution).reduce((sum, [score, value]) => {
      const numericScore = Number.parseFloat(String(score).replace('%', '').trim());
      return Number.isFinite(numericScore) && numericScore >= bucket.min && numericScore <= bucket.max
        ? sum + Math.max(0, Number(value) || 0) : sum;
    }, 0));
    const ipRiskHTML = riskTotal > 0 ? `
      <div class="ip-risk-indicator" role="group" aria-label="IP 风险分布">
        ${ipRiskBuckets.map((bucket, i) => riskCounts[i] > 0 ? `
          <button type="button" class="ip-risk-segment" style="flex-basis:${(riskCounts[i] / riskTotal * 100).toFixed(3)}%;background:${bucket.color}"
            aria-label="${bucket.label}，${bucket.meaning}，${riskCounts[i]} 个，占 ${(riskCounts[i] / riskTotal * 100).toFixed(1)}%"
            onmouseenter="previewIpRiskSegment(this)" onfocus="previewIpRiskSegment(this)" onclick="toggleIpRiskSegment(this)">
            <span class="ip-risk-tooltip" role="tooltip"><strong>${bucket.label} · ${bucket.meaning}</strong><span>${riskCounts[i]} 个节点（${(riskCounts[i] / riskTotal * 100).toFixed(1)}%）</span><small>分数越低越干净：0% 低风险，100% 高风险。仅供参考！</small></span>
          </button>` : '').join('')}
      </div>` : '';
    // ── 注入 HTML ─────────────────────────────────────────────────
    summaryCard.innerHTML = `
    <div class="summary-toggle-header" id="summaryToggleBtn">
      <div class="summary-title">
        <svg class="icon-spark" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" width="12" height="12">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77
                   l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path>
        </svg>
        <span>检测结果摘要</span>
      </div>
      <div class="summary-header-actions">
        <svg class="icon-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" width="14" height="14">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </div>
    </div>

    <div class="summary-content-wrapper">
      <div class="tip-content">
        ${ipRiskHTML}
        <div class="smr-group">
          <div class="smr-group-title">检测参数</div>
          ${row1}
        </div>
        <div class="smr-group">
          <div class="smr-group-title">节点分布</div>
          ${row2}
        </div>
        ${row3}
      </div>

      ${miniGridHTML}

      <button id="summaryAnalysisBtn" type="button" class="summary-analysis-btn" title="查看完整分析报告">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" width="11" height="11">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        <span>完整报告</span>
      </button>
    </div>
    `;

    summaryCard
      .querySelector('#summaryAnalysisBtn')
      ?.addEventListener('click', handleOpenAnalysis);

    // ── 折叠交互 ──────────────────────────────────────────────────
    // 外层摘要卡片折叠时也暂停
    const toggleBtn = summaryCard.querySelector('#summaryToggleBtn');
    if (toggleBtn) {
      toggleBtn.onclick = e => {
        e.stopPropagation();
        const isCollapsing = !summaryCard.classList.contains('collapsed');
        summaryCard.classList.toggle('collapsed');
        if (isCollapsing) {
          _summaryMapInstance?.pause();
        }
        // 展开时不自动 resume，仍需用户手动展开地理分布子区块
      };
    }

    summaryCard.querySelectorAll('.smr-sub-header').forEach(hdr => {
      hdr.addEventListener('click', e => {
        e.stopPropagation();
        const section = hdr.closest('.smr-section');
        const isOpening = !section.classList.contains('smr-sub-open');
        section.classList.toggle('smr-sub-open');

        if (section.id === 'smr-geo-section') {
          if (isOpening) {
            _summaryMapInstance?.resume();   // 展开：恢复渲染
          } else {
            _summaryMapInstance?.pause();    // 折叠：停止循环
          }
        }
      });
    });



    if (!summaryCard.classList.contains('collapsed')) summaryCard.classList.add('collapsed');

    // ── 初始化迷你地图 ─────────────────────────────────────────────
    if (typeof GeoFlightMap !== 'undefined' && geoEntries.length) {
      const mapSlot = summaryCard.querySelector('#summaryMiniMapSlot');
      if (mapSlot) {
        const origin = typeof guessOrigin === 'function' ? guessOrigin() : { lon: 116.4, lat: 39.9 };
        const visibilityFn = () => {
          const geoSection = summaryCard.querySelector('#smr-geo-section');
          return !!summaryCard.isConnected
            && !summaryCard.classList.contains('collapsed')
            && !!geoSection?.classList.contains('smr-sub-open');
        };
        _summaryMapRaf = requestAnimationFrame(() => {
          _summaryMapRaf = 0;
          if (!mapSlot.isConnected) return;
          _summaryMapInstance = new GeoFlightMap(mapSlot, geoEntries, origin, visibilityFn);
        });
      }
    }

    summaryCard.style.display = (actionState === 'idle') ? 'flex' : 'none';
  }

  /**
   *隐藏上次检测结果
   *
   */
  function hideLastCheckResult() {
    if (els.historyPlaceholder) els.historyPlaceholder.style.display = 'none'
    // 重置 key 缓存：容器被隐藏后，下次显示时必须重新渲染
    showLastCheckResult._lastKey = undefined
  }

  // ==================== 日志渲染 ====================
  let autoScrollLog = true; // 是否处于自动滚动到底部状态

  /**
   * 判断日志区域当前是否处于折叠状态
   */
  function isLogCollapsed() {
    return els.logContainer?.classList.contains('logs-collapsed') === true;
  }

  /**
   * 重置日志滚动状态
   * 折叠日志后，滚动状态没有意义，必须清除“暂停滚动”提示。
   */
  function resetLogScrollState() {
    autoScrollLog = true;

    const badge = document.getElementById('logScrollBadge');
    if (badge) {
      badge.classList.remove('visible');
    }
  }

  // 监听用户手动滚动
  els.logContainer?.addEventListener('scroll', () => {
    if (!els.logContainer) return;

    // 日志折叠后，浏览器可能因为布局变化触发 scroll 事件。
    // 此时不能把它误判为“用户向上滚动”。
    if (isLogCollapsed()) {
      resetLogScrollState();
      return;
    }

    // 容差 30px：如果距离底部小于 30px，认为是在底部
    const isAtBottom =
      els.logContainer.scrollHeight -
      els.logContainer.clientHeight <=
      els.logContainer.scrollTop + 30;

    autoScrollLog = isAtBottom;

    const badge = document.getElementById('logScrollBadge');
    if (badge) {
      badge.classList.toggle('visible', !autoScrollLog);
    }
  }, { passive: true });

  // 胶囊点击事件：强制回到底部并恢复自动滚动
  document.getElementById('logScrollBadge')?.addEventListener('click', () => {
    if (!els.logContainer || isLogCollapsed()) {
      resetLogScrollState();
      return;
    }

    autoScrollLog = true;

    els.logContainer.scrollTo({
      top: els.logContainer.scrollHeight,
      behavior: 'smooth'
    });

    document.getElementById('logScrollBadge')?.classList.remove('visible');
  });

  function renderLogLines(lines, IntervalRun) {
    if (!els.logContainer) return;

    els.logContainer.classList.remove('loading');

    // 仅当用户正在用鼠标框选文本时，暂停刷新，防止打断选择
    if (window.getSelection()?.toString().length > 0 && IntervalRun) return;

    // 全量替换时，不加 .log-line-new，防止所有行同时闪烁
    els.logContainer.innerHTML = lines
      .map(l => `<div>${colorize(l)}</div>`)
      .join('');

    scrollToBottomSafe();
  }

  function appendLogLines(linesToAdd) {
    if (!els.logContainer || !linesToAdd?.length) return;

    els.logContainer.classList.remove('loading');

    const frag = document.createDocumentFragment();

    linesToAdd.forEach(l => {
      const d = document.createElement('div');
      d.className = 'log-line-new';
      d.innerHTML = colorize(l);
      frag.appendChild(d);
    });

    els.logContainer.appendChild(frag);

    while (els.logContainer.children.length > MAX_LOG_LINES) {
      els.logContainer.removeChild(els.logContainer.firstChild);
    }

    scrollToBottomSafe();
  }

  function scrollToBottomSafe() {
    if (!els.logContainer || isLogCollapsed() || document.hidden || !isPageVisible) return;

    if (autoScrollLog) {
      if (_scrollRafId) cancelAnimationFrame(_scrollRafId);
      _scrollRafId = requestAnimationFrame(() => {
        _scrollRafId = 0;
        if (!els.logContainer || isLogCollapsed() || document.hidden || !isPageVisible) return;
        els.logContainer.scrollTop = els.logContainer.scrollHeight;
      });
    }
  }

  // 监听全局点击，点击非日志区域时恢复自动滚动
  document.addEventListener('click', (e) => {
    if (!els.logContainer) return;

    // 折叠状态完全不参与滚动状态处理
    if (isLogCollapsed()) {
      resetLogScrollState();
      return;
    }

    // 已经是自动滚动状态时无需处理
    if (autoScrollLog) return;

    // 检查点击的是否是日志区域内部
    const isInsideLog = els.logContainer.contains(e.target);

    // 检查点击的是否是悬浮的“回到底部”胶囊按钮
    const badge = document.getElementById('logScrollBadge');
    const isClickBadge = badge?.contains(e.target);

    // 保留变量，避免后续逻辑误删；胶囊自身有独立 click 事件
    void isClickBadge;

    // 只有点击发生在日志区域之外，才恢复自动滚动
    if (!isInsideLog) {
      // 如果用户刚在页面其他地方拖拽框选了文字，不要触发
      if (window.getSelection()?.toString().length > 0) return;

      autoScrollLog = true;

      els.logContainer.scrollTo({
        top: els.logContainer.scrollHeight,
        behavior: 'smooth'
      });

      badge?.classList.remove('visible');
    }
  });

  /**
   * 解析日志并格式化
   *
   * 支持 Key=Value 高亮，= 号灰色，智能识别数值、布尔值
   * @param {*} line
   * @returns {string}
   */
  function colorize(line) {
    // 先过滤掉 WebView2 内部日志
    if (/\[WebView2\]/.test(line)) {
      return ''   // 返回空字符串，前端就不会显示
    }

    // 过滤掉 HTTP/2 协议错误日志
    if (/received DATA after END_STREAM/.test(line)) {
      return ''
    }

    // 1. 切分时间戳
    // const tsMatch = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
    const tsMatch = line.match(/^((\d{4}-)?\d{2}-\d{2} \d{2}:\d{2}:\d{2})/)

    let timestamp = ''
    let body = line

    if (tsMatch) {
      timestamp = tsMatch[0]
      body = line.slice(timestamp.length)
    }

    // 2. 基础转义
    let out = escapeHtml(body)

    // 颜色定义
    const colorKey = '#a18248ff' // Key 金色
    const colorEq = '#666666' // = 灰色
    const colorNum = '#40a1efff' // 数字蓝
    const colorCheckNum = '#5cb3d5ff'

    // 生成 URL HTML
    const formatUrl = url => {
      // 样式：淡青色 + 下划线
      return `<span style="color: #56b6c2; text-decoration: underline; cursor: pointer;">${url}</span>`
    }

    // ==================== Step 2.1: 通用 Key=Value 处理 ====================
    // 使用 [^&"\s\\]，排除反斜杠
    // const combinedRegex = /([a-zA-Z0-9\u4e00-\u9fa5\-\._:]+)(=)(&quot;(?:\\&quot;|[^&]|&(?!quot;))*&quot;)|([a-zA-Z0-9\u4e00-\u9fa5\-\._:]+)(=)(?!&quot;)([^\s]+)|(\\?&quot;(https?:\/\/[^&"\s\\]+)\\?&quot;)/g;

    // 使用 [^&"\s\\]，排除反斜杠，支持:总计[去重]=123 \[\]]+
    const combinedRegex =
      /([a-zA-Z0-9\u4e00-\u9fa5\-\._:\[\]]+)(=)(&quot;(?:\\&quot;|[^&]|&(?!quot;))*&quot;)|([a-zA-Z0-9\u4e00-\u9fa5\-\._:\[\]]+)(=)(?!&quot;)([^\s]+)|(\\?&quot;(https?:\/\/[^&"\s\\]+)\\?&quot;)/g

    out = out.replace(
      combinedRegex,
      (match, k1, eq1, v1, k2, eq2, v2, v3, urlInner) => {
        // --- Case 1: 带引号的键值对 (error="...") ---
        if (k1) {
          let cleanVal = v1
          // 在长文本内部清洗 URL (同样应用了排除反斜杠的修复)
          cleanVal = cleanVal.replace(
            /\\?&quot;(https?:\/\/[^&"\s\\]+)\\?&quot;/g,
            (m, u) => {
              return formatUrl(u)
            }
          )

          // 样式：Key金色，值灰色斜体
          return `<span style="color:${colorKey}">${k1}</span><span style="color:${colorEq}">${eq1}</span><span style="color: #71816eff; font-style: italic;">${cleanVal}</span>`
        }

        // --- Case 2: 普通键值对 (port=8080) ---
        else if (k2) {
          let colorVal = '#a7c2b2ff' // 默认绿

          if (v2 === 'true') colorVal = '#00ae60ff'
          else if (v2 === 'false') colorVal = '#ff6c6c'
          else if (/^[\d\.]+$/.test(v2))
            colorVal = colorNum // 复用上方定义的数字蓝
          else if (v2.startsWith('http')) colorVal = '#9476d0cf' // 链接灰

          return `<span style="color:${colorKey}">${k2}</span><span style="color:${colorEq}">${eq2}</span><span style="color:${colorVal}">${v2}</span>`
        }

        // --- Case 3: 独立引用 URL (Post "http...") ---
        else if (v3) {
          return formatUrl(urlInner)
        }

        return match
      }
    )

    // 匹配 "数量: 123" 或 "间距: 123"
    const cnMetricsRegex = /(数量|间距)([:：])\s*(\d+)/g

    out = out.replace(cnMetricsRegex, (match, label, colon, num) => {
      // 保持 Label 默认颜色 (跟随正文)，仅高亮数字，数字颜色与 Case 2 保持一致
      return `${label}${colon} <span style="color:${colorCheckNum}; font-weight: bold;">${num}</span>`
    })

    // 3. ANSI 颜色代码处理
    out = out.replace(/\x1b\[([\d;]+)m/g, function (match, innerCode) {
      const codes = innerCode.split(';')
      let html = ''
      codes.forEach(code => {
        switch (code) {
          case '31':
            html += '<span style="color: #ff4d4f; font-weight: bold;">'
            break
          case '32':
            html += '<span style="color: #52c41a; font-weight: bold;">'
            break
          case '33':
            html += '<span style="color: #faad14; font-weight: bold;">'
            break
          case '34':
            html += '<span style="color: #1890ff; font-weight: bold;">'
            break
          case '36':
            html += '<span style="color: #13c2c2; font-weight: bold;">'
            break
          case '9':
            html +=
              '<span style="text-decoration: line-through; color: #999; opacity: 0.8;">'
            break
          case '29':
            html += '</span>'
            break
          case '39':
          case '0':
            html += '</span></span></span>'
            break
        }
      })
      return html
    })

    // 4. 日志级别处理
    out = out
      .replace(/\b(INF|INFO)\b/g, '<span class="log-info">INF</span>')
      .replace(/\b(ERR|ERROR)\b/g, '<span class="log-error">ERR</span>')
      .replace(/\b(WRN|WARN)\b/g, '<span class="log-warn">WRN</span>')
      .replace(/\b(DBG|DEBUG)\b/g, '<span class="log-debug">DBG</span>')

    // 5. 特殊日志处理
    if (/发现新版本/.test(out)) {
      out =
        '<div class="log-new-version">' +
        out.replace(
          /最新版本=([^\s]+)/,
          '最新版本=<span class="success-highlight">$1</span>'
        ) +
        '</div>'
    }

    // 6. 拼回时间戳
    if (timestamp) {
      out = '<span class="log-time">' + timestamp + '</span>' + out
    }

    return out
  }

  /**
   *从日志解析上次检测结果
   *
   * @param {*} logs
   * @return {*}
   */
  function parseCheckResultFromLogs(logs) {
    if (!logs || !Array.isArray(logs)) return null

    // 为了防止某些特殊对象混入，转为 String
    const lines = logs.map(String)

    let startTime = null
    let endTime = null
    let totalNodes = null
    let availableNodes = null // 使用 null 区分是“未找到”还是“数量为0”

    // 倒序遍历：从最新的日志开始往前找
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i]

      // 第 1 步：首先必须找到“检测完成”的时间，否则视为该次任务未完成，忽略后面的数据
      if (!endTime) {
        if (line.includes('检测完成')) {
          const m = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/)
          if (m) endTime = m[1]
        }
        // 如果还没找到结束时间，跳过当前循环，继续往前找，
        // 这样可以过滤掉那些“有去重数量但异常中断”的脏数据。
        continue
      }

      // 第 2 步：找到结束时间后，寻找最近的“可用节点数量”
      if (availableNodes === null) {
        const m = line.match(/可用节点数量:\s*(\d+)/)
        if (m) {
          availableNodes = parseInt(m[1], 10)
        }
        // 必须找到可用节点后，才能去找去重节点，所以这里 continue
        continue
      }

      // 第 3 步：找到可用节点后，寻找紧邻的“去重后节点数量”
      if (totalNodes === null) {
        const m = line.match(/去重后节点数量:\s*(\d+)/)
        if (m) {
          totalNodes = parseInt(m[1], 10)
        }
        // 必须找到去重节点后，才能去找开始时间，所以这里 continue
        continue
      }

      // 第 4 步：所有数据都齐了，最后寻找“启动时间”
      if (!startTime) {
        if (line.includes('手动触发检测') || line.includes('启动检测任务')) {
          const m = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/)
          if (m) {
            startTime = m[1]
            // 第 5 步：找到了开始时间，说明这一整组数据闭环了，直接退出循环
            break
          }
        }
      }
    }

    // 校验数据完整性
    if (
      startTime &&
      endTime &&
      totalNodes !== null &&
      availableNodes !== null
    ) {
      const start = new Date(startTime)
      const end = new Date(endTime)
      // 计算耗时（秒），防止时间倒流出现负数
      const duration = Math.max(0, Math.round((end - start) / 1000))

      return {
        lastCheckTime: endTime,
        duration: duration,
        total: totalNodes,
        available: availableNodes
      }
    }

    return null
  }

  // ==================== 认证与交互 ====================
  function doLogout(reason = '已退出登录') {
    if (logoutInProgress) return
    logoutInProgress = true
    stopPollers();
    sessionKey = null;
    safeLS('scp_api_key', null);
    try { sessionStorage.removeItem('scp_api_key') } catch { }

    // 让服务端的鉴权 Cookie 立即失效
    document.cookie = `scp_api_key=; path=/; max-age=0`;

    if (window.__WAILS_GUI?.baseURL) {
      if (window.__WAILS_ANDROID_GUI) {
        try {
          fetch('/gui/back-to-home');
        } catch (err) {
          console.warn("退出登录失败：", err);
        }
      } else {
        fetch('/gui/back-to-login').catch(() => { });
      }
    } else {
      window.location.replace('/login');
    }
  }


  function setAuthUI(ok) {
    if (els.statusEl) {
      els.statusEl.textContent = `${ok ? '空闲' : '未登录'}`
      els.statusEl.className =
        'muted status-label ' + (ok ? 'status-logged' : 'status-idle')
    }
    ;[
      els.toggleBtn,
      els.downloadLogsBtn,
      els.clearLogsBtn,
      els.refreshLogsBtn,
      els.saveCfgBtn,
      els.searchBtn,
      els.reloadCfgBtn
    ].forEach(b => b && (b.disabled = !ok))
    updateToggleUI(ok ? 'idle' : 'disabled')
  }

  /**
   *更新开始检测按钮状态，图标
   *
   * @param {*} state
   * @return {*}
   */
  function updateToggleUI(state) {
    if (actionState === state) return
    actionState = state
    actionState = state
    if (!els.toggleBtn) return
    const config = {
      idle: {
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
        disabled: false,
        title: '开始检测',
        pressed: 'false'
      },
      starting: {
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 12h-2.25c0 5.5 4.25 10 9.75 10s9.75-4.5 9.75-10-4.25-10-9.75-10-9.75 4.5-9.75 10zM12 7.5v9"/></svg>',
        disabled: true,
        title: '正在开始',
        pressed: 'true'
      },
      preparing: {
        // 使用云端下载图标
        icon: '<svg class="prefix__prefix__icon" viewBox="0 0 1024 1024" width="200" height="200"><path d="M547.84 515.67a52.907 52.907 0 01-74.837 0L313.6 356.266a52.48 52.48 0 010-75.094 52.907 52.907 0 0174.923 0l68.437 68.694V53.163a52.992 52.992 0 11106.24 0v296.704l69.12-68.694a52.907 52.907 0 0174.837 0 52.48 52.48 0 010 75.094L547.84 515.669zM329.557 531.2H85.077A53.504 53.504 0 0032 584.363v371.882c0 29.27 24.32 53.078 53.163 53.078H935.68a53.504 53.504 0 0053.163-53.078V584.363A53.504 53.504 0 00935.68 531.2H691.883c-26.283 0-46.763 24.49-50.006 50.688-5.717 46.677-32 108.63-131.84 108.63-99.157 0-124.757-61.697-130.56-108.374-3.157-26.368-23.637-50.944-49.92-50.944z" fill="currentColor"/></svg>',
        disabled: false,
        title: '正在获取订阅 - 点击停止',
        pressed: 'true'
      },
      checking: {
        icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="currentColor"><path d="M4.5 4.5h3.45v9H4.5zM10.05 4.5h3.45v9h-3.45z"/></svg>',
        disabled: false,
        title: '检测中 - 点击提前停止检测',
        pressed: 'true'
      },
      stopping: {
        icon: '<svg viewBox="0 0 1024 1024" width="200" height="200" fill="currentColor"><path d="M834.4 92H189.6c-13.6 0-24-11.2-24-24 0-13.6 11.2-24 24-24h644.8c13.6 0 24 11.2 24 24 .8 12.8-10.4 24-24 24zm32 900.8h-708c-14.4 0-26.4-12-26.4-26.4 0-14.4 12-26.4 26.4-26.4h708c14.4 0 26.4 12 26.4 26.4 0 14.4-12 26.4-26.4 26.4z"/><path d="M766.4 666.4l-.8-1.6c-40.8-71.2-95.2-117.6-152.8-145.6 57.6-28.8 111.2-74.4 152.8-145.6l.8-1.6c40.8-70.4 68-166.4 72.8-294.4H792C788 196 763.2 284 725.6 348.8l-.8.8C678.4 432 626.4 476 559.2 496.8l-3.2.8h-.8c-1.6.8-2.4 1.6-4 2.4l-.8.8-1.6 1.6-1.6 1.6v.8c-.8.8-1.6 2.4-2.4 4l-.8.8-1.6 5.6v8.8l1.6 5.6.8.8c.8 1.6 1.6 2.4 2.4 4v.8l1.6 1.6v-.8l1.6.8.8.8c.8.8 2.4 1.6 4 2.4h.8l3.2 1.6c68 21.6 119.2 64.8 166.4 146.4l.8 1.6c20 33.6 35.2 74.4 47.2 121.6 2.4 13.6 11.2 43.2 12.8 81.6-37.6-33.6-141.6-57.6-266.4-59.2V464c1.6 0 2.4-.8 4-1.6v-.8l6.4-2.4h1.6c45.6-14.4 81.6-36.8 112-66.4 32-32 56.8-71.2 73.6-115.2 4.8-12-.8-25.6-13.6-30.4-12-4.8-25.6.8-30.4 12.8v.8c-14.4 36.8-35.2 71.2-62.4 98.4-24.8 24-54.4 43.2-92 54.4l-.8.8-2.4.8-4 .8-2.4-.8-1.6-.8-2.4-.8c-36.8-12-68-30.4-92-54.4-28-27.2-48-60.8-62.4-98.4-4.8-12-18.4-18.4-29.6-13.6-12 4.8-17.6 17.6-13.6 30.4 16.8 44 40.8 83.2 73.6 115.2 29.6 29.6 66.4 52 111.2 66.4h.8l6.4 2.4 1.6.8c.8.8 1.6.8 3.2 1.6v369.6c-116.8 0-218.4 20-266.4 48 1.6-19.2 5.6-40 12.8-70.4 12-48 28-88 47.2-121.6l.8-1.6c47.2-81.6 98.4-124.8 167.2-146.4l2.4-1.6h.8c1.6-.8 2.4-1.6 4-2.4l.8-.8 1.6-.8v-.8l1.6-1.6v-.8c.8-.8 1.6-2.4 2.4-4v-.8c.8-1.6 1.6-4 1.6-5.6v-8c0-1.6-.8-4-1.6-5.6v-.8c-.8-1.6-1.6-3.2-2.4-4v-.8l-1.6-1.6-1.6-1.6-2.4.8c-1.6-.8-2.4-1.6-4-2.4h-.8l-2.4-.8c-68-20.8-120-64.8-167.2-147.2l-.8-.8c-36.8-64.8-61.6-152.8-66.4-271.2h-47.2c4.8 128 32 223.2 72.8 294.4l.8 1.6C297.6 445.6 352 491.2 409.6 520c-57.6 28-111.2 74.4-152.8 145.6l-.8 1.6c-38.4 67.2-65.6 156.8-71.2 276h652.8c-5.6-120-32-209.6-71.2-276.8z"/></svg>',
        disabled: true,
        title: '正在结束',
        pressed: 'true'
      },
      forcing: {
        icon: '<svg viewBox="0 0 1024 1024" width="200" height="200" fill="currentColor"><path d="M834.4 92H189.6c-13.6 0-24-11.2-24-24 0-13.6 11.2-24 24-24h644.8c13.6 0 24 11.2 24 24 .8 12.8-10.4 24-24 24zm32 900.8h-708c-14.4 0-26.4-12-26.4-26.4 0-14.4 12-26.4 26.4-26.4h708c14.4 0 26.4 12 26.4 26.4 0 14.4-12 26.4-26.4 26.4z"/><path d="M766.4 666.4l-.8-1.6c-40.8-71.2-95.2-117.6-152.8-145.6 57.6-28.8 111.2-74.4 152.8-145.6l.8-1.6c40.8-70.4 68-166.4 72.8-294.4H792C788 196 763.2 284 725.6 348.8l-.8.8C678.4 432 626.4 476 559.2 496.8l-3.2.8h-.8c-1.6.8-2.4 1.6-4 2.4l-.8.8-1.6 1.6-1.6 1.6v.8c-.8.8-1.6 2.4-2.4 4l-.8.8-1.6 5.6v8.8l1.6 5.6.8.8c.8 1.6 1.6 2.4 2.4 4v.8l1.6 1.6v-.8l1.6.8.8.8c.8.8 2.4 1.6 4 2.4h.8l3.2 1.6c68 21.6 119.2 64.8 166.4 146.4l.8 1.6c20 33.6 35.2 74.4 47.2 121.6 2.4 13.6 11.2 43.2 12.8 81.6-37.6-33.6-141.6-57.6-266.4-59.2V464c1.6 0 2.4-.8 4-1.6v-.8l6.4-2.4h1.6c45.6-14.4 81.6-36.8 112-66.4 32-32 56.8-71.2 73.6-115.2 4.8-12-.8-25.6-13.6-30.4-12-4.8-25.6.8-30.4 12.8v.8c-14.4 36.8-35.2 71.2-62.4 98.4-24.8 24-54.4 43.2-92 54.4l-.8.8-2.4.8-4 .8-2.4-.8-1.6-.8-2.4-.8c-36.8-12-68-30.4-92-54.4-28-27.2-48-60.8-62.4-98.4-4.8-12-18.4-18.4-29.6-13.6-12 4.8-17.6 17.6-13.6 30.4 16.8 44 40.8 83.2 73.6 115.2 29.6 29.6 66.4 52 111.2 66.4h.8l6.4 2.4 1.6.8c.8.8 1.6.8 3.2 1.6v369.6c-116.8 0-218.4 20-266.4 48 1.6-19.2 5.6-40 12.8-70.4 12-48 28-88 47.2-121.6l.8-1.6c47.2-81.6 98.4-124.8 167.2-146.4l2.4-1.6h.8c1.6-.8 2.4-1.6 4-2.4l.8-.8 1.6-.8v-.8l1.6-1.6v-.8c.8-.8 1.6-2.4 2.4-4v-.8c.8-1.6 1.6-4 1.6-5.6v-8c0-1.6-.8-4-1.6-5.6v-.8c-.8-1.6-1.6-3.2-2.4-4v-.8l-1.6-1.6-1.6-1.6-2.4.8c-1.6-.8-2.4-1.6-4-2.4h-.8l-2.4-.8c-68-20.8-120-64.8-167.2-147.2l-.8-.8c-36.8-64.8-61.6-152.8-66.4-271.2h-47.2c4.8 128 32 223.2 72.8 294.4l.8 1.6C297.6 445.6 352 491.2 409.6 520c-57.6 28-111.2 74.4-152.8 145.6l-.8 1.6c-38.4 67.2-65.6 156.8-71.2 276h652.8c-5.6-120-32-209.6-71.2-276.8z"/></svg>',
        disabled: true,
        title: '正在结束',
        pressed: 'true'
      },
      disabled: {
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/></svg>',
        disabled: true,
        title: '请先登录',
        pressed: 'false'
      }
    }
    const cfg = config[state] || config.disabled
    els.toggleBtn.disabled = cfg.disabled
    els.toggleBtn.className = 'toggle-btn state-' + state
    els.toggleBtn.title = cfg.title
    els.toggleBtn.setAttribute('aria-pressed', cfg.pressed)
    const iconEl = els.toggleBtn.querySelector('.btn-icon')
    if (iconEl) iconEl.innerHTML = cfg.icon
  }

  // ==================== Sub-Store & Share ====================

  /**
   * 判断是否为本地/内网/IP 访问（localhost、*.localhost、IPv4/IPv6、*.local、*.lan 等）
   * @param {string} [hostname]
   * @returns {boolean}
   */
  function isLocalAccessHost(hostname = window.location.hostname) {
    const host = String(hostname || '').trim().toLowerCase();
    if (!host) return true;
    const parts = host.split('.');
    const isIpV4 = /^\d+\.\d+\.\d+\.\d+$/.test(host);
    const isIpV6 = (host.startsWith('[') && host.endsWith(']')) || host.includes(':');
    const isLocalhost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      host.endsWith('.localhost');
    const isLocalTLD =
      host.endsWith('.local') ||
      host.endsWith('.lan') ||
      host.endsWith('.internal') ||
      host.endsWith('.home.arpa');
    return isIpV4 || isIpV6 || isLocalhost || isLocalTLD || parts.length < 2;
  }

  /**
   * 解析并校验自定义 Sub-Store 公网入口
   * @param {string} [warnPrefix]
   */
  function resolveConfiguredPublicUrl(warnPrefix = '') {
    const raw = String(window.__scp_subStorePublicUrl || '').trim();
    if (!raw) return null;
    try {
      const configured = new URL(raw);
      if (
        !['http:', 'https:'].includes(configured.protocol) ||
        !configured.host ||
        configured.username ||
        configured.password ||
        configured.search ||
        configured.hash
      ) {
        throw new Error('Sub-Store 公网入口格式无效');
      }
      const basePath = configured.pathname.replace(/\/+$/, '');
      const baseOriginUrl = configured.origin + basePath;
      return {
        raw,
        urlObj: configured,
        baseOriginUrl,
        buildTargetUrl(path) {
          const reqPath = String(path || '');
          const normalizedPath = reqPath
            ? (reqPath.startsWith('/') ? reqPath : '/' + reqPath)
            : '';
          return baseOriginUrl + normalizedPath;
        }
      };
    } catch (error) {
      if (warnPrefix) console.warn(warnPrefix, error);
      return null;
    }
  }


  /**
   * RFC 域名规范提醒：
   * sub_store_for_subs_check 不符合 RFC 1035 / RFC 1123（域名不能包含下划线 `_`）。
   * 新域名已更换为 scp-store，请在 Cloudflare 添加对应路由。
   *
   * RFC 1035: https://www.rfc-editor.org/rfc/rfc1035
   * RFC 1123: https://www.rfc-editor.org/rfc/rfc1123
   */

  /**
   * 构建 Sub-Store 访问 URL (直接读取内存，0延迟)
   */
  function buildSubStoreUrl() {
    let path = window.__scp_subStorePath || '';
    if (!path.startsWith('/')) path = '/' + path;

    const cleanPort = String(window.__scp_subStorePort).trim().replace(/^:/, '');
    // Wails GUI 优先
    // 在 Wails WebView 中 window.location 为 wails:// 或 http://wails.localhost，
    // 无法用于构造真实的后端地址。优先使用 Go 模板注入的 __WAILS_GUI.baseURL
    // （形如 http://127.0.0.1:8199），仅在普通浏览器环境下回退到 window.location。
    const wailsBase = window.__WAILS_GUI?.baseURL  // e.g. "http://127.0.0.1:8199"

    let baseUrl;
    if (wailsBase) {
      // 替换端口为 Sub-Store 端口（如果有）
      if (cleanPort) {
        try {
          const u = new URL(wailsBase); u.port = cleanPort; baseUrl = u.origin;
        } catch { baseUrl = wailsBase.replace(/\/$/, ''); }
      } else {
        baseUrl = wailsBase.replace(/\/$/, '');
      }
    } else {
      const hostname = window.location.hostname;
      if (isLocalAccessHost(hostname)) {
        // 本地/内网/IP 访问不使用 configuredPublicUrl，直接走当前 host + 端口
        const portToAdd = cleanPort ? `:${cleanPort}` : '';
        baseUrl = window.location.protocol + '//' + hostname + portToAdd;
      } else if (getBaseUrl._cachedBaseUrl) {
        // 公网域名访问：优先使用 getBaseUrl 探测及回退后的最终结果
        baseUrl = getBaseUrl._cachedBaseUrl;
      } else {
        // 兜底：尚未完成探测时，优先尝试合法的 configuredPublicUrl，否则按原域名规则处理
        const configured = resolveConfiguredPublicUrl('Sub-Store 公网入口配置无效，回退自动探测地址：');
        if (configured) {
          baseUrl = configured.baseOriginUrl;
        } else {
          const status = getBaseUrl._routeStatus?.status || 'warn';
          const targetHost = getBaseUrl._cachedHostname || hostname;
          const portToAdd = (status === 'local' && cleanPort) ? `:${cleanPort}` : '';
          baseUrl = window.location.protocol + '//' + targetHost + portToAdd;
        }
      }
    }

    const lastPath = sessionStorage.getItem("scp_lastSubStorePath");
    const isFirstTime = lastPath === null;
    const isPathChanged = lastPath !== path;

    sessionStorage.setItem("scp_lastSubStorePath", path);

    return {
      url: isFirstTime || isPathChanged ? `${baseUrl}?api=${path}` : baseUrl,
      subStorePath: path
    };
  }

  // Android 环境为 Sub-Store 添加安全区框架
  let subStoreOverlayEl = null;

  window.addEventListener("popstate", (e) => {
    if (subStoreOverlayEl) {
      subStoreOverlayEl.remove();
      subStoreOverlayEl = null;
    }
  });

  async function handleOpenSubStore(e) {
    e.preventDefault();
    if (!sessionKey) { doLogout(); return; }

    if (getBaseUrl._prefetchPromise) await getBaseUrl._prefetchPromise;
    const info = getBaseUrl._routeStatus;

    if (info && info.status === 'warn') {
      if (localStorage.getItem('scp_cftunnel_warn_forever') !== 'true') {
        const proceed = await showCfTunnelRouteWarning(false, info.path, info.port, true, info.customBaseUrl);
        if (!proceed) return; // 用户点击了取消，中断执行
      }
    }

    if (info && info.status === 'legacy') {
      showToast('建议尽快使用 scp-store 替换 sub_store_for_subs_check 子域名映射', 'info', 5000);
      checkAndShowRouteWarning(info.status, info.path, info.port);
    }

    // 秒读内存状态
    if (window.__scp_subStoreRunning === false) {
      showToast('Sub-Store 服务未运行', 'warn');
      return;
    }

    // ── Wails GUI 路径（桌面）：无弹窗拦截问题，先完成所有异步再触发原生窗口 ──
    if (window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI) {
      fetch('/gui/open-sub-store').catch(err => showToast('打开订阅管理失败: ' + err.message, 'error'));
      return;
    }

    // 安卓不存在窗口拦截，但是返回 admin 后 window.__scp_lastSubStorePath 会丢失
    if (window.__WAILS_GUI?.baseURL && window.__WAILS_ANDROID_GUI) {
      try {
        // 零网络请求，直接构造并跳转
        const result = buildSubStoreUrl();

        sessionStorage.setItem("scp_lastSubStorePath", result.subStorePath);

        // 动态创建并挂载 DOM，拦截返回
        if (!subStoreOverlayEl) {
          subStoreOverlayEl = document.createElement("div");
          subStoreOverlayEl.className = "sub-store-overlay";

          const iframe = document.createElement("iframe");
          iframe.className = "sub-store-iframe";
          iframe.src = result.url;

          subStoreOverlayEl.appendChild(iframe);
          document.body.appendChild(subStoreOverlayEl);
        }

        window.history.pushState({ subStoreOpen: true }, "");
        return;
      } catch (err) {
        console.error(err)
        showToast(err.message || '打开失败', 'error');
      }
    }

    // ── 普通浏览器路径：同步开窗（规避 iOS/Safari 弹窗拦截），异步填充内容 ──
    const newWindow = window.open('', '_blank');
    if (!newWindow) { showToast('窗口弹出被拦截', 'warn'); return; }

    // 写入过渡 Loading 界面
    newWindow.document.title = '正在连接 Sub-Store...';
    newWindow.document.body.style.cssText = 'margin:0';
    newWindow.document.body.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                height:100vh;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
                background:#f9f9f9;color:#333;">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0ea5a0"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
           style="animation:spin 1s linear infinite;margin-bottom:15px">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        <style>@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}</style>
      </svg>
      <h3 id="status-text" style="font-weight:600;margin:0 0 6px">正在跳转...</h3>
      <p style="color:#666;font-size:13px;margin:0">正在解析 Sub-Store 配置并构建连接，请稍候。</p>
    </div>
  `;

    try {
      // 零网络请求，直接构造并跳转
      const result = buildSubStoreUrl();
      sessionStorage.setItem("scp_lastSubStorePath", result.subStorePath);
      newWindow.location.href = result.url;
    } catch (err) {
      newWindow.close();
      console.error(err)
      showToast(err.message || '打开失败', 'error');
    }
  }

  /**
   * 获取分享链接的 Base URL
   * - Wails / 本地访问：直接返回本地地址，不使用 configuredPublicUrl
   * - 公网域名访问：优先探测 configuredPublicUrl，失败或未配置时回退探测 scp-store 与 legacy
   * @param {string} path 路径
   * @param {string|number} port 端口号
   * @returns {Promise<string>} 可用的 Base URL
   */
  async function getBaseUrl(path, port) {
    // 在 Wails WebView 中 window.location 为 wails:// 或 http://wails.localhost，
    // 无法用于构造真实的后端地址。优先使用 Go 模板注入的 __WAILS_GUI.baseURL
    // （形如 http://127.0.0.1:8199），仅在普通浏览器环境下回退到 window.location。
    const wailsBase = window.__WAILS_GUI?.baseURL;
    if (wailsBase) {
      const cleanPort = port ? String(port).trim().replace(/^:/, '') : '';
      let base;
      if (cleanPort) {
        try {
          const u = new URL(wailsBase); u.port = cleanPort; base = u.origin;
        } catch { base = wailsBase.replace(/\/$/, ''); }
      } else {
        base = wailsBase.replace(/\/$/, '');
      }
      return `${base}${path}`;
    }

    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    const isLocal = isLocalAccessHost(hostname);
    const now = Date.now();

    // 1. 局域网/本地环境直通（localhost、IP、host.local 等不使用 configuredPublicUrl）
    if (isLocal) {
      const localBaseUrl = `${protocol}//${hostname}${port ? ':' + port : ''}`;
      getBaseUrl._routeStatus = { status: 'local', path, port };
      getBaseUrl._cachedHostname = hostname;
      getBaseUrl._cachedBaseUrl = localBaseUrl;
      getBaseUrl._cacheExpire = Infinity; // 本地环境永久缓存
      return `${localBaseUrl}${path}`;
    }

    const rawPublicUrl = String(window.__scp_subStorePublicUrl || '').trim();

    // 2. 缓存短路优化：加入过期时间 (TTL) 及公网入口变更校验
    if (
      getBaseUrl._routeStatus &&
      getBaseUrl._cacheExpire > now &&
      getBaseUrl._cachedPublicUrlKey === rawPublicUrl &&
      getBaseUrl._cachedHostKey === hostname
    ) {
      const st = getBaseUrl._routeStatus.status;
      if (st === 'custom' && getBaseUrl._cachedBaseUrl) {
        const reqPath = String(path || '');
        const normPath = reqPath ? (reqPath.startsWith('/') ? reqPath : '/' + reqPath) : '';
        return `${getBaseUrl._cachedBaseUrl}${normPath}`;
      }
      if (st === 'warn' && getBaseUrl._cachedBaseUrl) {
        const reqPath = String(path || '');
        const normPath = reqPath ? (reqPath.startsWith('/') ? reqPath : '/' + reqPath) : '';
        return `${getBaseUrl._cachedBaseUrl}${normPath}`;
      }
      const targetHost = getBaseUrl._cachedHostname;
      if (st === 'local') return `${protocol}//${targetHost}${port ? ':' + port : ''}${path}`;
      return `${protocol}//${targetHost}${path}`;
    }

    // 3. 仅公网域名访问才解析并优先尝试自定义公网入口
    const configured = resolveConfiguredPublicUrl('Sub-Store 公网入口配置无效，回退自动探测：');

    // 4. 公网环境探测：优先探测自定义公网入口，失败后回退探测专属路由
    const parts = hostname.split('.');
    const baseDomain = parts.length > 2 ? parts.slice(1).join('.') : hostname;
    const scpHost = `scp-store.${baseDomain}`;
    const legacyHost = `sub_store_for_subs_check.${baseDomain}`;

    const scpBaseUrl = `${protocol}//${scpHost}`;
    const legacyBaseUrl = `${protocol}//${legacyHost}`;
    const scpUrl = `${scpBaseUrl}${path}`;
    const legacyUrl = `${legacyBaseUrl}${path}`;
    const customUrl = configured ? configured.buildTargetUrl(path) : '';

    // --- 动态 Fallback 策略 ---
    // 以 2026年09月10日 00:00:00 (北京时间) 为界限
    const thresholdDate = new Date('2026-09-10T00:00:00+08:00').getTime();
    const useLegacyFallback = now < thresholdDate;

    const fallbackHost = configured ? configured.urlObj.hostname : (useLegacyFallback ? legacyHost : scpHost);
    const fallbackBaseUrl = configured ? configured.baseOriginUrl : (useLegacyFallback ? legacyBaseUrl : scpBaseUrl);
    const fallbackUrl = configured ? customUrl : (useLegacyFallback ? legacyUrl : scpUrl);

    try {
      // 带有重试机制的探针
      const probe = async (url, maxRetries = 2) => {
        for (let i = 0; i < maxRetries; i++) {
          try {
            const controller = new AbortController();
            // 单次请求超时时间设为 5 秒（2次重试总计最多约 10 秒）
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            // 使用 HEAD 请求，仅请求头部，不下载 Body，响应更快且省流量
            const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
            clearTimeout(timeoutId);

            if (res.status < 500) return true;
          } catch (e) {
            // 遇到超时或网络错误（TypeError: Failed to fetch），继续下一次循环
            if (i === maxRetries - 1) return false;
          }
        }
        return false;
      };

      showToast("检查订阅管理&分享状态", "info", 3000)

      getBaseUrl._cachedPublicUrlKey = rawPublicUrl;
      getBaseUrl._cachedHostKey = hostname;

      // 公网域名下：优先探测自定义公网入口，成功则直接使用，不再额外探测默认路由
      if (configured) {
        const customOk = await probe(customUrl);
        if (customOk) {
          getBaseUrl._cachedHostname = configured.urlObj.hostname;
          getBaseUrl._cachedBaseUrl = configured.baseOriginUrl;
          getBaseUrl._routeStatus = {
            status: 'custom',
            path,
            port,
            customBaseUrl: configured.baseOriginUrl
          };
          getBaseUrl._cacheExpire = Infinity;
          showToast("订阅管理&分享状态正常", "success", 3000);
          return customUrl;
        }
      }

      // 未配置自定义公网入口，或自定义公网入口探测失败时，回退探测默认路由
      const [scpOk, legacyOk] = await Promise.all([
        probe(scpUrl),
        probe(legacyUrl)
      ]);

      if (scpOk) {
        getBaseUrl._cachedHostname = scpHost;
        getBaseUrl._cachedBaseUrl = scpBaseUrl;
        getBaseUrl._routeStatus = { status: 'ok', path, port };
        getBaseUrl._cacheExpire = Infinity; // 探测成功，永久缓存（当前页面生命周期内）
        if (configured) {
          showToast("自定义公网入口探测失败，已自动回退到 scp-store 路由", "warn", 4000);
        } else {
          showToast("订阅管理&分享状态正常", "success", 3000);
        }
        return scpUrl;
      }

      if (legacyOk) {
        getBaseUrl._cachedHostname = legacyHost;
        getBaseUrl._cachedBaseUrl = legacyBaseUrl;
        getBaseUrl._routeStatus = { status: 'legacy', path, port };
        getBaseUrl._cacheExpire = Infinity; // 探测成功，永久缓存
        if (configured) {
          showToast("自定义公网入口探测失败，已回退到旧版兼容域名，建议替换为 scp-store", "warn", 5000);
        } else {
          showToast("订阅管理&分享-域名包含下划线，建议及时替换为 scp-store", "warn");
        }
        return legacyUrl;
      }

      // 全部不通：说明遇到网络/跨域问题，或路由真的不存在。
      // 只缓存 10 秒，给网络恢复留下重试余地。
      getBaseUrl._cachedHostname = fallbackHost;
      getBaseUrl._cachedBaseUrl = fallbackBaseUrl;
      getBaseUrl._routeStatus = {
        status: 'warn',
        path,
        port,
        customBaseUrl: configured ? configured.baseOriginUrl : ''
      };
      getBaseUrl._cacheExpire = now + 10000; // 失败状态 TTL = 10s
      showToast(
        configured
          ? "自定义公网入口及默认路由均探测失败，可能是网络/跨域原因或未配置路由"
          : "未检测到可用订阅管理&分享-域名，可能是网络原因，请及时设置路由或稍后重试",
        "warn"
      );
      return fallbackUrl;

    } catch (e) {
      // 兜底异常捕获，同样采用短效缓存
      getBaseUrl._cachedPublicUrlKey = rawPublicUrl;
      getBaseUrl._cachedHostKey = hostname;
      getBaseUrl._cachedHostname = fallbackHost;
      getBaseUrl._cachedBaseUrl = fallbackBaseUrl;
      getBaseUrl._routeStatus = {
        status: 'warn',
        path,
        port,
        customBaseUrl: configured ? configured.baseOriginUrl : ''
      };
      getBaseUrl._cacheExpire = now + 10000;
      console.error("检测订阅管理&分享-域名出错：", e);
      // 提取可读的错误信息
      const detail =
        e?.message ||
        (typeof e === 'string' ? e : '') ||
        '未知错误';

      // Toast 显示简化后的错误内容
      showToast(`检测订阅管理&分享-域名出错：${detail}`, 'error');
      return fallbackUrl;
    }
  }

  // ==================== 配置编辑器 ====================

  function initCodeMirror(val = '') {
    const container = els.configEditor
    if (!container || codeMirrorView) return
    requestAnimationFrame(() => {
      const theme =
        document.documentElement.getAttribute('data-theme') === 'dark'
          ? 'dark'
          : 'light'
      codeMirrorView = window.CodeMirror.createEditor(container, val, theme)
    })
  }

  function setEditorContent(txt) {
    if (!codeMirrorView) return

    const normalizedTxt = (txt || '').replace(/\r\n/g, '\n')
    const currentContent = codeMirrorView.state.doc.toString()

    // 内容相同直接返回
    if (currentContent === normalizedTxt) {
      return
    }

    codeMirrorView.dispatch({
      changes: {
        from: 0,
        to: codeMirrorView.state.doc.length,
        insert: normalizedTxt
      },
      scrollIntoView: false
    })

    showToast(
      txt === '' ? '配置已清除' : '配置已加载',
      txt === '' ? 'warn' : 'success'
    )
  }

  async function loadConfigValidated() {
    if (!sessionKey) return
    const r = await sfetch(API.config)
    if (!r.ok) return showToast('读取配置失败', 'warn')

    let configPayload = r.payload

    const raw = typeof configPayload?.content === 'string'
      ? configPayload.content
      : String(configPayload || '')

    // ① 保存含注释的原始字符串
    _rawConfigYaml = raw

    // ② YAML 模式下同步编辑器
    if (editorMode === 'yaml') {
      codeMirrorView ? setEditorContent(raw) : initCodeMirror(raw)
      if (codeMirrorView?.scrollDOM) codeMirrorView.scrollDOM.scrollTop = 0
    }

    // ③ 渲染表单（纯 JS 对象，不含注释，仅用于填值）
    try {
      renderConfigForm(window.YAML.parse(raw))
    } catch (e) {
      console.warn('表单渲染失败:', e)
    }
  }

  // 保存配置
  async function saveConfigWithValidation() {
    if (!sessionKey) return
    let formatted

    try {
      if (editorMode === 'form') {
        const doc = window.YAML.parseDocument(_rawConfigYaml || '')
        if (doc.errors?.length)
          return showToast('原始配置 YAML 解析错误：' + doc.errors[0].message, 'error', 5000)

        function setDocValue(doc, key, value) {
          if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            // 嵌套对象：逐字段 set，保留同级注释
            for (const [subKey, subVal] of Object.entries(value)) {
              const node = doc.getIn([key]);
              if (node && typeof node === 'object') {
                doc.setIn([key, subKey], subVal);
              } else {
                doc.set(key, value);
                break;
              }
            }
          } else {
            doc.set(key, value);
          }
        }

        for (const [k, v] of Object.entries(collectConfigForm())) {
          setDocValue(doc, k, v);
        }
        formatted = doc.toString({ lineWidth: 0 })
      } else {
        if (!codeMirrorView) return
        const raw = codeMirrorView.state.doc.toString()
        const doc = window.YAML.parseDocument(raw)
        if (doc.errors?.length)
          return showToast('YAML 语法错误：' + doc.errors[0].message, 'error', 5000)
        formatted = doc.toString({ lineWidth: 0 })
        setEditorContent(formatted)

        // YAML 保存后立即同步表单数据
        try { renderConfigForm(window.YAML.parse(formatted)) }
        catch (e) { console.warn('保存后同步表单失败:', e) }
      }

      _rawConfigYaml = formatted

    } catch (e) {
      return showToast('配置校验失败：' + e.message, 'error')
    }

    const r = await sfetch(API.config, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: formatted })
    })

    if (r.ok) {
      showToast(r.payload?.message || '配置已保存', 'success')

      if (r.payload?.substore_syncing) {
        const timeout = r.payload.substore_need_ghproxy ? 18000 : 3000
        showToast('已触发 Sub-Store 后台同步', 'info', timeout)
        // 启动轮询，监听同步结束
        pollSubStoreSyncStatus()
      }

    } else {
      showToast('保存失败: ' + (r.payload?.error || '未知错误'), 'error')
    }
  }

  // 轮询函数，用来在后台同步时监听状态
  async function pollSubStoreSyncStatus() {
    try {
      const res = await sfetch('/api/status')
      if (res.ok) {
        // 如果同步还在进行中，隔 1 秒再查一次
        if (res.payload.subStoreSyncing) {
          setTimeout(pollSubStoreSyncStatus, 1000)
        } else {
          // 同步状态变为 false，说明同步结束，显示成功提示
          showToast('Sub-Store 后台同步完成', 'success', 5000)
        }
      }
    } catch (e) {
      // 遇到网络波动，隔 2 秒重试
      setTimeout(pollSubStoreSyncStatus, 2000)
    }
  }

  // ==================== 其他辅助 ====================

  async function waitForBackendChecking(desired) {
    const start = Date.now()
    while (Date.now() - start < ACTION_CONFIRM_TIMEOUT_MS) {
      try {
        const r = await sfetch(API.status)
        if (r.ok && !!r.payload?.checking === desired) return { ok: true }
      } catch (e) { }
      await sleep(600)
    }
    return { ok: false }
  }

  async function getVersion() {
    if (!sessionKey) return

    applyToSidebarVersionEls(el => {
      el.onclick = () =>
        window.open('https://github.com/sinspired/subs-check-pro/releases', '_blank')
    })

    try {
      const r = await sfetch(API.publicVersion)
      const p = r.payload
      if (!p?.version) return

      const currentV = p.version
      window.__scp_coreVersion = currentV
      window.dispatchEvent(new CustomEvent('scp-version-loaded', { detail: { version: currentV } }))
      const latestV = p.latest_version
      const isPre = v => v && v.includes('-')

      // span 只负责文字
      applyToSidebarVersionEls(el => {
        const row = el.closest('.sb-status-row')
        el.textContent = 'Core ' + currentV
        if (isPre(currentV)) row.classList.add('is-pre')
      })

      if (latestV && currentV !== latestV) {
        applyToSidebarVersionEls(el => {
          const row = el.closest('.sb-status-row')
          if (!row) return
          row.classList.add('sb-has-update')
          if (isPre(latestV)) {
            row.classList.add('sb-pre-release')
            row.title = `发现新预览版 v${latestV}，建议谨慎更新，点击下载`
          } else {
            row.title = `有新版本 v${latestV}，点击下载`
          }
          row.onclick = () =>
            window.open('https://github.com/sinspired/subs-check-pro/releases/latest', '_blank')
        })
      } else {
        applyToSidebarVersionEls(el => {
          const row = el.closest('.sb-status-row')
          if (row) row.title = '当前已是最新版本'
        })
      }
    } catch (e) {
      console.error('Version check failed', e)
    }
  }

  async function getPublicVersion() {
    try {
      const r = await fetch(API.publicVersion)
      const d = await r.json()
      if (!d) return

      const currentV = d.version
      if (currentV) {
        window.__scp_coreVersion = currentV
        window.dispatchEvent(new CustomEvent('scp-version-loaded', { detail: { version: currentV } }))
      }
      const latestV = d.latest_version
      const isPre = v => v && v.includes('-')

      // 登录框
      if (els.versionLogin) {
        els.versionLogin.textContent = currentV
        if (isPre(currentV)) {
          els.versionBadge?.classList.add('is-pre')
          els.versionLogin.classList.add('is-pre')
        }
      }

      // 小屏顶栏（共用绝对角标 A）
      if (versionInlineMobileEl) {
        versionInlineMobileEl.textContent = currentV
        if (isPre(currentV)) versionInlineMobileEl.classList.add('is-pre')
      }

      if (latestV && currentV !== latestV) {
        const openLatest = e => {
          e.preventDefault()
          window.open('https://github.com/sinspired/subs-check-pro/releases/latest', '_blank')
        }
        const isPreLatest = isPre(latestV)

        // version-badge
        els.versionBadge?.classList.add('new-version')
        if (isPreLatest) {
          els.versionBadge?.classList.add('pre-release')
          if (els.versionBadge) els.versionBadge.title = `发现新预览版 v${latestV}，建议谨慎更新`
        } else {
          if (els.versionBadge) els.versionBadge.title = `有新版本 v${latestV}`
        }
        if (els.versionBadge) els.versionBadge.onclick = openLatest

        // versionInline-mobile
        if (versionInlineMobileEl) {
          versionInlineMobileEl.classList.add('new-version')
          if (isPreLatest) {
            versionInlineMobileEl.classList.add('pre-release')
            versionInlineMobileEl.title = `发现新预览版 v${latestV}，建议谨慎更新`
          } else {
            versionInlineMobileEl.title = `有新版本 v${latestV}`
          }
          versionInlineMobileEl.onclick = openLatest
        }
      }
    } catch (e) {
      console.error('Version check failed', e)
    }
  }

  // ==================== GUI 自身更新检查（Wails 桌面端）====================
  // webUIWin 也是 Wails 管理的窗口，可以用 /wails/runtime.js 监听
  // Go 端 CheckForUpdates() 已经在发的事件，不需要改后端。
  let guiUpdateAvailable = false
  let guiUpdateVersion = ''

  function applyGuiUpdateBadge() {
    const el = els.siderBarCheckupdate
    if (!el) return
    el.classList.toggle('has-gui-update', guiUpdateAvailable)
    el.title = guiUpdateAvailable
      ? `发现新版本 v${guiUpdateVersion || ''}，点击查看`
      : '检查 GUI 版本更新'
  }

  function toastForUpdateMessage(text) {
    if (!text) return
    if (text.includes('失败') || text.includes('暂不可用')) showToast(text, 'warn')
    else if (text.includes('最新版')) showToast(text, 'success')
    else showToast(text, 'info')
  }

  async function initGuiUpdateBridge() {
    if (!window.__WAILS_GUI?.baseURL) return
    try {
      // const { Events } = await import('/runtime.js')
      // 桥接注入的 Events
      const Events = window.WailsBridge?.Events;
      if (!Events) {
        console.warn('WailsBridge.Events 未就绪');
        return;
      }

      Events.On('webui:visibility', e => {
        if (e?.sender && e.sender !== 'webui') return
        const visible = Array.isArray(e?.data) ? !!e.data[0] : !!e?.data
        handleVisibilityChange(visible)
      })

      Events.On('gui:update:toast', e => {
        els.siderBarCheckupdate?.classList.remove('checking-update')
        toastForUpdateMessage(e?.data)
      })

      Events.On('wails:updater:update-available', e => {
        const rel = e?.data || {}
        guiUpdateAvailable = true
        guiUpdateVersion = rel.version ?? rel.Version ?? ''
        applyGuiUpdateBadge()
        els.siderBarCheckupdate?.classList.remove('checking-update')
        showToast(`发现 GUI 新版本 v${guiUpdateVersion}，点击侧边栏图标查看`, 'info', 5000)
      })

      Events.On('wails:updater:update-ready', e => {
        const rel = e?.data || {}
        guiUpdateAvailable = true
        guiUpdateVersion = rel.version ?? rel.Version ?? guiUpdateVersion
        applyGuiUpdateBadge()
      })

      Events.On('wails:updater:no-update', () => {
        guiUpdateAvailable = false
        guiUpdateVersion = ''
        applyGuiUpdateBadge()
        els.siderBarCheckupdate?.classList.remove('checking-update')
      })
    } catch (e) {
      console.warn('Wails 更新事件桥接初始化失败:', e)
    }
  }

  // 提取公共的跳转逻辑
  const handleOpenAnalysis = () => {
    if (window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI) { fetch('/gui/open-analysis').catch(() => { }); return; }
    if (sessionKey) safeLS('scp_api_key', sessionKey);
    openInternalURL('/analysis');
  };

  // ==================== 初始化 ====================

  function bindControls() {
    // ── Wails GUI 环境：全局拦截所有 <a> 点击，统一走 openInternalURL / openURL ──
    // Wails WebView 中 window.location 为 wails://wails.localhost，
    // 直接跟随 <a href> 会导航到错误地址。统一在此拦截后按链接类型分发：
    //   - 内部相对路径（/analysis、/files 等）→ openInternalURL
    //   - 外部 http/https 绝对地址 → openInternalURL（openBrandURL 弹窗）
    //   - # 锚点 / javascript: / 无 href → 不拦截，放行
    if (window.__WAILS_GUI?.baseURL) {
      document.addEventListener('click', e => {
        const a = e.target.closest('a[href]')
        if (!a) return
        const href = a.getAttribute('href')
        if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('blob:') || href.startsWith('data:')) return
        if (a.dataset.wailsNoIntercept !== undefined) return
        e.preventDefault()
        e.stopPropagation()
        if (href.startsWith('http://') || href.startsWith('https://')) {
          // 外部绝对链接：直接送给 /gui/popup，不经过 openInternalURL（后者会错误地拼 baseURL）
          const theme = document.documentElement.getAttribute('data-theme') || 'light'
          const externalURL = href + (href.includes('?') ? '&' : '?') + 'theme=' + theme
          if (window.__WAILS_ANDROID_GUI) {
            // 安卓环境：直接跳转，不拦截
            window.location.href = externalURL
          } else {
            fetch('/gui/popup?url=' + encodeURIComponent(externalURL) + '&size=medium')
              .catch(() => { })
          }
        } else {
          // 内部相对路径：拼上 baseURL 再走 /gui/popup（与 openInternalURL 逻辑一致）
          const theme = document.documentElement.getAttribute('data-theme') || 'light'
          const sep = href.includes('?') ? '&' : '?'
          const fullURL = window.__WAILS_GUI.baseURL.replace(/\/$/, '') + href + sep + 'theme=' + theme
          if (window.__WAILS_ANDROID_GUI) {
            // 安卓环境：直接跳转，不拦截
            window.location.href = fullURL
          } else {
            fetch('/gui/popup?url=' + encodeURIComponent(fullURL) + '&size=medium')
              .catch(() => { })
          }
        }
      }, true)  // useCapture=true，在冒泡前拦截，防止被其他 handler 先消费
    }

    els.subStoreBtn?.addEventListener('click', handleOpenSubStore)
    els.subStoreBtnMobile?.addEventListener('click', handleOpenSubStore)

    els.toggleBtn?.addEventListener('click', async () => {
      if (!sessionKey || actionInFlight) return
      actionInFlight = true
      try {
        if (actionState === 'checking') {
          // ==================== 停止逻辑 ====================
          updateToggleUI('stopping')
          showToast('正在停止...', 'info')
          await sfetch(API.forceClose, { method: 'POST' })
          const confirm = await waitForBackendChecking(false)
          if (confirm.ok) showToast('检测已停止', 'success')
        } else {
          // ==================== 启动逻辑 ====================
          updateToggleUI('starting')

          // 点击启动时，强制隐藏进度条，保持显示历史记录
          showProgressUI(false)

          // 立即更新状态栏，给用户“已响应”的反馈 (利用之前定义的 STATUS_SPINNER)
          if (els.statusEl) {
            // 如果 STATUS_SPINNER 变量在作用域内可用
            if (typeof STATUS_SPINNER !== 'undefined') {
              els.statusEl.innerHTML = `<span>初始化...</span>`
            } else {
              els.statusEl.textContent = '初始化...'
            }
            els.statusEl.className = 'muted status-label status-prepare'
          }

          checkStartTime = Date.now()
          showToast('启动中...', 'info')

          const triggerResult = await sfetch(API.trigger, { method: 'POST' })
          if (!triggerResult.ok) {
            showProgressUI(false)
            updateToggleUI('idle')
            showToast(`启动检测失败: ${triggerResult.status || triggerResult.error || '请求失败'}`, 'error', 5000)
            return
          }
          const confirm = await waitForBackendChecking(true)

          if (confirm.ok) {
            // 后端确认启动后，转为 preparing 状态
            // 具体的 UI (显示历史还是进度条) 交给 loadStatus 的轮询去自动修正
            updateToggleUI('preparing')
          } else {
            showProgressUI(false)
            updateToggleUI('idle')
            showToast('启动超时', 'warn')
          }
        }
      } finally {
        actionInFlight = false
      }
    })

    els.clearLogsBtn?.addEventListener('click', async () => {
      if (!(await showConfirm('确定要清空全部日志记录吗？', 'warn'))) return;
      showToast('正在清空日志...', 'info');
      try {
        const res = await sfetch('/api/logs/clear', { method: 'POST' });
        if (res.ok) {
          showToast(res.payload?.message || '日志已清空', 'success');
          if (els.logContainer) {
            els.logContainer.innerHTML = `
            <div class="log-skeleton">
              <div class="sk-row"><div class="sk-tag" style="width: 18%"></div><div class="sk-line" style="width: 60%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 15%"></div><div class="sk-line" style="width: 75%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 22%"></div><div class="sk-line" style="width: 45%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 14%"></div><div class="sk-line" style="width: 80%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 20%"></div><div class="sk-line" style="width: 50%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 16%"></div><div class="sk-line" style="width: 68%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 19%"></div><div class="sk-line" style="width: 55%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 15%"></div><div class="sk-line" style="width: 82%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 21%"></div><div class="sk-line" style="width: 40%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 17%"></div><div class="sk-line" style="width: 70%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 14%"></div><div class="sk-line" style="width: 60%"></div></div>
              <div class="sk-row"><div class="sk-tag" style="width: 18%"></div><div class="sk-line" style="width: 50%"></div></div>
            </div>
            `;
            els.logContainer.classList.add('loading');

            // 清空后恢复自动滚动状态，隐藏提示胶囊
            autoScrollLog = true;
            document.getElementById('logScrollBadge')?.classList.remove('visible');
          }
          lastLogLines = [];
          setTimeout(() => loadLogsIncremental(false), 300);
        } else {
          showToast(res.payload?.error || '清理失败', 'error');
        }
      } catch (err) {
        showToast('清空日志失败：' + err, 'error');
      }
    });

    els.refreshLogsBtn?.addEventListener('click', () => {
      showToast('正在刷新日志...', 'info')

      // 1. 恢复自动滚动状态，并隐藏“暂停滚动”提示胶囊
      autoScrollLog = true
      document.getElementById('logScrollBadge')?.classList.remove('visible')

      // 2. 清空本地旧日志缓存，确保能够触发全量重绘
      lastLogLines = []

      // 3. 立即滚动到底部并加上 loading 态，提升视觉反馈
      if (els.logContainer) {
        els.logContainer.classList.add('loading')
        els.logContainer.scrollTop = els.logContainer.scrollHeight
      }

      loadLogsIncremental(false)
    })

    // 绑定编辑器搜索按钮事件
    els.searchBtn?.addEventListener('click', () => {
      if (window.searchView && searchPanelOpen(window.searchView.state)) {
        closeSearchPanel(window.searchView)
      } else if (window.searchView) {
        openSearchPanel(window.searchView)
      }
    })
    els.saveCfgBtn?.addEventListener('click', saveConfigWithValidation)
    els.reloadCfgBtn?.addEventListener('click', async () => {
      await loadConfigValidated()
    })
    els.openEditorBtn?.addEventListener('click', () =>
      els.editorContainer?.scrollIntoView({ behavior: 'smooth' })
    )

    els.fileManagerBtn?.addEventListener('click', () => {
      if (window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI) {
        fetch('/gui/open-files').catch(() => { }); return;
      }
      if (sessionKey) safeLS('scp_api_key', sessionKey);
      openInternalURL('/files', 'small');
    });

    els.btnFiles?.addEventListener('click', () => {
      if (window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI) { fetch('/gui/open-files').catch(() => { }); return; }
      if (sessionKey) safeLS('scp_api_key', sessionKey);
      openInternalURL('/files', 'small');
    });

    // 统一绑定事件
    els.analysisBtn?.addEventListener('click', handleOpenAnalysis);
    els.btnAnalysis?.addEventListener('click', handleOpenAnalysis);

    let downloadingLogs = false
    const handleDownloadLogs = async () => {
      if (!sessionKey || downloadingLogs) return
      downloadingLogs = true
      try {
        const r = await sfetch(`${API.logs}?full=1`)
        let content = ''

        if (r.ok) {
          let lines = []
          const p = r.payload
          if (Array.isArray(p?.logs)) lines = p.logs.map(String)
          else if (typeof p?.logs === 'string') lines = p.logs.split('\n')
          else if (typeof p === 'string') lines = p.split('\n')
          else if (p != null) lines = [JSON.stringify(p)]

          content = lines
            .filter(l => l !== '[暂无日志文件]' && l !== '[日志为空]')
            .map(l => l.replace(/\x1b\[[0-9;]*m/g, ''))
            .join('\n')
            .trim()
          if (!content) return showToast('日志为空', 'warn')
        } else {
          content = (els.logContainer?.innerText || '').trim()
          if (!content) return showToast('获取日志失败', 'error')
        }

        const blob = new Blob([content + '\n'], { type: 'text/plain;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'subs-check-pro-logs.txt'
        a.dataset.wailsNoIntercept = ''  // 豁免全局 Wails 拦截器
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        a.remove()
        // 延长释放时间，确保 iOS Safari 弹出下载确认框期间 Blob URL 依然有效
        setTimeout(() => URL.revokeObjectURL(url), 30000)
        showToast('已开始下载日志', 'success')
      } finally {
        downloadingLogs = false
      }
    }

    els.downloadLogsBtnSide?.addEventListener('click', handleDownloadLogs)
    els.downloadLogsBtn?.addEventListener('click', handleDownloadLogs)

    els.siderBarCheckupdate?.addEventListener('click', () => {
      if (window.__WAILS_GUI?.baseURL) {
        els.siderBarCheckupdate.classList.add('checking-update')
        showToast('正在检查更新...', 'info')
        fetch('/gui/check-update').catch(() => {
          els.siderBarCheckupdate.classList.remove('checking-update')
          showToast('检查更新请求失败', 'error')
        })
      }
    })

    const logoutHandler = async () => {
      if (window.__WAILS_GUI?.baseURL) {
        doLogout()
      } else {
        // 替换原有的 confirm
        if (await showConfirm('确定要退出登录吗？', 'info')) doLogout()
      }
    }

    function setText(el, text) {
      if (el) el.textContent = text;
    }

    if (window.__WAILS_GUI?.baseURL) {
      setText(els.logoutText, "回主界面");
      setText(els.projectInfoText, "关于软件");

      // 仅 Wails3 桌面端：在侧边栏最下方追加「后台运行」菜单项（与切换主题/退出同构）
      if (!window.__WAILS_ANDROID_GUI && els.logoutBtn?.parentElement && !document.getElementById('bgRunBtn')) {
        const bgBtn = document.createElement('div');
        bgBtn.className = 'list-item';
        bgBtn.id = 'bgRunBtn';
        bgBtn.title = '关闭界面窗口释放内存，仅保留内核在系统托盘后台运行';
        bgBtn.style.cursor = 'pointer';
        bgBtn.innerHTML = `
          <svg class="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5"></path>
            <rect x="13" y="13" width="9" height="7" rx="1.5"></rect>
            <path d="M7 8l3.5 3.5M10.5 8v3.5H7"></path>
          </svg>
          <span id="bgRunText">后台运行</span>
        `;

        bgBtn.addEventListener('click', e => {
          e.preventDefault();
          fetch('/gui/hide-to-tray').catch(() => { });
        });

        // 放到当前侧边栏分组的最下方（位于 #logoutBtn 之后）
        els.logoutBtn.parentElement.appendChild(bgBtn);
      }
    } else {
      setText(els.logoutText, "退出登录");
      setText(els.projectInfoText, "项目信息");
    }

    els.logoutBtn?.addEventListener('click', logoutHandler)
    els.logoutBtnMobile?.addEventListener('click', logoutHandler)


    const syncSafariThemeChrome = t => {
      const themeBg = t === 'dark' ? '#121316' : '#ffffff'
      const nudgeBg = t === 'dark' ? '#121316fe' : '#fffffffe'

      document.documentElement.style.colorScheme = t
      document.documentElement.style.backgroundColor = themeBg
      if (document.body) {
        document.body.style.colorScheme = t
        document.body.style.backgroundColor = themeBg
      }

      document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t)

      // 合并初始带 media 查询的 theme-color 标签，避免系统深浅色锁定手动切换结果
      const themeMetas = Array.from(document.querySelectorAll('meta[name="theme-color"]'))
      let themeMeta = themeMetas[0]
      if (!themeMeta) {
        themeMeta = document.createElement('meta')
        themeMeta.name = 'theme-color'
        document.head.appendChild(themeMeta)
      } else {
        for (let i = 1; i < themeMetas.length; i++) themeMetas[i].remove()
        themeMeta.removeAttribute('media')
      }

      if (syncSafariThemeChrome._raf1) cancelAnimationFrame(syncSafariThemeChrome._raf1)
      if (syncSafariThemeChrome._raf2) cancelAnimationFrame(syncSafariThemeChrome._raf2)

      // 通过 meta 两帧微调与移动端 sticky header 短暂实色同步，促使 iOS 26+ Safari 立即重采样状态栏
      const headerEl = document.querySelector('header')
      themeMeta.setAttribute('content', nudgeBg)
      if (headerEl && window.innerWidth <= 768) {
        headerEl.style.backgroundColor = themeBg
      }

      syncSafariThemeChrome._raf1 = requestAnimationFrame(() => {
        syncSafariThemeChrome._raf1 = 0
        syncSafariThemeChrome._raf2 = requestAnimationFrame(() => {
          syncSafariThemeChrome._raf2 = 0
          themeMeta.setAttribute('content', themeBg)
          if (headerEl) headerEl.style.backgroundColor = ''
        })
      })
    }

    const themeMedia = window.matchMedia('(prefers-color-scheme: dark)')
    let themePreference = 'auto'

    function resolveTheme(preference) {
      if (preference === 'auto' || !preference) {
        return themeMedia.matches ? 'dark' : 'light'
      }
      return preference
    }

    const themePreferenceLabel = preference => ({ auto: '系统', light: '浅色', dark: '深色' }[preference] || '系统')

    const applyTheme = preference => {
      themePreference = ['auto', 'light', 'dark'].includes(preference) ? preference : 'auto'
      const effectiveTheme = resolveTheme(themePreference)
      document.documentElement.setAttribute('data-theme', effectiveTheme)
      document.documentElement.setAttribute('data-theme-preference', themePreference)
      if (els.iconMoon) els.iconMoon.style.display = themePreference === 'dark' ? '' : 'none'
      if (els.iconSun) els.iconSun.style.display = themePreference === 'light' ? '' : 'none'
      if (els.iconSystem) els.iconSystem.style.display = themePreference === 'auto' ? '' : 'none'
      const preferenceLabelEl = document.getElementById('themePreferenceLabel')
      if (preferenceLabelEl) preferenceLabelEl.textContent = themePreferenceLabel(themePreference)

      if (els.sidebarIconMoon) els.sidebarIconMoon.style.display = themePreference === 'dark' ? '' : 'none'
      if (els.sidebarIconSun) els.sidebarIconSun.style.display = themePreference === 'light' ? '' : 'none'
      if (els.sidebarIconSystem) els.sidebarIconSystem.style.display = themePreference === 'auto' ? '' : 'none'

      const title = `当前：${themePreferenceLabel(themePreference)}主题（${effectiveTheme === 'dark' ? '深色' : '浅色'}），点击切换`
      if (els.themeToggleBtn) {
        els.themeToggleBtn.title = title
        els.themeToggleBtn.setAttribute('aria-label', title)
      }
      if (els.sidebarThemeToggle) {
        els.sidebarThemeToggle.title = title
        els.sidebarThemeToggle.setAttribute('aria-label', title)
      }

      if (window.__WAILS_ANDROID_GUI && window.WailsBridge) {
        window.WailsBridge?.SetStatusBarAppearance?.(effectiveTheme === 'dark')
      }

      syncSafariThemeChrome(effectiveTheme)

      if (codeMirrorView) {
        const val = codeMirrorView.state.doc.toString()
        codeMirrorView.destroy()
        codeMirrorView = window.CodeMirror.createEditor(els.configEditor, val, effectiveTheme)
      }
    }

    async function fetchTheme() {
      try {
        const r = await fetch('/admin/theme')
        const d = await r.json()
        return d.theme || 'auto'
      } catch { return 'auto' }
    }
    async function saveTheme(preference) {
      fetch('/admin/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: preference })
      }).catch(() => { })
    }

    let themeUserChanged = false
    const cycleTheme = () => {
      themeUserChanged = true
      const order = ['auto', 'light', 'dark']
      const next = order[(order.indexOf(themePreference) + 1) % order.length]
      applyTheme(next)
      saveTheme(next)
      showToast(`主题已切换为${themePreferenceLabel(next)}`, 'info')
    }

    fetchTheme().then(preference => { if (!themeUserChanged) applyTheme(preference) })

    // 跟随系统时，设备外观变化会立即更新页面，不改写已保存的 auto 偏好。
    const onSystemThemeChange = () => {
      if (themePreference === 'auto') applyTheme('auto')
    }
    if (themeMedia.addEventListener) themeMedia.addEventListener('change', onSystemThemeChange)
    else themeMedia.addListener?.(onSystemThemeChange)

    els.themeToggleBtn?.addEventListener('click', cycleTheme)
    els.sidebarThemeToggle?.addEventListener('click', cycleTheme)
    window.addEventListener('scp-theme-preference-change', event => {
      const preference = event.detail
      if (!['auto', 'light', 'dark'].includes(preference)) return
      themeUserChanged = true
      applyTheme(preference)
    })

    // 分享菜单逻辑
    const setupShare = id => {
      const btn = document.getElementById(id)
      if (!btn) return
      btn.addEventListener('click', async e => {
        e.preventDefault()
        e.stopPropagation()

        if (window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI) {
          fetch('/gui/open-sub-links').catch(() => { })
          return
        }

        if (getBaseUrl._prefetchPromise) await getBaseUrl._prefetchPromise;
        const info = getBaseUrl._routeStatus;

        if (info && info.status === 'warn') {
          if (localStorage.getItem('scp_cftunnel_warn_forever') !== 'true') {
            const proceed = await showCfTunnelRouteWarning(false, info.path, info.port, true, info.customBaseUrl);
            if (!proceed) return; // 用户点击了取消，不弹出分享菜单
          }
        }

        if (info && info.status === 'legacy') {
          // showToast('兼容模式：正在使用旧版下划线域名', 'info', 4000);
          checkAndShowRouteWarning(info.status, info.path, info.port);
        }

        // 读内存状态
        if (window.__scp_subStoreRunning === false) {
          showToast('Sub-Store 服务未运行，无法分享订阅', 'warn')
          showToast('请等待服务启动，或修改配置以使用内置文件服务', 'info', 6000)
          return
        }

        const menu = document.getElementById('shareMenu')
        const pm = document.getElementById('projectMenu')

        pm?.classList.remove('active')
        if (menu.classList.contains('active')) {
          menu.classList.add('closing')
          setTimeout(() => menu.classList.remove('active', 'closing'), 150)
          return
        }

        if (!sessionKey) {
          doLogout()
          return
        }

        try {
          // 零网络请求拉取参数
          let path = window.__scp_subStorePath || '/api';
          if (!path.startsWith('/')) path = '/' + path;
          const port = String(window.__scp_subStorePort).trim().replace(/^:/, '');

          // 由于缓存了 _routeStatus，这里的 getBaseUrl 实际上也是瞬间完成的 0 网络延迟
          const baseUrl = await getBaseUrl(path, port);

          const setLink = (eid, suffix) => {
            const el = document.getElementById(eid)
            if (el) el.dataset.link = `${baseUrl}${suffix}`
          }

          setLink('commonSub-item', '/download/sub')
          setLink('v2raySub-item', '/download/sub?target=V2Ray')
          setLink('shadowrocketSub-item', '/download/sub?target=ShadowRocket')
          setLink('mihomoSub-item', '/api/file/mihomo')

          const extraSingboxName = `singbox-${window.__scp_singboxExtra}`;
          const latestSingboxName = `singbox-${window.__scp_singboxLatest}`;

          const extraItem = document.getElementById('singboxExtraSub-item')
          if (extraItem) {
            const textSpan = extraItem.querySelector('.link-text');
            if (textSpan) {
              textSpan.textContent = `${extraSingboxName}`;
            } else {
              extraItem.textContent = `${extraSingboxName}`;
            }
            extraItem.title = `ios设备当前最新版本 1.14, 当前为 ${extraSingboxName}`
            extraItem.dataset.link = `${baseUrl}/api/file/${extraSingboxName}`
          }

          const newItem = document.getElementById('singboxLatestSub-item')
          if (newItem) {
            const textSpan = newItem.querySelector('.link-text');
            if (textSpan) {
              textSpan.textContent = `${latestSingboxName}`;
            } else {
              newItem.textContent = `${latestSingboxName}`;
            }
            newItem.title = `ios设备当前最新版本 1.14, 当前为 ${latestSingboxName}`
            newItem.dataset.link = `${baseUrl}/api/file/${latestSingboxName}`
          }

          // 显示菜单
          // 动态计算尺寸与位置
          const rect = btn.getBoundingClientRect();
          const vw = window.innerWidth;
          const GAP = 0;

          menu.style.display = 'block'; // 临时显示以便获取真实宽度
          const menuW = menu.offsetWidth || 190;

          if (vw < 768) {
            // 小屏：高度保持不变，水平方向在按钮【左侧】避让
            let left = rect.left - menuW - GAP;
            if (left < GAP) left = GAP; // 防止溢出屏幕左侧

            menu.style.top = `${rect.top}px`; // 【恢复原来的高度】
            menu.style.left = `${left}px`;
          } else {
            // 大屏：保持原有逻辑
            menu.style.top = `${rect.top}px`;
            menu.style.left = `${rect.right * 0.9}px`;
          }
          menu.style.display = '';
          menu.style.transform = 'none';
          menu.classList.add('active');
        } catch (err) {
          console.error('获取链接失败：', err)
          showToast(`获取链接失败：${err?.message || e}`, 'error')
        }
      })
    }

    setupShare('share')
    setupShare('btnShare')

    document.addEventListener('click', e => {
      const sm = document.getElementById('shareMenu')
      const pm = document.getElementById('projectMenu')
      if (sm?.classList.contains('active') && !sm.contains(e.target) && !sm.classList.contains('closing')) {
        sm.classList.add('closing');
        setTimeout(() => sm.classList.remove('active', 'closing'), 50);
      }
      if (
        pm?.classList.contains('active') &&
        !els.projectInfoBtn.contains(e.target)
      ) {
        pm.classList.remove('active')
      }
    })

    function openProjectMenu(anchorEl) {
      const isWailsGUI = !!window.__WAILS_GUI?.baseURL && !window.__WAILS_ANDROID_GUI
      if (!isWailsGUI) {
        const pm = els.projectMenu
        const sm = document.getElementById('shareMenu')
        if (!pm) return

        // 打开项目菜单时，先关闭分享菜单
        sm?.classList.remove('active')

        if (pm.classList.contains('active')) {
          pm.classList.remove('active')
          return
        }

        pm.classList.add('active')

        const rect = anchorEl.getBoundingClientRect()
        const menuW = pm.offsetWidth || 180
        const vw = window.innerWidth
        const GAP = 6

        if (vw < 768) {
          // 小屏：按钮下方，水平居中对齐按钮
          let left = rect.left + rect.width / 2 - menuW / 2
          if (left < GAP) left = GAP
          if (left + menuW > vw - GAP) left = vw - menuW - GAP
          pm.style.top = `${rect.bottom + GAP}px`
          pm.style.left = `${left}px`
        } else {
          // 大屏：保持原有位置逻辑
          pm.style.top = `${rect.top}px`
          pm.style.left = `${rect.right * 0.9}px`
        }
      } else {
        fetch('/gui/open-about').catch(() => { })
      }
    }

    els.projectInfoBtn?.addEventListener('click', e => {
      e.stopPropagation()
      openProjectMenu(els.projectInfoBtn)
    })

    els.btnProjectInfo?.addEventListener('click', e => {
      e.stopPropagation()
      openProjectMenu(els.btnProjectInfo)
    })

    window.addEventListener('resize', () => {
      els.projectMenu?.classList.remove('active')
    }, { passive: true })

    els.githubMenuBtn?.addEventListener('click', e => {
      e.preventDefault()
      const GITHUB_REPO_URL = 'https://github.com/sinspired/subs-check-pro'
      window.open(GITHUB_REPO_URL, '_blank', 'noopener,noreferrer')
    })

    els.dockerMenuBtn?.addEventListener('click', e => {
      e.preventDefault()
      const DOCKER_URL = 'https://hub.docker.com/r/sinspired/subs-check-pro'
      window.open(DOCKER_URL, '_blank', 'noopener,noreferrer')
    })

    els.telegramMenuBtn?.addEventListener('click', e => {
      e.preventDefault()
      const TELEGRAM_URL = 'https://t.me/subs_check_pro'
      window.open(TELEGRAM_URL, '_blank', 'noopener,noreferrer')
    })

    // footer 项目地址
    els.githubUrlBtn?.addEventListener('click', e => {
      e.preventDefault()
      const GITHUB_REPO_URL = 'https://github.com/sinspired/subs-check-pro'
      window.open(GITHUB_REPO_URL, '_blank', 'noopener,noreferrer')
    })

    els.dockerUrlBtn?.addEventListener('click', e => {
      e.preventDefault()
      const DOCKER_URL = 'https://hub.docker.com/r/sinspired/subs-check-pro'
      window.open(DOCKER_URL, '_blank', 'noopener,noreferrer')
    })

    els.telegramUrlBtn?.addEventListener('click', e => {
      e.preventDefault()
      const TELEGRAM_URL = 'https://t.me/subs_check_pro'
      window.open(TELEGRAM_URL, '_blank', 'noopener,noreferrer')
    })

    document.querySelectorAll('[id$="Sub-item"]').forEach(el => {
      el.addEventListener('click', async e => {
        const link = el.dataset.link
        if (!link) return
        try {
          await navigator.clipboard.writeText(link)
          showToast(`已复制 ${el.textContent} 链接`, 'success')
        } catch (err) {
          const inp = document.createElement('input')
          inp.value = link
          document.body.appendChild(inp)
          inp.select()
          document.execCommand('copy')
          document.body.removeChild(inp)
          showToast(`已复制 ${el.textContent} 链接`, 'success')
        }

        // --- 复制成功动画与延迟关闭 ---
        el.classList.add('copied');
        const svg = el.querySelector('.link-copy-icon');
        const origHTML = svg ? svg.innerHTML : '';
        if (svg) {
          // 瞬间将图标切换为打勾样式 ✓
          svg.innerHTML = `<polyline points="20 6 9 17 4 12"></polyline>`;
        }

        // 停留 350ms 让用户看清成功状态，然后开始执行退出动画
        setTimeout(() => {
          const menu = document.getElementById('shareMenu');
          if (menu) {
            menu.classList.add('closing');

            // 等待退出动画 (150ms) 播放完毕后再重置 DOM
            setTimeout(() => {
              menu.classList.remove('active', 'closing');
              el.classList.remove('copied');
              if (svg) svg.innerHTML = origHTML; // 恢复为原来的复制框图标
            }, 50);
          }
        }, 50);
      })
    })

    // 配置编辑器表单模式和编辑器模式切换
    document.addEventListener('click', e => {
      const btn = e.target.closest('.cfg-mode-btn[data-mode]')
      if (btn) switchEditorMode(btn.dataset.mode)
    })
  }

  /**
     * 预检分享域名：负责探测路由状态
     * @param {boolean} [silent=false] 是否静默刷新（不主动弹窗）
     */
  async function prefetchShareDomain(silent = false) {
    if (window.__WAILS_GUI?.baseURL) return;

    // 读内存状态
    let path = window.__scp_subStorePath || '/api';
    if (!path.startsWith('/')) path = '/' + path;
    const port = String(window.__scp_subStorePort).trim().replace(/^:/, '');

    // 缓存探测进程供其他组件 await
    getBaseUrl._prefetchPromise = getBaseUrl(path, port);
    await getBaseUrl._prefetchPromise;

    // 登录后预检，如果是旧版或全部不通，带记忆功能尝试弹窗提示用户
    const info = getBaseUrl._routeStatus;
    if (!silent && info && (info.status === 'legacy' || info.status === 'warn')) {
      checkAndShowRouteWarning(info.status, info.path, info.port, info.customBaseUrl);
    }
  }

  async function loadAll() {
    await Promise.all([
      loadConfigValidated().catch(() => { }),
      loadLogsIncremental().catch(() => { }),
      syncHistoryFromYaml(), // 初始化即加载历史报告
      loadStatus().catch(() => { }),
      getVersion().catch(() => { })
    ])
    // 触发预检
    prefetchShareDomain().catch(() => { });
  }

  /**
   * 小屏日志区折叠/展开逻辑
   * 点击 #toggleLogsBtn 切换 .logs-wrapper 的显隐
   */
  function initLogsCollapseBtn() {
    const STORAGE_KEY = 'logs_collapsed';

    const toggleBtn = document.getElementById('toggleLogsBtn');
    const logsWrapper = document.getElementById('logContainer');
    const logsCard = document.getElementById('logArea');
    const cardTip = logsCard?.querySelector('.card-tip');

    if (!toggleBtn || !logsWrapper || !logsCard) return;

    const originalTip = cardTip?.textContent ?? '';
    const collapsedTip = '日志已折叠，点击右上角按钮展开';

    function collapseLog(persist = true) {
      logsWrapper.classList.add('logs-collapsed');
      logsCard.classList.add('logs-card-collapsed');

      // 折叠后滚动状态无意义，立即清除暂停滚动提示
      resetLogScrollState();

      toggleBtn.setAttribute('aria-expanded', 'false');
      toggleBtn.setAttribute('title', '展开日志');
      toggleBtn.setAttribute('aria-label', '展开日志区域');

      if (cardTip) {
        cardTip.textContent = collapsedTip;
      }

      if (persist) {
        safeLS(STORAGE_KEY, '1');
      }
    }

    function expandLog(persist = true) {
      logsWrapper.classList.remove('logs-collapsed');
      logsCard.classList.remove('logs-card-collapsed');

      // 展开后重新回到正常自动滚动状态
      resetLogScrollState();

      toggleBtn.setAttribute('aria-expanded', 'true');
      toggleBtn.setAttribute('title', '折叠日志');
      toggleBtn.setAttribute('aria-label', '折叠日志区域');

      if (cardTip) {
        cardTip.textContent = originalTip;
      }

      if (persist) {
        safeLS(STORAGE_KEY, '0');
      }
    }

    if (window.innerWidth <= 899) {
      safeLS(STORAGE_KEY) === '0'
        ? expandLog(false)
        : collapseLog(false);
    }

    toggleBtn.addEventListener('click', () => {
      const isExpanded =
        toggleBtn.getAttribute('aria-expanded') === 'true';

      if (isExpanded) {
        collapseLog();
      } else {
        expandLog();
      }
    });
  }

  // 启动事件
  ; (async function bootstrap() {
    const guiSaved = window.__WAILS_GUI?.apiKey || null;
    const sessionSaved = (() => { try { return sessionStorage.getItem('scp_api_key') } catch { return null } })();
    const localSaved = safeLS('scp_api_key');
    // 增加对 Cookie 的读取
    const cookieSaved = (() => {
      const match = document.cookie.match(/(?:^|;\s*)scp_api_key=([^;]*)/);
      return match ? decodeURIComponent(match[1]) : null;
    })();

    const saved = guiSaved || sessionSaved || localSaved || cookieSaved;

    // ★ 补充逻辑：如果是靠 Cookie 进来的，补写进 sessionStorage 和 localStorage，防止后续状态丢失
    if (cookieSaved && !sessionSaved) {
      try {
        sessionStorage.setItem('scp_api_key', cookieSaved);
        safeLS('scp_api_key', cookieSaved);
      } catch (e) { }
    }

    // 如果没找到凭证，直接踢回登录页，并带上当前路径作为 redirect
    if (!saved) {
      const currentPath = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace('/login?redirect=' + currentPath);
      return;
    }

    getPublicVersion();

    sessionKey = saved;
    bindControls();
    initGuiUpdateBridge();

    try {
      // 验证 Key 有效性，如果失效就走到 catch 里退出
      if (!guiSaved) {
        const r = await sfetch(API.status);
        if (!r.ok) {
          throw new Error('API Key invalid');
        }
      }

      setAuthUI(true);
      await loadAll();
      startPollers();

      const qp = initQuickPreview(() => sessionKey, () => {
        if (editorMode === 'form') {
          return collectConfigForm();
        } else {
          const src = codeMirrorView?.state.doc.toString() || _rawConfigYaml;
          try { return window.YAML.parse(src); } catch (e) { return null; }
        }
      });
      qp?.enable();

    } catch (e) {
      console.error('状态获取失败，重定向到登录:', e);
      doLogout();
    }

    window.addEventListener('beforeunload', () => {
      stopPollers();
      if (codeMirrorView) codeMirrorView.destroy();
    });

    initConfigForm();
    switchEditorMode('form');
    initLogsCollapseBtn();

    w.sfetch = sfetch;
    w.showToast = showToast;
    w.saveConfigWithValidation = saveConfigWithValidation;
    w.loadConfigValidated = loadConfigValidated;
    w.openInternalURL = openInternalURL;
  })();

})()
