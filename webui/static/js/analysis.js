// analysis.js

/* ── 平台名称 → CSS 变量，图表和 mini 胶囊共用 ── */
const PLATFORM_COLORS = {
    'Netflix': 'var(--unlock-netflix)', 'netflix': 'var(--unlock-netflix)',
    'YouTube': 'var(--unlock-youtube)', 'youtube': 'var(--unlock-youtube)',
    'Disney+': 'var(--unlock-disney)', 'disney': 'var(--unlock-disney)', 'disney+': 'var(--unlock-disney)',
    'TikTok': 'var(--unlock-tiktok)', 'tiktok': 'var(--unlock-tiktok)',
    'GPT+': 'var(--unlock-gpt)',
    'GPT': 'var(--unlock-gpt)',
    'Muse AI': 'var(--unlock-muse)',
    'Copilotˀ': 'var(--unlock-copilot)',
    'Claudeˀ': 'var(--unlock-claude)',
    'Geminiˀ': 'var(--unlock-gemini)',
    'Gemini': 'var(--unlock-gemini)', 'gemini': 'var(--unlock-gemini)',
    'Copilot': 'var(--unlock-copilot)', 'copilot': 'var(--unlock-copilot)',
    'iprisk': 'var(--unlock-iprisk)',
    'x': 'var(--unlock-x)',
    'openai': 'var(--unlock-openai)',
    'Spotify': 'var(--unlock-spotify)', 'spotify': 'var(--unlock-spotify)',
    'Muse': 'var(--unlock-muse)', 'muse': 'var(--unlock-muse)',
    'Claude': 'var(--unlock-claude)', 'claude': 'var(--unlock-claude)',
};

/* 按平台名匹配，匹配不到则按分类回退 */
function platformColor(name, category = 'media') {
    if (PLATFORM_COLORS[name]) return PLATFORM_COLORS[name];
    return category === 'ai'
        ? 'var(--unlock-ai-fallback)'
        : 'var(--unlock-media-fallback)';
}

// 基于 Canvas 的智能中间截断器
const _urlTruncator = (() => {
    let canvas = null;
    let ctx = null;
    let observer = null;

    function getCtx() {
        if (!canvas) {
            canvas = document.createElement("canvas");
            ctx = canvas.getContext("2d");
        }
        return ctx;
    }

    const truncate = (el) => {
        const text = el.dataset.fullText;
        if (!text) return;

        // 减去 1px 防止因浮点计算引发的细微抖动溢出
        const availW = el.clientWidth - 1;
        if (availW <= 0) return;

        const c = getCtx();
        if (!c) {
            el.textContent = text;
            return;
        }

        const style = window.getComputedStyle(el);
        // 确保跨浏览器兼容性，重组 font 属性
        c.font = style.font || `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

        if (c.measureText(text).width <= availW) {
            if (el.textContent !== text) el.textContent = text;
            return;
        }

        let lo = 0, hi = text.length;
        while (hi - lo > 1) {
            const mid = (lo + hi) >> 1;
            const candidate = text.slice(0, Math.ceil(mid / 2)) + "…" + text.slice(-Math.floor(mid / 2));
            if (c.measureText(candidate).width <= availW) {
                lo = mid;
            } else {
                hi = mid;
            }
        }

        const finalStr = text.slice(0, Math.ceil(lo / 2)) + "…" + text.slice(-Math.floor(lo / 2));
        if (el.textContent !== finalStr) el.textContent = finalStr;
    };

    return {
        observe: (el) => {
            if (!observer) {
                observer = new ResizeObserver((entries) => {
                    // 使用 rAF 避免 “ResizeObserver loop limit exceeded” 报错
                    for (const entry of entries) requestAnimationFrame(() => truncate(entry.target));
                });
            }
            observer.observe(el);
            // 立即执行一次
            truncate(el);
        },
        disconnect: () => {
            if (observer) observer.disconnect();
        }
    };
})();

// 国家中心坐标 [lon, lat]
const GEO_COUNTRY_COORDS = {
    // 东亚
    CN: [104.20, 35.86], HK: [114.17, 22.32], TW: [120.96, 23.70],
    JP: [138.25, 36.20], KR: [127.77, 35.91], MN: [103.85, 46.86], MO: [113.54, 22.20],
    KP: [127.51, 40.34],

    // 东南亚
    SG: [103.82, 1.35], TH: [100.99, 15.87], MY: [109.70, 4.21], ID: [113.92, -0.79],
    VN: [108.28, 14.06], PH: [122.88, 12.88], MM: [95.96, 16.87], KH: [104.99, 12.57],
    LA: [102.50, 17.97], BN: [114.73, 4.54], TL: [125.73, -8.87],

    // 南亚
    IN: [78.96, 20.59], BD: [90.36, 23.68], PK: [69.34, 30.38], LK: [80.77, 7.87],
    NP: [84.12, 28.39], AF: [67.71, 33.93], BT: [90.43, 27.51], MV: [73.22, 3.20],

    // 中亚
    KZ: [66.92, 48.02], UZ: [63.57, 41.38], TM: [58.99, 38.97],
    KG: [74.77, 41.20], TJ: [71.28, 38.86],

    // 高加索
    GE: [43.36, 42.32], AM: [45.04, 40.07], AZ: [47.58, 40.14],

    // 西亚/中东
    TR: [35.24, 38.96], IL: [34.85, 31.05], AE: [53.85, 23.42], SA: [45.08, 23.89],
    QA: [51.18, 25.35], KW: [47.48, 29.31], IQ: [43.68, 33.22], IR: [53.69, 32.43],
    JO: [36.24, 30.59], LB: [35.86, 33.85], OM: [57.55, 21.51], BH: [50.55, 26.07],
    YE: [48.52, 15.55], SY: [38.99, 34.80], PS: [35.30, 31.95],

    // 欧洲西部
    GB: [-3.44, 55.38], FR: [2.21, 46.23], DE: [10.45, 51.17], NL: [5.29, 52.13],
    BE: [4.47, 50.50], LU: [6.13, 49.82], CH: [8.23, 46.82], AT: [14.55, 47.52],
    IE: [-8.24, 53.41], PT: [-8.22, 39.40], ES: [-3.75, 40.46], IT: [12.57, 41.87],
    GR: [21.82, 39.07], MT: [14.40, 35.90], CY: [33.43, 35.13],
    MC: [7.41, 43.73], LI: [9.56, 47.17], AD: [1.52, 42.55],
    SM: [12.46, 43.94], VA: [12.45, 41.90],

    // 欧洲北部
    SE: [18.64, 60.13], NO: [8.47, 60.47], DK: [9.50, 56.26],
    FI: [25.75, 61.92], IS: [-18.14, 64.96],

    // 欧洲东部
    RU: [105.32, 61.52], UA: [31.17, 48.38], BY: [28.05, 53.71], MD: [28.37, 47.41],
    LT: [23.88, 55.17], LV: [24.60, 56.88], EE: [25.01, 58.60],
    PL: [19.15, 51.92], CZ: [15.47, 49.82], SK: [19.70, 48.67], HU: [19.50, 47.16],
    RO: [24.97, 45.94], BG: [25.49, 42.73], HR: [15.20, 45.10], RS: [21.01, 44.02],
    SI: [14.82, 46.15], BA: [17.68, 43.92], MK: [21.75, 41.61], AL: [20.17, 41.15],
    ME: [19.37, 42.71], XK: [20.90, 42.60],

    // 北美
    US: [-95.71, 37.09], CA: [-96.80, 60.00], MX: [-102.55, 23.63],

    // 中美洲 & 加勒比
    GT: [-90.23, 15.78], BZ: [-88.50, 17.19], HN: [-86.24, 15.20], SV: [-88.90, 13.79],
    NI: [-85.21, 12.87], CR: [-83.75, 9.75], PA: [-80.78, 8.54],
    CU: [-79.52, 21.52], JM: [-77.30, 18.11], HT: [-72.29, 18.97], DO: [-70.16, 18.74],
    PR: [-66.59, 18.22], TT: [-61.22, 10.69], BB: [-59.54, 13.19],

    // 南美
    CO: [-74.30, 4.57], VE: [-66.59, 6.42], GY: [-58.93, 4.86], SR: [-56.03, 3.92],
    BR: [-51.93, -14.24], EC: [-77.82, -1.83], PE: [-75.02, -9.19], BO: [-64.74, -17.34],
    PY: [-58.44, -23.44], UY: [-55.77, -32.52], AR: [-63.62, -38.42], CL: [-71.54, -35.68],

    // 非洲北部
    MA: [-7.09, 31.79], DZ: [1.66, 28.03], TN: [9.54, 33.89], LY: [17.23, 26.34],
    EG: [30.80, 26.82], SD: [29.91, 12.86], SS: [31.31, 7.86], MR: [-10.94, 20.26],

    // 非洲西部
    SN: [-14.45, 14.50], GM: [-15.31, 13.44], GW: [-15.18, 11.80], GN: [-11.35, 9.95],
    SL: [-11.78, 8.46], LR: [-  9.43, 6.43], CI: [-5.55, 7.54], GH: [-1.02, 7.95],
    TG: [0.82, 8.62], BJ: [2.32, 9.31], NG: [8.68, 9.08], BF: [-1.56, 12.36],
    ML: [-1.98, 17.57], NE: [8.08, 17.61], MR: [-10.94, 20.26],

    // 非洲中部
    CM: [12.35, 5.70], CF: [20.94, 6.61], TD: [18.73, 15.45], GQ: [8.08, 1.65],
    GA: [11.61, -0.80], CG: [15.83, -0.23], CD: [24.68, -2.88], AO: [17.87, -11.20],

    // 非洲东部
    ET: [40.49, 9.15], ER: [39.78, 15.18], DJ: [42.59, 11.83], SO: [45.34, 6.11],
    KE: [37.91, -0.02], UG: [32.29, 1.37], RW: [29.87, -1.94], BI: [29.92, -3.38],
    TZ: [34.89, -6.37], MZ: [35.53, -18.67], MW: [34.30, -13.25], ZM: [27.85, -13.13],
    ZW: [29.15, -19.02], MG: [46.87, -18.77],

    // 非洲南部
    ZA: [25.08, -29.00], NA: [18.49, -22.96], BW: [24.68, -22.33],
    LS: [28.23, -29.61], SZ: [31.47, -26.52],

    // 大洋洲
    AU: [133.78, -25.27], NZ: [174.89, -40.90], PG: [143.96, -6.31], FJ: [179.41, -16.58],
    SB: [160.16, -9.65], VU: [166.96, -15.38], WS: [-172.10, -13.76], TO: [-175.20, -21.18],
    KI: [173.02, 1.33], FM: [150.55, 6.92], PW: [134.58, 7.51],
};

function hexToRgba(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
}

function loadScript(src) {
    return new Promise((res, rej) => {
        if (document.querySelector(`script[src="${src}"]`)) return res();
        const s = document.createElement('script');
        s.src = src; s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
    });
}

class GeoFlightMap {
    constructor(container, entries, origin, visibilityFn = null) {
        this._visibilityFn = visibilityFn;
        this.container = container;
        this.origin = origin;
        this.entries = entries.filter(([c]) => GEO_COUNTRY_COORDS[c]);
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.maxCount = this.entries[0]?.[1] || 1;
        this.raf = null;
        this.t0 = null;
        this.W = this.H = 0;

        this.canvas = document.createElement('canvas');
        this.canvas.style.cssText = 'display:block;width:100%;height:100%;';
        this.ctx = this.canvas.getContext('2d');
        container.innerHTML = '';
        container.appendChild(this.canvas);

        this._addLegend(container);
        this._addOriginHint(container);

        this.resize();
        this.buildArcs();
        this._worldReady = false;
        this._loadWorld().then(() => { this.t0 = null; });
        this._startAnim();

        this._ro = new ResizeObserver(() => { this.resize(); this.buildArcs(); this.t0 = null; });
        this._ro.observe(container);

        // hover 检测
        this._hoveredCode = null;
        this._onMouseMove = (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mx = (e.clientX - rect.left) * (this.W / rect.width);
            const my = (e.clientY - rect.top) * (this.H / rect.height);
            let found = null;
            for (const arc of this.arcs) {
                const dist = Math.hypot(mx - arc.x2, my - arc.y2);
                if (dist < 16 * (this.scale || 1)) { found = arc.code; break; }
            }
            if (found !== this._hoveredCode) {
                this._hoveredCode = found;
                this.canvas.style.cursor = found ? 'pointer' : '';
            }
        };
        this._onMouseLeave = () => { this._hoveredCode = null; this.canvas.style.cursor = ''; };
        this.canvas.addEventListener('mousemove', this._onMouseMove);
        this.canvas.addEventListener('mouseleave', this._onMouseLeave);
    }

    // 图例 & 提示 overlay
    _addLegend(container) {
        const visibleRegions = new Set(this.entries.map(([c]) => GEO_REGIONS[c] || '其他'));
        const html = [...visibleRegions].map(r =>
            `<div class="map-overlay-item"><span class="map-overlay-dot" style="background:${REGION_COLORS[r] || '#64748b'}"></span>${r}</div>`
        ).join('');
        const div = document.createElement('div');
        div.className = 'map-overlay-legend';
        div.innerHTML = html;
        container.appendChild(div);
    }

    _addOriginHint(container) {
        const div = document.createElement('div');
        div.className = 'map-origin-hint';
        div.textContent = '● 当前位置（时区估算）';
        container.appendChild(div);
    }

    resize() {
        const W = this.container.clientWidth || 640;
        const H = this.container.clientHeight || 240;
        this.W = W; this.H = H;
        this.canvas.width = W * this.dpr;
        this.canvas.height = H * this.dpr;
        this.canvas.style.width = W + 'px';
        this.canvas.style.height = H + 'px';
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this._initScale();
    }

    _initScale() {
        // 以 900×260 为基准尺寸，等比缩放所有视觉元素
        const base = Math.sqrt(900 * 260);
        const cur = Math.sqrt(this.W * this.H);
        this.scale = Math.max(0.45, Math.min(1.8, cur / base));
        // 移动端降低 DPR 渲染压力
        this.isMobile = this.W < 520;
    }

    proj(lon, lat) {
        const mx = 2, my = 4;
        const centerLon = this.origin.lon + 35; // 中心东移 35°，China 偏左，美洲入画
        let dlon = lon - centerLon;
        while (dlon > 180) dlon -= 360;
        while (dlon < -180) dlon += 360;
        // 原点居中，±180° 精确到画布两侧
        const x = mx + (dlon + 180) / 360 * (this.W - 2 * mx);
        // 纬度范围 85°N ~ 60°S（145° 总跨度，裁掉极地空洞）
        const y = my + (85 - lat) / 145 * (this.H - 2 * my);
        return [x, y];
    }

    _projRaw(dlon, lat) {
        const mx = 2, my = 4;
        const x = mx + (dlon + 180) / 360 * (this.W - 2 * mx);
        const y = my + (85 - lat) / 145 * (this.H - 2 * my);
        return [x, y];
    }

    // 建弧线数据
    buildArcs() {
        const [ox, oy] = this.proj(this.origin.lon, this.origin.lat);
        this.ox = ox; this.oy = oy;
        const sc = this.scale || 1;

        this.arcs = this.entries.map(([code, count], i) => {
            const [lon, lat] = GEO_COUNTRY_COORDS[code];
            const [dx, dy] = this.proj(lon, lat);
            const region = GEO_REGIONS[code] || '其他';
            const color = REGION_COLORS[region] || '#64748b';
            const ratio = count / this.maxCount;
            const dist = Math.hypot(dx - ox, dy - oy);
            const lift = Math.min(dist * 0.42, this.H * 0.45);
            const lineW = (0.5 + ratio * 1.8) * sc;
            // 飞机大小
            const planeSize = (2.5 + ratio * 3) * sc;
            const speedFactor = this.isMobile ? 1.25 : 1;
            return {
                code, count, ratio, color,
                x1: ox, y1: oy,
                cpx: (ox + dx) / 2, cpy: (oy + dy) / 2 - lift,
                x2: dx, y2: dy,
                lineW, planeSize,
                delay: i * (this.isMobile ? 90 : 60),
                drawDur: (700 + (1 - ratio) * 400) * speedFactor,
                period: (3000 + i * 120) * speedFactor,
            };
        });
    }

    bzPt(t, x1, y1, cpx, cpy, x2, y2) {
        const m = 1 - t;
        return [m * m * x1 + 2 * m * t * cpx + t * t * x2, m * m * y1 + 2 * m * t * cpy + t * t * y2];
    }

    bzAngle(t, x1, y1, cpx, cpy, x2, y2) {
        const m = 1 - t;
        return Math.atan2(2 * m * (cpy - y1) + 2 * t * (y2 - cpy), 2 * m * (cpx - x1) + 2 * t * (x2 - cpx));
    }

    // 异步加载真实地图数据
    async _loadWorld() {
        if (GeoFlightMap._worldGeo) { this._worldReady = true; return; }
        if (GeoFlightMap._worldLoading) {
            await new Promise(res => {
                const t = setInterval(() => {
                    if (GeoFlightMap._worldGeo || !GeoFlightMap._worldLoading) { clearInterval(t); res(); }
                }, 100);
            });
            this._worldReady = !!GeoFlightMap._worldGeo;
            return;
        }
        GeoFlightMap._worldLoading = true;
        try {
            await loadScript('https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js');
            const resp = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
            const topo = await resp.json();
            GeoFlightMap._worldGeo = window.topojson.feature(topo, topo.objects.land);
            GeoFlightMap._worldLoading = false;
            this._worldReady = true;
        } catch (e) {
            console.warn('[GeoFlightMap] 地图数据加载失败，回退点阵模式', e);
            GeoFlightMap._worldLoading = false;
            this._worldReady = false;
        }
    }

    drawWorldMap() {
        if (!this._worldReady || !GeoFlightMap._worldGeo) { this._drawDotFallback(); return; }
        const { ctx } = this;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.W, this.H);
        ctx.clip();
        const geo = GeoFlightMap._worldGeo;
        const features = geo.type === 'FeatureCollection' ? geo.features
            : geo.type === 'Feature' ? [geo]
                : [{ geometry: geo }];
        for (const f of features) { if (f.geometry) this._drawGeometry(f.geometry); }
        ctx.restore();
    }

    _drawGeometry(geometry) {
        if (!geometry) return;
        if (geometry.type === 'Polygon') {
            this._drawRings(geometry.coordinates);
        } else if (geometry.type === 'MultiPolygon') {
            for (const poly of geometry.coordinates) this._drawRings(poly);
        } else if (geometry.type === 'GeometryCollection') {
            for (const g of geometry.geometries) this._drawGeometry(g);
        }
    }

    _drawRings(rings) {
        const { ctx } = this;
        ctx.beginPath();
        for (const ring of rings) {
            if (ring.length < 3) continue;
            let prevLonRaw = null, curDlon = 0;
            for (let i = 0; i < ring.length; i++) {
                const [lon, lat] = ring[i];
                if (i === 0) {
                    curDlon = lon - (this.origin.lon + 35);
                    while (curDlon > 180) curDlon -= 360;
                    while (curDlon < -180) curDlon += 360;
                } else {
                    let step = lon - prevLonRaw;
                    while (step > 180) step -= 360;
                    while (step < -180) step += 360;
                    curDlon += step;
                }
                prevLonRaw = lon;
                const [px, py] = this._projRaw(curDlon, lat);
                i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
            ctx.closePath();
        }
        ctx.fillStyle = 'rgba(18, 52, 100, 0.60)';
        ctx.fill('evenodd');
        ctx.strokeStyle = 'rgba(70, 140, 220, 0.38)';
        ctx.lineWidth = 0.5;
        ctx.lineJoin = 'round';
        ctx.stroke();
    }

    _drawDotFallback() {
        const { ctx } = this;
        const destSet = new Set(this.entries.map(([c]) => c));
        // ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (const [code, [lon, lat]] of Object.entries(GEO_COUNTRY_COORDS)) {
            let d = lon - this.origin.lon;
            while (d > 180) d -= 360;
            while (d < -180) d += 360;
            const [x, y] = this.proj(this.origin.lon + d, lat);
            ctx.beginPath();
            ctx.arc(x, y, destSet.has(code) ? 1.5 : 0.8, 0, Math.PI * 2);
            ctx.fillStyle = destSet.has(code) ? 'rgba(255,248,180,0.5)' : 'rgba(255,255,255,0.07)';
            ctx.fill();
        }
    }

    // 背景
    drawBg() {
        const { ctx, W, H } = this;
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#04091a');
        grad.addColorStop(1, '#070d22');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.035)';
        ctx.lineWidth = 0.5;
        for (let d = -180; d <= 180; d += 30) {
            const lon = this.origin.lon + 35 + d;
            const [x, y1] = this.proj(lon, 85);
            const [, y2] = this.proj(lon, -60);
            ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
        }
        for (let lat = -60; lat <= 85; lat += 30) {
            const [x1, y] = this.proj(this.origin.lon + 35 - 180, lat);
            const [x2] = this.proj(this.origin.lon + 35 + 180, lat);
            ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        }
        ctx.restore();

        // 大陆轮廓
        this.drawWorldMap();


        // 城市灯光
        const destSet = new Set(this.entries.map(([c]) => c));
        for (const [code, [lon, lat]] of Object.entries(GEO_COUNTRY_COORDS)) {
            let d = lon - this.origin.lon;
            while (d > 180) d -= 360;
            while (d < -180) d += 360;
            const [x, y] = this.proj(this.origin.lon + d, lat);
            const isDest = destSet.has(code);
            ctx.beginPath();
            ctx.arc(x, y, isDest ? 1.6 : 0.7, 0, Math.PI * 2);
            ctx.fillStyle = isDest ? 'rgba(255,248,180,0.6)' : 'rgba(255,255,255,0.06)';
            ctx.fill();
        }
    }

    // 弧线
    drawArc(arc, progress) {
        if (progress <= 0) return;
        const { ctx } = this;
        const { x1, y1, cpx, cpy, x2, y2, color, ratio, lineW } = arc;
        const sc = this.scale || 1;
        const STEPS = this.isMobile ? 40 : 64;
        const end = Math.ceil(progress * STEPS);

        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = (3 + ratio * 8) * sc;
        ctx.strokeStyle = hexToRgba(color, 0.18 + ratio * 0.52);
        ctx.lineWidth = lineW;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= end; i++) {
            const s = (i / end) * progress;
            const mt = 1 - s;
            const px = mt * mt * x1 + 2 * mt * s * cpx + s * s * x2;
            const py = mt * mt * y1 + 2 * mt * s * cpy + s * s * y2;
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.stroke();
        // 外发光宽线
        ctx.shadowBlur = 0;
        ctx.strokeStyle = hexToRgba(color, 0.05 + ratio * 0.08);
        ctx.lineWidth = lineW * 3.5;
        ctx.stroke();
        ctx.restore();
    }

    // 飞机图标
    drawPlane(arc, progress, now) {
        if (progress < 1) return;
        const { ctx } = this;
        const { x1, y1, cpx, cpy, x2, y2, color, ratio, period, planeSize } = arc;
        const t = (now % period) / period;
        const [px, py] = this.bzPt(t, x1, y1, cpx, cpy, x2, y2);
        const angle = this.bzAngle(t, x1, y1, cpx, cpy, x2, y2);
        const sz = planeSize;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.shadowColor = color;
        ctx.shadowBlur = 8 * (this.scale || 1);
        ctx.globalAlpha = 0.85 + ratio * 0.15;

        // 机身
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sz * 1.4, 0);
        ctx.lineTo(-sz * 0.8, -sz * 0.45);
        ctx.lineTo(-sz * 0.3, 0);
        ctx.lineTo(-sz * 0.8, sz * 0.45);
        ctx.closePath();
        ctx.fill();

        // 机翼彩色高光
        ctx.fillStyle = hexToRgba(color, 0.7);
        ctx.beginPath();
        ctx.moveTo(-sz * 0.1, -sz * 0.1);
        ctx.lineTo(-sz * 0.7, -sz * 0.9);
        ctx.lineTo(-sz * 1.0, -sz * 0.4);
        ctx.lineTo(-sz * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    // 目的地光点
    drawDest(arc, progress, now) {
        if (progress < 0.75) return;
        const alpha = Math.min(1, (progress - 0.75) / 0.25);
        const { ctx } = this;
        const { x2, y2, color, ratio, code } = arc;
        const sc = this.scale || 1;
        // 目的地半径
        const r = (1 + ratio * 2) * sc;
        const pulse = 0.4 + 0.6 * Math.sin(now * 0.003 + arc.x2 * 0.1);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        // 目的地脉冲光环半径
        ctx.arc(x2, y2, r + (1.5 + pulse * 2.5) * sc, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(color, 0.15 + pulse * 0.15);
        ctx.lineWidth = 0.7 * sc;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2, y2, r + sc, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(color, 0.45);
        ctx.lineWidth = sc;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2, y2, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = (10 + ratio * 8) * sc;
        ctx.fill();

        // 标签只在宽屏且比例足够大时显示
        const isHovered = this._hoveredCode === code;
        // 常驻显示：ratio 较高才显示，字体固定小号
        if ((ratio > 0.4 && !this.isMobile) || isHovered) {
            const fs = Math.round((isHovered ? 9 : 7 + ratio * 2) * sc);
            ctx.font = `600 ${fs}px system-ui,sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.shadowBlur = 4;
            ctx.shadowColor = 'rgba(0,0,0,0.9)';
            ctx.fillStyle = isHovered ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.75)';
            ctx.fillText(code, x2, y2 - r - 2 * sc);
        }
        ctx.restore();
    }

    // 出发地
    drawOrigin(now) {
        const { ctx, ox, oy } = this;
        const sc = this.scale || 1;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
        ctx.save();
        for (const [radius, alpha] of [
            [(16 + pulse * 8) * sc, 0.06],
            [10 * sc, 0.15],
            [6 * sc, 0.3],
        ]) {
            ctx.beginPath();
            ctx.arc(ox, oy, radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
            ctx.lineWidth = sc;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(ox, oy, 3.5 * sc, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 14 * sc;
        ctx.fill();
        ctx.restore();
    }

    // 主渲染循环
    draw(now) {
        const isVisible = this._visibilityFn
            ? this._visibilityFn()
            : document.getElementById('tab-geo')?.classList.contains('active');

        if (!isVisible) {
            if (this._visibilityFn) {
                // admin 摘要卡片模式：真正停止循环，由 resume() 重启
                this.raf = null;
                return;
            } else {
                // 完整报告页模式：保持原有行为，跳帧但继续调度
                this.raf = requestAnimationFrame(t => this.draw(t));
                return;
            }
        }

        if (!this.t0) this.t0 = now;
        const elapsed = now - this.t0;
        const { ctx, W, H } = this;
        ctx.clearRect(0, 0, W, H);
        this.drawBg();
        this.drawOrigin(now);
        for (const arc of this.arcs) {
            const dt = elapsed - arc.delay;
            arc._prog = dt <= 0 ? 0 : Math.min(1, dt / arc.drawDur);
            this.drawArc(arc, arc._prog);
            this.drawDest(arc, arc._prog, now);
        }
        for (const arc of this.arcs) { this.drawPlane(arc, arc._prog, now); }
        this.raf = requestAnimationFrame(t => this.draw(t));
    }

    _startAnim() { this.raf = requestAnimationFrame(t => this.draw(t)); }

    pause() {
        if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    }

    resume() {
        if (!this.raf) { this.t0 = null; this._startAnim(); }
    }

    destroy() {
        if (this.raf) cancelAnimationFrame(this.raf);
        if (this._ro) this._ro.disconnect();
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
    }
}

// 根据时区推测出发地
function guessOrigin() {
    const offset = -new Date().getTimezoneOffset() / 60;
    if (offset >= 8) return { lon: 116.4, lat: 39.9 };  // 中国
    if (offset >= 5) return { lon: 80.0, lat: 20.0 };  // 南亚
    if (offset >= 3) return { lon: 45.0, lat: 35.0 };  // 中东
    if (offset >= 0) return { lon: 10.0, lat: 51.0 };  // 西欧
    if (offset >= -5) return { lon: -74.0, lat: 40.7 };// 美东
    return { lon: -118.2, lat: 34.0 };                 // 美西
}

let _geoMapInstance = null;

// ── theme ──

let analysisThemePreference = 'auto'
let analysisThemeUserChanged = false
const analysisThemeMedia = window.matchMedia('(prefers-color-scheme: dark)')

function resolveTheme(preference) {
    if (preference === 'auto' || !preference) {
        return analysisThemeMedia.matches ? 'dark' : 'light';
    }
    return preference;
}

function applyTheme(preference) {
    analysisThemePreference = ['auto', 'light', 'dark'].includes(preference) ? preference : 'auto';
    const effectiveTheme = resolveTheme(analysisThemePreference);
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    document.documentElement.setAttribute('data-theme-preference', analysisThemePreference);
    const isDark = effectiveTheme === 'dark';
    const moon = document.getElementById('iconMoon');
    const sun = document.getElementById('iconSun');
    const system = document.getElementById('iconSystem');
    const label = document.getElementById('themeLabel');
    const btn = document.getElementById('themeToggle');
    const preferenceLabel = ({ auto: '系统', light: '浅色', dark: '深色' })[analysisThemePreference];
    if (moon) moon.style.display = analysisThemePreference === 'dark' ? '' : 'none';
    if (sun) sun.style.display = analysisThemePreference === 'light' ? '' : 'none';
    if (system) system.style.display = analysisThemePreference === 'auto' ? '' : 'none';
    if (label) label.textContent = preferenceLabel;
    if (btn) {
        const title = `当前：${preferenceLabel}主题（${isDark ? '深色' : '浅色'}），点击切换`;
        btn.title = title;
        btn.setAttribute('aria-label', title);
        btn.setAttribute('aria-pressed', String(isDark));
    }

    if (window.__WAILS_ANDROID_GUI && window.WailsBridge) {
        window.WailsBridge?.SetStatusBarAppearance?.(isDark);
    }
}

async function loadThemePreference() {
    try {
        const response = await fetch('/admin/theme');
        const data = await response.json();
        if (!analysisThemeUserChanged) applyTheme(data.theme || 'auto');
    } catch (_) {
        if (!analysisThemeUserChanged) applyTheme('auto');
    }
}

function saveThemePreference(preference) {
    fetch('/admin/theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: preference })
    }).catch(() => { });
}

function cycleAnalysisTheme() {
    analysisThemeUserChanged = true;
    const order = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(analysisThemePreference) + 1) % order.length];
    applyTheme(next);
    saveThemePreference(next);
    window.dispatchEvent(new CustomEvent('scp-theme-preference-change', { detail: next }));
}

loadThemePreference();
document.getElementById('themeToggle')?.addEventListener('click', cycleAnalysisTheme);
const onAnalysisSystemThemeChange = () => {
    if (analysisThemePreference === 'auto') applyTheme('auto');
};
if (analysisThemeMedia.addEventListener) analysisThemeMedia.addEventListener('change', onAnalysisSystemThemeChange);
else analysisThemeMedia.addListener?.(onAnalysisSystemThemeChange);

// 不仅存 localStorage，还要存 sessionStorage 和 Cookie
const STORAGE_KEY = 'scp_api_key';
function getKey() {
    try {
        const guiSaved = window.__WAILS_GUI?.apiKey || null;
        const sessionSaved = sessionStorage.getItem(STORAGE_KEY);
        const localSaved = localStorage.getItem(STORAGE_KEY);
        const cookieSaved = (() => {
            const match = document.cookie.match(/(?:^|;\s*)scp_api_key=([^;]*)/);
            return match ? decodeURIComponent(match[1]) : null;
        })();

        const saved = guiSaved || sessionSaved || localSaved || cookieSaved;

        // 如果是靠 Cookie 进来的，顺手把值补写进 sessionStorage，防止刷新或其他API丢失
        if (cookieSaved && !sessionSaved) {
            try { sessionStorage.setItem(STORAGE_KEY, cookieSaved); } catch (e) { }
        }
        return saved || null;
    } catch {
        return null;
    }
}

let apiFailureCount = 0
let firstFailureAt = null
const MAX_FAILURE_DURATION_MS = 10000

function handleApiFailure() {
    apiFailureCount++
    if (!firstFailureAt) firstFailureAt = Date.now()
    if (
        firstFailureAt &&
        Date.now() - firstFailureAt >= MAX_FAILURE_DURATION_MS
    ) {
        doLogout()
    }
}

function resetApiFailures() {
    apiFailureCount = 0
    firstFailureAt = null
}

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
        if (!window.YAML) throw new Error("YAML 库尚未加载完成");
        return window.YAML.parse(clean)
    } catch (e) {
        console.warn("YAML 解析失败，返回原始字符串", e)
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
    const sessionKey = getKey();
    if (!sessionKey) {
        doLogout()
        return { ok: false, status: 401, error: '未认证' }
    }

    // ── 安卓 Wails GUI 环境：改走 Go 原生绑定（window.WailsBridge.APIProxy）──
    // 根因：Android 的 WebResourceRequest API 从未暴露过 POST 请求体，任何经由
    // shouldInterceptRequest 拦截转发的 POST 请求，到达 Go 侧时 body 必然是空的
    // （EOF）。window.WailsBridge.APIProxy 是通过 Wails 原生 JS↔Go 桥
    // （$Call.ByID）直接传参调用的，从始至终不是一次被拦截的网络请求，body 能
    // 完整送达。桌面端 / 普通浏览器不受此限制影响，继续走原来的 fetch。
    if (window.__WAILS_ANDROID_GUI && window.WailsBridge?.APIProxy) {
        console.log("当前是安卓环境,使用桥接api")
        try {
            const method = (opts.method || 'GET').toUpperCase()
            const body = opts.body
                ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body))
                : ''
            const raw = await window.WailsBridge.APIProxy(method, url, body)
            console.log(`准备获取 ${url} with ${method}`)
            const parsed = JSON.parse(raw)
            const status = parsed.status ?? 0
            const payload = safeParse(parsed.body ?? '')
            console.log(payload)

            if (status === 401) {
                doLogout()
                return { ok: false, status: 401, payload }
            }
            if (status >= 200 && status < 300) {
                resetApiFailures()
                console.log(`获取成功 ${url} with ${method}`)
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
            doLogout()
            return { ok: false, status: 401, payload }
        }
        if (r.ok) {
            // console.log("获取报告成功")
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

function showScene(n) { document.getElementById('loginScene').style.display = n === 'login' ? 'flex' : 'none'; document.getElementById('reportScene').style.display = n === 'report' ? 'flex' : 'none'; }
function showLoading() { showScene('login'); _setBadge('Analysis Report'); document.getElementById('placeholderMsg').style.display = ''; document.getElementById('inlineLoginArea').style.display = 'none'; document.getElementById('retryArea').style.display = 'none'; }
function showLoginArea(hint = '') {
    showScene('login'); _setBadge('Auth Required');
    document.getElementById('placeholderMsg').style.display = 'none'; document.getElementById('inlineLoginArea').style.display = ''; document.getElementById('retryArea').style.display = 'none';
    const input = document.getElementById('inlineApiKey'), hintEl = document.getElementById('loginHint');
    if (hint) { input.classList.add('error'); hintEl.textContent = hint; } else { input.classList.remove('error'); hintEl.textContent = ''; input.placeholder = '输入 API 密钥...'; }
    setTimeout(() => input.focus(), 50);
}
function showRetryArea(msg, badge = 'Error') { showScene('login'); _setBadge(badge); document.getElementById('placeholderMsg').style.display = 'none'; document.getElementById('inlineLoginArea').style.display = 'none'; document.getElementById('retryArea').style.display = ''; document.getElementById('retryMsg').textContent = msg; }
function _setBadge(t) { document.getElementById('placeholderBadge').textContent = t; }

function switchTab(name) {
    document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === 'tab-' + name));
    // 切入地图标签时重置动画，让弧线重新从 0 绘制
    if (name === 'geo' && _geoMapInstance) { _geoMapInstance.t0 = null; }
}



async function inlineLogin() {
    // initSafeArea();
    const input = document.getElementById('inlineApiKey'), btn = document.getElementById('inlineLoginBtn'), hintEl = document.getElementById('loginHint');
    const k = input?.value?.trim();
    input.classList.remove('error'); hintEl.textContent = '';
    if (!k) { input.classList.add('error'); hintEl.textContent = '请输入 API 密钥'; input.focus(); return; }
    btn.disabled = true;
    try {
        const resp = await fetch('/api/status', { headers: { 'X-API-Key': k } });
        if (resp.status === 401) { input.classList.add('error'); hintEl.textContent = 'API 密钥无效，请重试'; input.value = ''; input.focus(); return; }
        if (!resp.ok) { showRetryArea(`验证失败（HTTP ${resp.status}），请检查服务状态。`); return; }

        // 不仅存 localStorage，还要存 sessionStorage 和 Cookie
        try {
            localStorage.setItem(STORAGE_KEY, k);
            sessionStorage.setItem(STORAGE_KEY, k);
        } catch (e) { }
        document.cookie = `scp_api_key=${encodeURIComponent(k)}; path=/; max-age=2592000`;

        await loadReport();
    } catch (e) { showRetryArea(`网络错误：${e.message}`); }
    finally { btn.disabled = false; }
}

async function loadReport() {
    showLoading();
    const [reportResult, cfgResult] = await Promise.all([sfetch('/api/analysis-report'), sfetch('/api/config')]);
    if (!reportResult.ok) { if (reportResult.status !== 401) showRetryArea(`加载失败（HTTP ${reportResult.status}），请检查服务是否正常。`); return; }
    if (!reportResult.payload?.report && !reportResult.payload.report_data) { showRetryArea('尚未生成检测报告，请先在主界面运行一次节点检测。', 'No Data'); return; }

    // 让 showLoading 的 DOM 骨架先渲染到屏幕上
    await new Promise(resolve => setTimeout(resolve, 50));

    try {
        const report = reportResult.payload.report_data || YAML.parse(reportResult.payload.report);
        let cfg = {};
        if (cfgResult.ok) {
            try {
                const rawCfg = typeof cfgResult.payload?.content === 'string'
                    ? cfgResult.payload.content
                    : (typeof cfgResult.payload === 'string' ? cfgResult.payload : '');
                if (rawCfg) cfg = YAML.parse(rawCfg) || {};
            } catch (e) { console.warn('config parse failed:', e); }
        }
        renderReport(report, cfg);
        showScene('report');
    } catch (e) { showRetryArea(`报告解析失败：${e.message}`); }
}

async function reloadAnalysisSilently() {
    if (!_reportData) return; // 如果页面还没完成首次加载，则忽略

    try {
        const [reportResult, cfgResult] = await Promise.all([sfetch('/api/analysis-report'), sfetch('/api/config')]);

        if (reportResult.ok && (reportResult.payload?.report_data || reportResult.payload?.report)) {
            // 兼容后端的优化：优先使用后端解析好的 JSON 对象
            const report = reportResult.payload.report_data || safeParse(reportResult.payload.report);

            let cfg = {};
            if (cfgResult.ok && cfgResult.payload?.content) {
                cfg = safeParse(cfgResult.payload.content) || {};
            }

            // 重新渲染全部图表
            renderReport(report, cfg);

            // 如果地球仪正在转动，重置一下飞行路线动画
            if (document.getElementById('tab-geo')?.classList.contains('active') && _geoMapInstance) {
                _geoMapInstance.t0 = null;
            }

            console.log("检测完成，分析报告已静默刷新");
        }
    } catch (e) {
        console.warn('Silent reload failed:', e);
    }
}

// 监听从 admin.js 发来的跨窗口检测完成信号
window.addEventListener('storage', e => {
    if (e.key === 'scp_report_updated') {
        window.reloadAnalysisSilently();
    }
});

// ==================== 认证与交互 ====================
function doLogout() {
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
        // 清理所有的状态，包括 sessionStorage 和 Cookie
        try {
            localStorage.removeItem(STORAGE_KEY);
            sessionStorage.removeItem(STORAGE_KEY);
        } catch { }
        document.cookie = 'scp_api_key=; path=/; max-age=0';
        showLoginArea();
    }
}

async function initPage() { if (!getKey()) { showLoginArea(); return; } await loadReport(); }
window.addEventListener('storage', e => { if (e.key === STORAGE_KEY && !e.newValue) showLoginArea('已在其他页面退出登录，请重新输入。'); });

// 正确解析格式化数字，支持"万"/"k"以及千分位逗号
function parseCount(raw) {
    const s = String(raw || '').trim().replace(/,|，/g, '');
    if (/万/.test(s)) { const n = parseFloat(s.replace('万', '')); return isNaN(n) ? 0 : Math.round(n * 10000); }
    if (/k$/i.test(s)) { const n = parseFloat(s); return isNaN(n) ? 0 : Math.round(n * 1000); }
    const n = parseInt(s, 10); return isNaN(n) ? 0 : n;
}

// 格式化函数
function fmtRate(r) {
    if (r === 0) return '0%';
    if (r < 0.01) return '<0.01%';
    if (r < 1) return r.toFixed(2) + '%';
    if (r < 10) return r.toFixed(1) + '%';
    return Math.round(r) + '%';
}

let _reportData = null;

function renderReport(r, cfg) {
    _reportData = r;
    const ci = r.check_info || {}, ga = r.global_analysis || {}, sr = r.subs_ranking || [], sb = r.subs_ranking_bad || [];
    document.getElementById('navMeta').textContent = ci.check_time ? `${ci.check_time}  ·  耗时 ${ci.check_duration || '-'}` : '分析报告';
    const geoCount = Object.keys(ga.geography_distribution || {}).length, protoCount = Object.keys(ga.protocol_distribution || {}).length;
    _sb('sb-geo', geoCount); _sb('sb-proto', protoCount); _sb('sb-subs', sr.length);
    renderOverview(r, ci, ga, sr.length, geoCount, protoCount, cfg);
    renderGeo(ga); renderProto(ga); renderSubs(sr, sb, cfg); renderRemoteSubs(r.remote_subs || [], sr, sb); renderConfig(ci, ga, sr, sb, cfg, r);
}
function _sb(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }

function buildCfgStatusPanel(cfg, ci) {
    cfg = cfg || {};
    const SVG_OK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
    const SVG_WARN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    const SVG_DASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;

    const ghProxy = cfg['github-proxy'] || '';
    const ghToken = cfg['github-token'] || '';
    const recipientUrl = cfg['recipient-url'];
    const speedTestUrl = cfg['speed-test-url'] || '';
    const mediaCheck = cfg['media-check'] !== false;
    const useLastResult = cfg['use-last-result'] !== false;
    const autoUpdate = cfg['update'] !== false;
    const minSpeed = parseInt(cfg['min-speed']) || 0;
    const dlTimeout = parseInt(cfg['download-timeout']) || 0;
    const saveMethod = cfg['save-method'] || 'local';
    const cronExpr = cfg['cron-expression'] || '';
    const checkInterval = parseInt(cfg['check-interval']) || 0;

    function isGitHubToken(token) {
        return typeof token === 'string'
            && /^(ghp_|github_pat_|gho_|ghu_|ghs_)/.test(token.trim())
            && token.trim().length >= 20;
    }

    let hasGhToken = isGitHubToken(ghToken);

    let hasNotify = false;
    if (Array.isArray(recipientUrl)) hasNotify = recipientUrl.filter(v => typeof v === 'string' && v.trim()).length > 0;
    else if (typeof recipientUrl === 'string') hasNotify = recipientUrl.trim().length > 0;

    const scheduleStr = cronExpr ? `cron: ${cronExpr}` : (checkInterval ? `${checkInterval} 分钟` : '未设置');

    const rows = [
        ['GitHub 代理', ghProxy ? esc(ghProxy.replace(/https?:\/\//, '').replace(/\/$/, '')) : '未设置', ghProxy ? 'ok' : 'warn', ghProxy ? SVG_OK : SVG_WARN],
        ['GitHub 密钥', hasGhToken ? '已配置' : '未配置', hasGhToken ? 'ok' : 'warn', hasGhToken ? SVG_OK : SVG_WARN],
        ['通知渠道', hasNotify ? '已配置' : '未配置', hasNotify ? 'ok' : 'warn', hasNotify ? SVG_OK : SVG_WARN],
        ['流媒体检测', mediaCheck ? '已开启' : '已关闭', mediaCheck ? 'ok' : 'warn', mediaCheck ? SVG_OK : SVG_WARN],
        ['测速功能', speedTestUrl ? '已启用' : '已关闭', speedTestUrl ? 'ok' : 'warn', speedTestUrl ? SVG_OK : SVG_WARN],
        ['最低速度', minSpeed > 0 ? `${minSpeed} KB/s` : '未设置', minSpeed > 0 ? 'ok' : 'warn', minSpeed > 0 ? SVG_OK : SVG_WARN],
        ['测速超时', dlTimeout > 0 ? `${dlTimeout}s` : '未设置', dlTimeout > 0 ? 'ok' : 'warn', dlTimeout > 0 ? SVG_OK : SVG_WARN],
        ['加载上次检测结果', useLastResult ? '已开启' : '已关闭', useLastResult ? 'ok' : 'warn', useLastResult ? SVG_OK : SVG_WARN],
        ['自动更新', autoUpdate ? '已开启' : '已关闭', autoUpdate ? 'ok' : 'warn', autoUpdate ? SVG_OK : SVG_WARN],
        ['存储方式', saveMethod, saveMethod !== 'local' ? 'ok' : 'muted-v', SVG_DASH],
        ['检测周期', scheduleStr, scheduleStr !== '未设置' ? 'ok' : 'warn', scheduleStr !== '未设置' ? SVG_OK : SVG_WARN],
    ];

    return `
        <div class="stat-panel">
            <div class="panel-title">关键配置状态</div>
            ${rows.map(([k, v, cls, icon]) => `
                <div class="cfg-status-row">
                    <span class="cfg-status-k">${k}</span>
                    <span class="cfg-status-v ${cls}">${icon}${v}</span>
                </div>`).join('')}
        </div>`;
}

let ipRiskTooltipPortal = null;
let ipRiskTooltipOwner = null;

function ensureIpRiskTooltipPortal() {
    if (ipRiskTooltipPortal && ipRiskTooltipPortal.isConnected) return ipRiskTooltipPortal;
    ipRiskTooltipPortal = document.createElement('div');
    ipRiskTooltipPortal.className = 'ip-risk-tooltip';
    ipRiskTooltipPortal.id = 'ipRiskTooltipPortal';
    ipRiskTooltipPortal.setAttribute('role', 'tooltip');
    document.body.appendChild(ipRiskTooltipPortal);
    return ipRiskTooltipPortal;
}

function hideIpRiskTooltip() {
    if (ipRiskTooltipPortal) ipRiskTooltipPortal.classList.remove('is-visible');
    ipRiskTooltipOwner = null;
}

function showIpRiskTooltip(segment) {
    const tooltip = ensureIpRiskTooltipPortal();
    const label = segment.getAttribute('data-risk-label') || '';
    const meaning = segment.getAttribute('data-risk-meaning') || '';
    const count = segment.getAttribute('data-risk-count') || '0';
    const percent = segment.getAttribute('data-risk-percent') || '0';

    tooltip.innerHTML = `<strong>${label} · ${meaning}</strong><span>${count} 个节点（${percent}%）</span><small>分数越低越干净：0% 低风险，100% 高风险。仅供参考！</small>`;
    tooltip.classList.add('is-visible');

    // 先放在视口内测量，再按色段位置定位；浮层挂在 body 下，不撑开 tab-content。
    tooltip.style.left = '12px';
    tooltip.style.top = '12px';
    const rect = segment.getBoundingClientRect();
    const margin = 12;
    const tooltipWidth = tooltip.offsetWidth;
    const tooltipHeight = tooltip.offsetHeight;
    const maxLeft = Math.max(margin, window.innerWidth - tooltipWidth - margin);
    const left = Math.min(maxLeft, Math.max(margin, rect.left + rect.width / 2 - tooltipWidth / 2));

    let top = rect.bottom + 9;
    if (top + tooltipHeight > window.innerHeight - margin) top = rect.top - tooltipHeight - 9;
    const maxTop = Math.max(margin, window.innerHeight - tooltipHeight - margin);
    top = Math.min(maxTop, Math.max(margin, top));

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
    ipRiskTooltipOwner = segment;
}

function closeIpRiskSegments() {
    document.querySelectorAll('.ip-risk-segment.is-open').forEach(item => item.classList.remove('is-open'));
    const active = document.activeElement;
    if (active && active.classList && active.classList.contains('ip-risk-segment')) active.blur();
    hideIpRiskTooltip();
}

function ensureIpRiskDismissHandlers() {
    if (window.__ipRiskDismissBound) return;
    window.__ipRiskDismissBound = true;

    // 点击分段条以外的任意位置时关闭；点击其他分段则由其 click 事件切换。
    document.addEventListener('pointerdown', event => {
        if (!event.target.closest || !event.target.closest('.ip-risk-indicator')) closeIpRiskSegments();
    }, true);

    // 页面滚动、触屏滑动或视口尺寸变化时关闭，避免浮层留在旧位置。
    document.addEventListener('scroll', closeIpRiskSegments, true);
    document.addEventListener('touchmove', closeIpRiskSegments, { capture: true, passive: true });
    window.addEventListener('resize', closeIpRiskSegments);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeIpRiskSegments();
    });
}

function previewIpRiskSegment(segment) {
    ensureIpRiskDismissHandlers();
    segment.parentElement.querySelectorAll('.ip-risk-segment').forEach(item => {
        if (item !== segment) item.classList.remove('is-open');
    });
    showIpRiskTooltip(segment);
}

function hideIpRiskSegmentTooltip(segment) {
    if (!segment.classList.contains('is-open') && ipRiskTooltipOwner === segment) hideIpRiskTooltip();
}

function toggleIpRiskSegment(segment) {
    ensureIpRiskDismissHandlers();
    const parent = segment.parentElement;
    const wasOpen = segment.classList.contains('is-open');
    parent.querySelectorAll('.ip-risk-segment').forEach(item => item.classList.remove('is-open'));
    if (wasOpen) {
        hideIpRiskTooltip();
    } else {
        segment.classList.add('is-open');
        showIpRiskTooltip(segment);
    }
}

function buildIpRiskIndicator(ipRisk) {
    const total = Number(ipRisk.scored_count || 0);
    if (total <= 0) return '';
    const distribution = ipRisk.score_distribution || {};
    const buckets = [
        { label: '0–19', meaning: '低风险', min: 0, max: 19, color: '#16a34a' },
        { label: '20–39', meaning: '较低风险', min: 20, max: 39, color: '#84a90b' },
        { label: '40–59', meaning: '中等风险', min: 40, max: 59, color: '#d6a329' },
        { label: '60–79', meaning: '较高风险', min: 60, max: 79, color: '#ea8a24' },
        { label: '80–100', meaning: '高风险', min: 80, max: 100, color: '#dc4545' },
    ];
    const counts = buckets.map(bucket => Object.entries(distribution).reduce((sum, [raw, value]) => {
        const score = Number.parseFloat(String(raw).replace('%', '').trim());
        return Number.isFinite(score) && score >= bucket.min && score <= bucket.max
            ? sum + Math.max(0, Number(value) || 0) : sum;
    }, 0));
    return `<div class="ip-risk-indicator" role="group" aria-label="IP 风险分布">
        ${buckets.map((bucket, i) => counts[i] > 0 ? `
            <button type="button" class="ip-risk-segment" style="flex-basis:${(counts[i] / total * 100).toFixed(3)}%;background:${bucket.color}"
                data-risk-label="${bucket.label}" data-risk-meaning="${bucket.meaning}"
                data-risk-count="${counts[i]}" data-risk-percent="${(counts[i] / total * 100).toFixed(1)}"
                aria-label="${bucket.label}，${bucket.meaning}，${counts[i]} 个，占 ${(counts[i] / total * 100).toFixed(1)}%"
                onmouseenter="previewIpRiskSegment(this)" onmouseleave="hideIpRiskSegmentTooltip(this)"
                onfocus="previewIpRiskSegment(this)" onblur="hideIpRiskSegmentTooltip(this)"
                onclick="toggleIpRiskSegment(this)">
            </button>` : '').join('')}
    </div>`;
}

function renderOverview(r, ci, ga, subCount, geoCount, protoCount, cfg) {
    cfg = cfg || {};
    document.getElementById('heroSummary').innerHTML =
        `<div class="hero-summary"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><div class="hero-summary-text">${buildHeroSentence(ci, ga)}</div></div>`;

    const minSpeedVal = ci.check_min_speed;
    const minSpeedStr = (minSpeedVal && String(minSpeedVal) !== '0') ? minSpeedVal + ' KB/s' : '未开启';
    const total = parseCount(ga.alive_count);
    const checked = parseCount(ci.check_count_raw);
    const qm = ga.quality_metrics || {}, cfd = qm.cf_details || {};
    const cfCon = cfd['consistent_¹⁺'] || {}, cfIncon = cfd['inconsistent_⁰'] || {};
    let vps = {};
    for (const [k, v] of Object.entries(qm)) { if (k.startsWith('vps_details') && typeof v === 'object') { vps = v; break; } }
    const cfConTotal = Object.values(cfCon).reduce((a, b) => a + b, 0);
    const vpsTotal = Object.values(vps).reduce((a, b) => a + b, 0);

    const passRate = checked > 0 ? Math.min(100, total / checked * 100) : 0;
    const chips = [
        { label: '可用节点', value: total, sub: `共检测 ${ci.check_count_raw || '-'}`, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`, color: 'var(--chip-nodes)' },
        { label: '通过率', value: fmtRate(passRate), sub: `速度下限 ${minSpeedStr}`, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`, color: passRate >= 5 ? 'var(--chip-passrate-good)' : passRate > 0 ? 'var(--chip-passrate-warn)' : 'var(--chip-passrate-bad)' },
        { label: '覆盖地区', value: geoCount, sub: '国家/地区', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`, color: 'var(--chip-geo)' },
        { label: '协议种类', value: protoCount, sub: '协议分布', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`, color: 'var(--chip-proto)' },
        { label: 'CF 中转', value: cfConTotal, sub: total ? Math.round(cfConTotal / total * 100) + '%' : '0%', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>`, color: 'var(--chip-cf)' },
        { label: '独立 VPS', value: vpsTotal, sub: total ? Math.round(vpsTotal / total * 100) + '%' : '0%', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>`, color: 'var(--chip-vps)' },
        { label: '流量消耗', value: ci.check_traffic_total || '-', sub: `耗时 ${ci.check_duration || '-'}`, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`, color: 'var(--chip-traffic)' },
        { label: '活跃订阅', value: subCount, sub: `检测时间 ${ci.check_time || '-'}`, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`, color: 'var(--chip-sub)' },
    ];
    document.getElementById('summaryChips').innerHTML = chips.map(c =>
        `<div class="summary-chip"><div class="chip-icon" style="background:color-mix(in srgb,${c.color} 12%,transparent);color:${c.color}">${c.icon}</div><div class="chip-value" style="color:${c.color}">${c.value}</div><div class="chip-label">${c.label}</div><div class="chip-sub">${c.sub || ''}</div></div>`
    ).join('');

    // 媒体 & AI 解锁直接读取结构化 platform_results，避免 summary Top 项截断。
    const platformResults = ga.platform_results || {};
    const platformOrder = [
        'GPT+', 'GPT',
        'Claude', 'Claudeˀ', 'Gemini', 'Geminiˀ', 'Copilot', 'Copilotˀ', 'Muse AI', 'YouTube', 'Netflix', 'Disney+', 'TikTok', 'Spotify', 'X'
    ];
    let unlockData = platformOrder
        .filter(name => Number(platformResults[name] || 0) > 0)
        .map(name => ({
            name, count: Number(platformResults[name]), color: platformColor(name,
                ['GPT+', 'GPT', 'Gemini', 'Geminiˀ', 'Copilot', 'Copilotˀ', 'Claude', 'Claudeˀ', 'Muse AI'].includes(name) ? 'ai' : 'media')
        }));
    if (!Object.keys(platformResults).length) unlockData = parseUnlockFromSummary((r.summary || '').trim());
    document.getElementById('unlockSection').innerHTML = unlockData.length
        ? `<div class="section-title">媒体 &amp; AI 解锁</div><div class="unlock-row" style="margin-bottom:16px">${unlockData.map(u => `<span class="unlock-tag"><span class="ut-dot" style="background:${u.color}"></span>${u.name}<span class="ut-count" style="color:${u.color}">${u.count}</span></span>`).join('')}</div>` : '';

    // 与管理页保持一致：仅显示无文字分段条，悬停/点击查看评分区间详情。
    document.getElementById('ipRiskOverview').innerHTML = buildIpRiskIndicator(ga.ip_risk || {});

    // 配置快览面板
    const cfgPanel = buildCfgStatusPanel(cfg, ci);

    // 线路质量面板
    const cfRatio = qm.cf_consistent_ratio || `${Math.round(cfConTotal / Math.max(1, total) * 100)}%`;
    const vpsRatioStr = `${Math.round(vpsTotal / Math.max(1, total) * 100)}%`;
    const cfBlock = cfd['blocked_⁻¹'] || {};
    const qualityPanel = `
        <div class="stat-panel">
            <div class="panel-title">线路质量</div>
            <div class="quality-row">
                <div class="quality-item card-cf"><div class="quality-val">${cfRatio}</div><div class="quality-label">CF 中转 ¹⁺⁰</div></div>
                <div class="quality-item card-vps"><div class="quality-val">${vpsRatioStr}</div><div class="quality-label">独立 VPS ²</div></div>
            </div>
            <div class="cf-breakdown">
                ${cfGroup('CF 一致 ¹⁺', cfCon, 'var(--success)')}
                ${cfGroup('CF 不一致 ⁰', cfIncon, 'var(--warning)')}
                ${Object.keys(cfBlock).length ? cfGroup('CF 异常 ⁻¹', cfBlock, 'var(--danger)') : ''}
                ${cfGroup('独立 VPS ²', vps, 'var(--chip-vps)')}
            </div>
        </div>`;

    // 快速导航面板
    const navPanel = `
        <div class="stat-panel">
            <div class="panel-title">快速导航</div>
            ${[
            ['geo', '地理分布', `${geoCount} 个地区`, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`],
            ['proto', '协议分析', `${protoCount} 种协议`, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`],
            ['subs', '订阅排名', `${subCount} 个活跃`, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`],
            ['cfgana', '配置分析', '运行参数', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/></svg>`],
        ].map(([tab, label, sub, icon]) =>
            `<button class="nav-card" onclick="switchTab('${tab}')"><div class="nav-card-left">${icon}<span class="nav-card-label">${label}</span></div><div class="nav-card-right">${sub}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></div></button>`
        ).join('')}
        </div>`;

    document.getElementById('overviewExtra').innerHTML = `
        <div class="section-title">概况</div>
        <div class="overview-grid-3">${qualityPanel}${cfgPanel}${navPanel}</div>`;
}

function buildHeroSentence(ci, ga) {
    const total = ga.alive_count || 0, geo = Object.keys(ga.geography_distribution || {}).length;
    const qm = ga.quality_metrics || {}, cfRatio = qm.cf_consistent_ratio || '';
    const speed = ci.check_min_speed, speedStr = (speed && String(speed) !== '0') ? `，速度下限 <span class="hl">${speed} KB/s</span>` : '';
    return `本次检测耗时 <span class="hl">${ci.check_duration || '-'}</span>，消耗流量 <span class="hl">${ci.check_traffic_total || '-'}</span>，共检测 <span class="hl">${ci.check_count_raw || '-'}</span> 个节点${speedStr}，获得 <span class="hl-ok">${total}</span> 个可用节点，覆盖 <span class="hl">${geo}</span> 个国家/地区` + (cfRatio ? `，CF 中转占比 <span class="hl">${cfRatio}</span>` : '') + '。';
}

function parseUnlockFromSummary(text) {
    const result = [];
    // 按分类分别解析，保留 category 信息用于回退色
    const sections = [
        { regex: /流媒体解锁:\s*\[([^\]]*)\]/, category: 'media' },
        { regex: /AI 解锁\[([^\]]*)\]/, category: 'ai' },
    ];
    for (const { regex, category } of sections) {
        const m = text.match(regex);
        if (!m) continue;
        for (const item of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
            const [name, count] = item.split(':').map(s => s.trim());
            if (name && count && name !== 'OpenAI') {
                result.push({
                    name,
                    count,
                    // 直接调用 platformColor，回退色按分类区分
                    color: platformColor(name, category),
                });
            }
        }
    }
    return result;
}

function cfGroup(title, obj, color) {
    const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]); if (!entries.length) return '';
    return `<div class="cf-group"><span class="cf-group-title" style="color:${color}">${title}</span><span class="cf-tags">${entries.map(([k, v]) => `<span class="cf-tag">${k}<em>${v}</em></span>`).join('')}</span></div>`;
}

// 地区映射
const GEO_REGIONS = {
    // ── 亚洲 (Asia) ──
    CN: '亚洲', HK: '亚洲', TW: '亚洲', JP: '亚洲', KR: '亚洲', MN: '亚洲', MO: '亚洲', KP: '亚洲',
    SG: '亚洲', TH: '亚洲', MY: '亚洲', ID: '亚洲', VN: '亚洲', PH: '亚洲', MM: '亚洲', KH: '亚洲',
    LA: '亚洲', BN: '亚洲', TL: '亚洲', IN: '亚洲', BD: '亚洲', PK: '亚洲', LK: '亚洲', NP: '亚洲',
    AF: '亚洲', BT: '亚洲', MV: '亚洲', KZ: '亚洲', UZ: '亚洲', TM: '亚洲', KG: '亚洲', TJ: '亚洲',
    GE: '亚洲', AM: '亚洲', AZ: '亚洲',

    // ── 中东 (Middle East) ──
    TR: '中东', IL: '中东', AE: '中东', SA: '中东', QA: '中东', KW: '中东', IQ: '中东', IR: '中东',
    JO: '中东', LB: '中东', OM: '中东', BH: '中东', YE: '中东', SY: '中东', PS: '中东',

    // ── 欧洲 (Europe) ──
    GB: '欧洲', FR: '欧洲', DE: '欧洲', NL: '欧洲', BE: '欧洲', LU: '欧洲', CH: '欧洲', AT: '欧洲',
    IE: '欧洲', PT: '欧洲', ES: '欧洲', IT: '欧洲', GR: '欧洲', MT: '欧洲', CY: '欧洲', MC: '欧洲',
    LI: '欧洲', AD: '欧洲', SM: '欧洲', VA: '欧洲', SE: '欧洲', NO: '欧洲', DK: '欧洲', FI: '欧洲',
    IS: '欧洲', RU: '欧洲', UA: '欧洲', BY: '欧洲', MD: '欧洲', LT: '欧洲', LV: '欧洲', EE: '欧洲',
    PL: '欧洲', CZ: '欧洲', SK: '欧洲', HU: '欧洲', RO: '欧洲', BG: '欧洲', HR: '欧洲', RS: '欧洲',
    SI: '欧洲', BA: '欧洲', MK: '欧洲', AL: '欧洲', ME: '欧洲', XK: '欧洲',

    // ── 北美 (North America & Caribbean) ──
    US: '北美', CA: '北美', MX: '北美', GT: '北美', BZ: '北美', HN: '北美', SV: '北美', NI: '北美',
    CR: '北美', PA: '北美', CU: '北美', JM: '北美', HT: '北美', DO: '北美', PR: '北美', TT: '北美',
    BB: '北美',

    // ── 南美 (South America) ──
    CO: '南美', VE: '南美', GY: '南美', SR: '南美', BR: '南美', EC: '南美', PE: '南美', BO: '南美',
    PY: '南美', UY: '南美', AR: '南美', CL: '南美',

    // ── 非洲 (Africa) ──
    MA: '非洲', DZ: '非洲', TN: '非洲', LY: '非洲', EG: '非洲', SD: '非洲', SS: '非洲', MR: '非洲',
    SN: '非洲', GM: '非洲', GW: '非洲', GN: '非洲', SL: '非洲', LR: '非洲', CI: '非洲', GH: '非洲',
    TG: '非洲', BJ: '非洲', NG: '非洲', BF: '非洲', ML: '非洲', NE: '非洲', CM: '非洲', CF: '非洲',
    TD: '非洲', GQ: '非洲', GA: '非洲', CG: '非洲', CD: '非洲', AO: '非洲', ET: '非洲', ER: '非洲',
    DJ: '非洲', SO: '非洲', KE: '非洲', UG: '非洲', RW: '非洲', BI: '非洲', TZ: '非洲', MZ: '非洲',
    MW: '非洲', ZM: '非洲', ZW: '非洲', MG: '非洲', ZA: '非洲', NA: '非洲', BW: '非洲', LS: '非洲',
    SZ: '非洲',

    // ── 大洋洲 (Oceania) ──
    AU: '大洋洲', NZ: '大洋洲', PG: '大洋洲', FJ: '大洋洲', SB: '大洋洲', VU: '大洋洲', WS: '大洋洲',
    TO: '大洋洲', KI: '大洋洲', FM: '大洋洲', PW: '大洋洲',
};

const REGION_COLORS = {
    '亚洲': '#0ea5a0',
    '欧洲': '#7c3aed',
    '北美': '#2563eb',
    '南美': '#059669',
    '中东': '#d97706',
    '非洲': '#dc2626',
    '大洋洲': '#db2777',
    '其他': '#64748b',
};

// accent 渐变色列表（前 10 名用彩色，其余统一用 muted）
const GEO_TOP_COLORS = [
    '#0ea5a0', '#7c3aed', '#2563eb', '#d97706', '#db2777',
    '#059669', '#0891b2', '#be185d', '#dc2626', '#64748b',
];

function renderGeo(ga) {
    const geoEl = document.getElementById('geoBars');
    geoEl.style.cssText = 'display:block';

    const geo = ga.geography_distribution || {};
    const entries = Object.entries(geo).sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
        geoEl.innerHTML = '<div style="padding:16px;color:var(--muted);font-size:13px">暂无地区数据</div>';
        return;
    }

    const geoTotal = entries.reduce((a, [, v]) => a + v, 0) || 1;
    const maxVal = entries[0]?.[1] || 1;
    const top10 = entries.slice(0, 10);
    const rest = entries.slice(10);

    // 大区汇总
    const regionMap = {};
    for (const [k, v] of entries) {
        const r = GEO_REGIONS[k] || '其他';
        regionMap[r] = (regionMap[r] || 0) + v;
    }
    const regionEntries = Object.entries(regionMap).sort((a, b) => b[1] - a[1]);

    const regionBar = regionEntries.map(([r, v]) =>
        `<div class="geo-region-seg" style="flex:${Math.max(1, v)};background:${REGION_COLORS[r] || '#64748b'}" title="${r}: ${v}"></div>`
    ).join('');

    const regionLegend = regionEntries.map(([r, v]) =>
        `<div class="geo-region-item"><span class="geo-region-dot" style="background:${REGION_COLORS[r] || '#64748b'}"></span><strong>${r}</strong>&nbsp;${v}&nbsp;<span style="opacity:.6">${Math.round(v / geoTotal * 100)}%</span></div>`
    ).join('');

    // Top 10
    const topRows = top10.map(([k, v], i) => {
        const pct = Math.round(v / geoTotal * 100);
        const color = GEO_TOP_COLORS[i] || '#64748b';
        return `<div class="geo-top-row">
            <span class="geo-top-rank">${i + 1}</span>
            <span class="geo-top-key">${k}</span>
            <div class="geo-top-bar-wrap"><div class="geo-top-bar" style="width:${Math.round(v / maxVal * 100)}%;background:${color}"></div></div>
            <span class="geo-top-val">${v}</span>
            <span class="geo-top-pct">${pct}%</span>
        </div>`;
    }).join('');

    // 其余国家两列
    let restHTML = '';
    if (rest.length) {
        const half = Math.ceil(rest.length / 2);
        const restMax = rest[0]?.[1] || 1;
        const restRow = ([k, v]) => {
            const pct = Math.round(v / geoTotal * 100);
            return `<div class="geo-all-row">
                <span class="geo-all-key">${k}</span>
                <div class="geo-all-bar-wrap"><div class="geo-all-bar" style="width:${Math.round(v / restMax * 100)}%;background:var(--border);filter:brightness(1.6)"></div></div>
                <span class="geo-all-val">${v}</span>
                <span class="geo-all-pct">${pct}%</span>
            </div>`;
        };
        restHTML = `
            <div style="border-top:1px solid var(--border);margin-top:6px">
                <div class="geo-section-title">其他地区（${rest.length} 个）</div>
                <div class="geo-all-grid">
                    <div class="geo-all-col">${rest.slice(0, half).map(restRow).join('')}</div>
                    <div class="geo-all-col">${rest.slice(half).map(restRow).join('')}</div>
                </div>
            </div>`;
    }

    // 摘要行
    const top3 = entries.slice(0, 3).map(([k, v]) =>
        `<strong>${k}</strong> ${Math.round(v / geoTotal * 100)}%`
    ).join(' &ensp;·&ensp; ');

    geoEl.innerHTML = `
        <div style="padding:14px 16px 0">
            <div class="section-title" >大区分布</div>
            <div class="geo-region-bar">${regionBar}</div>
            <div class="geo-region-legend">${regionLegend}</div>
            <div class="section-title" >Top ${top10.length}</div>
            <div class="geo-top-list">${topRows}</div>
        </div>
        ${restHTML}`;

    const geoView = document.querySelector('.geo-view');
    if (geoView) {
        const old = geoView.querySelector('.geo-summary');
        if (old) old.remove();
        geoView.insertAdjacentHTML('beforeend', `
            <div class="geo-summary">
                <div class="geo-summary-item-left">
                    <div class="geo-summary-item">共 <strong>${entries.length}</strong> 个地区</div>
                    <div class="geo-summary-item">节点数 <strong>${geoTotal}</strong></div>
                </div>
                <div class="geo-summary-item-right">前三：${top3}</div>
            </div>`);
    }

    // 飞行地图初始化
    const mapSlot = document.getElementById('mapSlot');
    if (mapSlot && entries.length) {
        mapSlot.style.display = 'flex';
        if (_geoMapInstance) { _geoMapInstance.destroy(); _geoMapInstance = null; }

        const origin = guessOrigin();
        _geoMapInstance = new GeoFlightMap(mapSlot, entries, origin);
    }
}

const PROTO_COLORS = {
    vless: '#0ea5a0', vmess: '#d97706', trojan: '#7c3aed', ss: '#2563eb', ssr: '#1d4ed8',
    http: '#059669', https: '#059669', socks5: '#64748b', hysteria: '#db2777', hysteria2: '#be185d', tuic: '#0891b2',
    masque: '#10b981', naive: '#0d9488', shadowquic: '#d97706',  tsubasa: '#4f46e5',
    easytier: '#2563eb', zerotier: '#64748b',
    wireguard: '#ef4444', tailscale: '#ef4444', openvpn: '#ef4444',
    snell: '#ea580c', 'gost-relay': '#0284c7', mieru: '#059669', sudoku: '#059669', anytls: '#0d9488',
    ssh: '#ef4444', trusttunnel: '#64748b'
};

function getProtoColor(name) { return PROTO_COLORS[name.toLowerCase().replace(/[^a-z0-9]/g, '')] || '#94a3b8'; }

/* ── Mihomo 全协议图鉴 & 深度分析字典 ── */
const PROTO_INFO = {
    vless: {
        name: 'VLESS',
        desc: '当前跨境代理的首选协议。配合 REALITY 实现免域名/免证书伪装，配合 Vision 可消除 TLS-in-TLS 特征。',
        pro: '极低延迟、抗审查能力极强、无需真实域名',
        con: '服务端配置稍显复杂',
        gfw: { level: '极低', color: 'var(--success)' },
        exp: '目前最稳健的主力协议，开发者与社区推荐组合：VLESS + REALITY + Vision。'
    },
    vmess: {
        name: 'VMess',
        desc: 'V2Ray 经典协议。具备极其丰富的传输层组合（WS, gRPC, HTTP2 等），但核心特征已较老旧。',
        pro: '生态极其成熟、客户端兼容性极佳',
        con: '协议头部开销大、原版易被主动探测',
        gfw: { level: '中高', color: 'var(--warning)' },
        exp: '裸协议特征明显，当下严重依赖 WS+TLS 等外层伪装，属于“能用但不推荐首选”的过渡期协议。'
    },
    trojan: {
        name: 'Trojan',
        desc: '将流量完全伪装成常规的 HTTPS 网页流量，使其融入正常的网络背景中。',
        pro: '伪装逻辑简单有效、服务端性能极好',
        con: '强依赖真实域名和证书，存在 TLS-in-TLS 嗅探风险',
        gfw: { level: '中等', color: 'var(--warning)' },
        exp: '建站伪装与代理穿透二合一的经典选择，但近年对未备案 HTTPS 流量的主动探测让其偶尔出现断流。'
    },
    ss: {
        name: 'Shadowsocks (SS)',
        desc: '轻量级代理的经典标准。原版已被精准识别，但 Mihomo 支持强大的新型插件（Shadow-TLS, RestLS, JLS）。',
        pro: '加密解密极快、系统资源占用近乎为零',
        con: '无插件裸协议极易被主动探测并阻断',
        gfw: { level: '极高(原版) / 极低(带插件)', color: 'var(--danger)' },
        exp: '搭配 Shadow-TLS 或 RestLS 后焕发第二春，不仅隐蔽性极佳，且性能远超 V2Ray 系，极客玩家最爱。'
    },
    ssr: {
        name: 'ShadowsocksR (SSR)',
        desc: '早期为了绕过网络审查而在 SS 基础上添加混淆的分支协议。',
        pro: '老旧设备与服务端仍有存量支持',
        con: '混淆特征已被机器学习完全掌握，基本停更',
        gfw: { level: '极高', color: 'var(--danger)' },
        exp: '时代的眼泪。仅在极其宽松的网络环境下才能维持连接，随时可能被封禁 IP。'
    },
    hysteria2: {
        name: 'Hysteria 2 (Hy2)',
        desc: '弱网拯救者。基于 QUIC 协议，采用自定义拥塞控制算法，强行抢占带宽。',
        pro: '抗丢包极强、底层网络劣化时仍可保持高速',
        con: '容易被部分运营商的 UDP QoS 降速或阻断',
        gfw: { level: '中等', color: 'var(--warning)' },
        exp: '晚高峰体验极佳，高画质流媒体秒开。但如果宽带运营商疯狂针对 UDP 流量，会导致断流。'
    },
    hysteria: {
        name: 'Hysteria (v1)',
        desc: '第一代基于 QUIC 的多路复用协议，伪装能力相对较弱。',
        pro: '弱网提速效果明显',
        con: '特征明显，易被针对性阻断',
        gfw: { level: '高', color: 'var(--danger)' },
        exp: '已逐渐被各路服务商和开发者淘汰，强烈建议服务端升级到 Hysteria 2。'
    },
    tuic: {
        name: 'TUIC',
        desc: '同样基于 QUIC 的网络协议，主打 0-RTT 极速握手，原生支持 UDP 转发。',
        pro: '首包延迟极低、非常适合游戏与网页秒开',
        con: '同样受限于国内运营商对 UDP 流量的严厉管控',
        gfw: { level: '中等', color: 'var(--warning)' },
        exp: '在良好网络下体验比 Hy2 更顺滑，没有那么“暴力”，但同理看重当地运营商的 UDP 策略。'
    },
    masque: {
        name: 'Masque',
        desc: '基于 IETF 标准的 HTTP/3 代理协议，未来趋势。流量特征完全等同于正常现代网页。',
        pro: '标准协议、深度伪装、多路复用',
        con: '目前生态起步中，服务端部署较少',
        gfw: { level: '低', color: 'var(--success)' },
        exp: 'Mihomo 率先支持的潜力新星。完全遵循标准规范，审查系统很难将其与正常浏览分离，被寄予厚望。'
    },
    naive: {
        name: 'Naive',
        desc: '基于 HTTP CONNECT 的代理协议，可使用 HTTPS、HTTP 或 QUIC 承载连接，并支持 ECH 与 UDP-over-TCP。',
        pro: '可复用常见 HTTPS / HTTP 流量形态，支持 UDP over TCP',
        con: '需要兼容的 Naive 服务端；UDP 转发还要求服务端支持 UoT',
        gfw: { level: '较低', color: 'var(--success)' },
        exp: '适合已有 NaiveProxy 服务端的场景。协议类型、SNI、ECH 与隧道超时等参数需与服务端部署相匹配。'
    },
    shadowquic: {
        name: 'ShadowQUIC',
        desc: '结合加密代理与 QUIC 传输层的协议，Mihomo 默认启用 JLS，无需单独配置 jls-opts。',
        pro: '基于 QUIC，支持多种拥塞控制与数据报参数调优',
        con: '生态相对小众，连接质量依赖底层 UDP 网络',
        gfw: { level: '中等', color: 'var(--warning)' },
        exp: '配置重点是认证信息、SNI、ALPN、QUIC 版本及拥塞控制参数；具体可用组合取决于服务端。'
    },
    easytier: {
        name: 'EasyTier',
        desc: '基于点对点网络与中继的去中心化虚拟组网方案，可将分散设备连接到同一 IPv4 overlay 网络。',
        pro: '适合异地组网、内网穿透与私有网络互联，支持多种 peer 接入方式',
        con: '需要配置网络名称、peer 或 listener；overlay 网络目前仅支持 IPv4',
        gfw: { level: '较高', color: 'var(--danger)' },
        exp: '这是组网类型而非传统公网代理。只有路由规则或策略组实际选中该节点时，EasyTier 网络才会启动。'
    },
    zerotier: {
        name: 'ZeroTier',
        desc: '基于 SDN 的虚拟组网方案，通过网络 ID 将设备加入同一逻辑局域网。',
        pro: '适合跨设备私有网络互联，支持自定义 Planet、Orbit 与 IP 栈参数',
        con: '需要可用的 ZeroTier 网络 ID 与网络基础设施，连通性受底层 UDP / NAT 环境影响',
        gfw: { level: '较高', color: 'var(--danger)' },
        exp: '这是 overlay 组网类型，不是通用的公网代理协议；配置时需提供 network ID，并按需设置 identity、Planet 或 Orbit。'
    },
    tsubasa: {
    name: 'Tsubasa',
    desc: '面向弱网链路的 UDP 隧道与 VPN 工具，可承载单个应用的 UDP 流量或整机 IP 流量。',
    pro: '支持 FEC 前向纠错、多路径传输、丢包恢复、乱序重组与数据包尺寸规避，并支持 QUIC 外观伪装及 TCP 传输回退',
    con: '需要在通信两端部署对应组件并配置共享密码与服务器地址；完整 VPN 功能需要配置虚拟网卡、路由及服务端参数',
    gfw: { level: '中等', color: 'var(--warning)' },
    exp: '这是独立的 UDP 隧道与 VPN 工具，而非传统代理协议。支持 tsubasa-client/server 转发单应用 UDP 流量，也可通过 tsubasa-tun 建立全设备 VPN 隧道；适合跨境弱网、丢包和多路径网络环境。'
    },
    wireguard: {
        name: 'WireGuard',
        desc: '现代 VPN 协议标准。完全没有针对网络审查的混淆设计，明文特征明显。',
        pro: '内核级集成、组网神器、超高吞吐',
        con: '非隐蔽协议，跨境连接一秒封锁',
        gfw: { level: '致命', color: 'var(--danger)' },
        exp: '绝对不要用于跨境代理直连！主要配合 WARP 提取节点解锁流媒体，或在国内进行内网穿透。'
    },
    tailscale: {
        name: 'Tailscale',
        desc: '基于 WireGuard 的零信任 Mesh VPN 网络。',
        pro: '跨设备异地组网神兵利器',
        con: '流量未做强混淆，不具备抗审查能力',
        gfw: { level: '致命', color: 'var(--danger)' },
        exp: '主要用于内网设备互联互通（例如随时连回家中软路由），跨境大流量极易被阻断。'
    },
    openvpn: {
        name: 'OpenVPN',
        desc: '传统的企业级 VPN 协议，依赖复杂的证书校验。',
        pro: '极其成熟、企业及路由设备原生支持',
        con: '握手特征太明显，已被审查系统彻底识别',
        gfw: { level: '必封', color: 'var(--danger)' },
        exp: '仅适合无网络审查的常规异地组网，极易被特征识别干预，千万别用来跨境互联。'
    },
    snell: {
        name: 'Snell',
        desc: 'Surge 团队开发的闭源协议，Mihomo 通过逆向兼容实现支持。',
        pro: '配置极简、非常适合私有小圈子使用',
        con: '闭源黑盒、无针对深层审查的重型混淆',
        gfw: { level: '较高', color: 'var(--danger)' },
        exp: '在国内互联或深港 IPLC 专线等环境体验极佳，但不适合直接跨国公网裸连。'
    },
    gostrelay: {
        name: 'GOST Relay',
        desc: '用于构建多级代理链路的隧道转发协议。',
        pro: '灵活的链式转发与内网穿透',
        con: '非直接抗审查代理协议',
        gfw: { level: '中高', color: 'var(--warning)' },
        exp: '适合高级玩家折腾中转机（国内入口 -> 海外落地机）的隧道搭建，不建议直接用于跨境穿透。'
    },
    mieru: {
        name: 'Mieru',
        desc: '专注于抗主动探测的现代代理协议，设计思路上避免了传统代理的连接特征。',
        pro: '强混淆，极难被深度包检测嗅探',
        con: '客户端生态极小',
        gfw: { level: '较低', color: 'var(--success)' },
        exp: '主打低调隐蔽，适合高危敏感时期作为备用的保底连接通道。'
    },
    sudoku: {
        name: 'Sudoku',
        desc: '结合 HTTPMask 的新型防封锁协议，支持创新的纯下行流量伪装。',
        pro: '首创非对称流量特征，隐蔽性极强',
        con: '配置复杂，有一定性能损耗',
        gfw: { level: '低', color: 'var(--success)' },
        exp: '硬核防封利器，可彻底避开传统的对称双向流量特征检测。'
    },
    anytls: {
        name: 'AnyTLS',
        desc: '专注于任意 TLS 版本层伪装的小众隧道协议。',
        pro: '灵活适配各种 TLS 指纹',
        con: '局限在小众极客圈子',
        gfw: { level: '较低', color: 'var(--success)' },
        exp: '适合有独立服务器并喜欢折腾真实建站伪装的高阶玩家。'
    },
    ssh: {
        name: 'SSH',
        desc: '老牌系统远程终端与端口转发协议。',
        pro: '服务器原生标配、零安装成本',
        con: '明文握手，容易被机器识别干预',
        gfw: { level: '必封', color: 'var(--danger)' },
        exp: '仅作为临时内网维护手段，大流量跨境会立刻引发连接重置甚至 IP 被封禁。'
    },
    http: {
        name: 'HTTP / HTTPS',
        desc: '最古老的标准代理协议。',
        pro: '所有软件均原生支持，兼容性无敌',
        con: '无任何隐蔽抗审查能力（HTTP 为明文）',
        gfw: { level: '必封', color: 'var(--danger)' },
        exp: '仅限局域网内作为前置代理，或落地机的链式内网分发，不可用于穿越公网审查。'
    },
    socks5: {
        name: 'Socks5',
        desc: '网络层标准代理，支持 TCP/UDP。',
        pro: '通用性极强，基本所有应用都支持',
        con: '不加密、无混淆',
        gfw: { level: '必封', color: 'var(--danger)' },
        exp: '用于软路由内网局域网分发，绝对不可暴露在公网或用于跨境连接。'
    }
};

function getProtoInfoDetailed(name) {
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (key === 'hy2' || key === 'hysteria2') return PROTO_INFO['hysteria2'];
    if (key === 'hysteria' || key === 'hy') return PROTO_INFO['hysteria'];
    if (key === 'wg') return PROTO_INFO['wireguard'];
    if (key === 'gost' || key === 'gostrelay') return PROTO_INFO['gostrelay'];
    if (key === 'trusttunnel') return {
        name: 'TrustTunnel',
        desc: '小众高性能隧道协议',
        pro: '支持底层复用与健康检查', con: '生态极小',
        gfw: { level: '未知', color: 'var(--muted)' }, exp: '小众隧道方案，不建议作为主要的跨境代理手段。'
    };
    return PROTO_INFO[key] || {
        name: name.toUpperCase(),
        desc: '小众或新型网络代理协议，提供基础的数据中转功能。',
        pro: '灵活多样', con: '生态较小、特征未知',
        gfw: { level: '未知', color: 'var(--muted)' },
        exp: 'Mihomo 社区支持的扩展协议，建议参考官方文档进行配置与调优。'
    };
}

function buildDonutSVG(entries, total, size) {
    size = size || 110;
    const r = size * 0.38, cx = size / 2, cy = size / 2;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    const GAP = circumference * 0.008;

    const segments = entries.map(([k, v]) => {
        const frac = v / total;
        const dash = Math.max(0, circumference * frac - GAP);
        const color = getProtoColor(k);
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}"
            fill="none" stroke="${color}" stroke-width="${size * 0.13}"
            stroke-dasharray="${dash} ${circumference - dash}"
            stroke-dashoffset="${-offset}"
            stroke-linecap="butt"
            style="transition:stroke-dasharray .6s cubic-bezier(.4,0,.2,1)"/>`;
        offset += circumference * frac;
        return seg;
    });

    const inner = `<text x="${cx}" y="${cy - 4}" text-anchor="middle"
        font-size="${size * 0.17}" font-weight="800" fill="var(--fg)">${total}</text>
        <text x="${cx}" y="${cy + size * 0.13}" text-anchor="middle"
        font-size="${size * 0.1}" fill="var(--muted)">节点</text>`;

    return `<svg class="proto-donut-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${size * 0.13}"/>
        ${segments.join('')}
        <g style="transform:rotate(90deg);transform-origin:${cx}px ${cy}px">${inner}</g>
    </svg>`;
}

function renderProto(ga) {
    const proto = ga.protocol_distribution || {};
    const total = ga.alive_count || 1;
    const entries = Object.entries(proto).sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
        document.getElementById('protoContent').innerHTML = '<p style="color:var(--muted);font-size:13px">暂无协议数据</p>';
        return;
    }

    const donutSVG = buildDonutSVG(entries, total, 110);
    const donutList = entries.map(([k, v]) => {
        const pct = Math.round(v / total * 100);
        const color = getProtoColor(k);
        return `<div class="proto-donut-row" data-proto="${k}">
            <span class="proto-donut-dot" style="background:${color}"></span>
            <span class="proto-donut-name" style="color:${color}">${k.toUpperCase()}</span>
            <div class="proto-donut-bar-wrap"><div class="proto-donut-bar" style="width:${pct}%;background:${color}"></div></div>
            <span class="proto-donut-val">${v}</span>
            <span class="proto-donut-pct">${pct}%</span>
        </div>`;
    }).join('');

    // 顶部概要数据行
    const topProto = entries[0];
    const protoStatRow = `<div class="proto-stat-row">
        <div class="proto-stat-item"><div class="proto-stat-val">${total}</div><div class="proto-stat-label">节点总量</div></div>
        <div class="proto-stat-item"><div class="proto-stat-val">${entries.length}</div><div class="proto-stat-label">协议种类</div></div>
        ${topProto ? `<div class="proto-stat-item"><div class="proto-stat-val" style="color:${getProtoColor(topProto[0])}">${topProto[0].toUpperCase()}</div><div class="proto-stat-label">主力协议 ${Math.round(topProto[1] / total * 100)}%</div></div>` : ''}
        ${entries.length > 1 ? `<div class="proto-stat-item"><div class="proto-stat-val" style="color:${getProtoColor(entries[1][0])}">${entries[1][0].toUpperCase()}</div><div class="proto-stat-label">次要协议 ${Math.round(entries[1][1] / total * 100)}%</div></div>` : ''}
    </div>`;

    // 堆叠色条
    const stackBar = entries.map(([k, v]) =>
        `<div class="proto-summary-seg" style="flex:${Math.max(2, Math.round(v / total * 100))};background:${getProtoColor(k)}" title="${k}: ${v} (${Math.round(v / total * 100)}%)"></div>`
    ).join('');

    // 协议卡片
    const cards = entries.map(([k, v]) => {
        const pct = Math.round(v / total * 100);
        const color = getProtoColor(k);
        return `<div class="proto-card" data-proto="${k}" style="--proto-color:${color}">
            <div class="proto-card-header">
                <span class="proto-card-name" style="color:${color}">${k}</span>
                <span class="proto-card-pct">${pct}%</span>
            </div>
            <div class="proto-card-count" style="color:${color}">${v}</div>
            <div class="proto-card-bar-wrap"><div class="proto-card-bar" style="width:${pct}%"></div></div>
            <div class="proto-card-pct" style="color:var(--muted)">共 ${total} 中占 ${v} 个</div>
        </div>`;
    }).join('');

    document.getElementById('protoContent').innerHTML = `
        <div class="section-title">协议总览</div>
        ${protoStatRow}
        <div class="proto-donut-wrap">${donutSVG}<div class="proto-donut-list">${donutList}</div></div>
        <div class="proto-summary-bar" style="margin-bottom:14px">${stackBar}</div>
        <div class="section-title">协议卡片</div>
        <div class="proto-grid">${cards}</div>`;

    initProtoTooltip();
}

function initProtoTooltip() {
    let tooltip = document.getElementById('protoTooltip');
    let overlay = document.getElementById('protoTooltipOverlay');

    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'protoTooltipOverlay';
        document.body.appendChild(overlay);
    }

    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'protoTooltip';
        document.body.appendChild(tooltip);
    }

    const container = document.getElementById('protoContent');
    if (!container) return;

    const svgPro = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    const svgCon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
    const svgExp = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>`;

    const isTouchDevice = window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches;
    let openCard = null;

    const closeProtoTooltip = () => {
        tooltip.classList.remove('visible');
        if (overlay) {
            overlay.classList.remove('visible');
            setTimeout(() => { overlay.style.display = 'none'; }, 200);
        }
        openCard = null;
    };

    overlay.addEventListener('click', closeProtoTooltip);

    tooltip.addEventListener('click', (e) => {
        if (e.target.closest('.tt-close-btn')) {
            closeProtoTooltip();
        }
    });

    const renderTooltip = (protoName) => {
        const info = getProtoInfoDetailed(protoName);
        const pColor = getProtoColor(protoName);

        tooltip.style.setProperty('--gfw-color', info.gfw.color);
        tooltip.innerHTML = `
            <div class="tt-header">
                <div class="tt-title">
                    <span class="tt-dot" style="background: ${pColor}"></span>
                    ${info.name}
                </div>
                ${isTouchDevice ? `<div class="tt-close-btn">×</div>` : ''}
                <div class="tt-gfw">封锁概率: ${info.gfw.level}</div>
            </div>
            <div class="tt-desc">${info.desc}</div>
            <div class="tt-features">
                <div class="tt-feat pro">
                    ${svgPro}
                    <span>${info.pro}</span>
                </div>
                <div class="tt-feat con">
                    ${svgCon}
                    <span>${info.con}</span>
                </div>
            </div>
            <div class="tt-exp">
                <div class="tt-exp-title">${svgExp}综合体验</div>
                <div class="tt-exp-text">${info.exp}</div>
            </div>
        `;
    };

    // 桌面端 Hover
    container.addEventListener('mouseover', (e) => {
        if (isTouchDevice) return;
        const target = e.target.closest('.proto-card') || e.target.closest('.proto-donut-row');
        if (!target || !target.dataset.proto) return;

        tooltip.style.width = '300px';
        renderTooltip(target.dataset.proto);
        tooltip.classList.add('visible');
    });

    container.addEventListener('mousemove', (e) => {
        if (isTouchDevice || !tooltip.classList.contains('visible')) return;

        const tooltipRect = tooltip.getBoundingClientRect();
        let left = e.clientX + 15;
        let top = e.clientY + 15;

        if (left + tooltipRect.width > window.innerWidth) left = e.clientX - tooltipRect.width - 15;
        if (top + tooltipRect.height > window.innerHeight) top = e.clientY - tooltipRect.height - 15;

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.style.transform = 'none';
    });

    container.addEventListener('mouseout', (e) => {
        if (isTouchDevice) return;
        const target = e.target.closest('.proto-card') || e.target.closest('.proto-donut-row');
        if (!target) return;
        tooltip.classList.remove('visible');
    });

    // 移动端 Click
    container.addEventListener('click', (e) => {
        if (!isTouchDevice) return;
        const target = e.target.closest('.proto-card') || e.target.closest('.proto-donut-row');
        if (!target || !target.dataset.proto) return;

        if (openCard === target && tooltip.classList.contains('visible')) {
            closeProtoTooltip();
            return;
        }

        // 先抹除内联样式（清除桌面端残留的坐标与宽度），交由 CSS 控制居中和边距
        tooltip.removeAttribute('style');

        // 然后再渲染内容，此时赋予的 --gfw-color 就不会被误删除了
        renderTooltip(target.dataset.proto);

        overlay.style.display = 'block';
        requestAnimationFrame(() => { overlay.classList.add('visible'); });

        tooltip.classList.add('visible');
        openCard = target;
    });

    document.addEventListener('touchstart', (e) => {
        if (tooltip.classList.contains('visible') &&
            !e.target.closest('.proto-card') &&
            !e.target.closest('#protoTooltip') &&
            !e.target.closest('.proto-donut-row')) {
            closeProtoTooltip();
        }
    }, { passive: true });
}

// 订阅分级：综合评分 = 存活数量 × √(成功率)
// 示例：
// 50 个有效节点 + 100% 成功率 = 50 分 → S
// 50 个有效节点 + 25% 成功率  = 25 分 → A
// 只有 success > 0 的订阅才进入 S/A/B/C 评级。
const SUB_TIERS = [
    { key: 's', label: 'S', minScore: 50, desc: '旗舰 (高产出且高纯度)' },
    { key: 'a', label: 'A', minScore: 20, desc: '优质 (产出与纯度较稳定)' },
    { key: 'b', label: 'B', minScore: 5, desc: '可用 (具备一定有效节点)' },
    { key: 'c', label: 'C', minScore: 0, desc: '基础 (存在少量有效节点)' },
];

function getSubTier(score) {
    if (!(score > 0)) return null;

    return SUB_TIERS.find(t => score >= t.minScore) || SUB_TIERS[SUB_TIERS.length - 1];
}

// 统一订阅状态判断
function getSubReportState(subData) {
    const stats = subData?.stats || {};

    const success = Math.max(0, Number(stats.success) || 0);
    const total = Math.max(0, Number(stats.total) || 0);
    const errMsg = String(subData?.error || '').trim();

    // 只有非常明确的链接不存在/失效才判定为 dead
    const isFatalError = !!errMsg && /(?:\b404\b|\b410\b|not\s*found|resource\s+not\s+found|\bgone\b|subscription\s+not\s+found|不存在|已失效|链接失效|链接无效)/i.test(errMsg);

    // 临时性网络、限流、服务端错误
    const isTempError = !!errMsg && !isFatalError && /(?:\b408\b|\b425\b|\b429\b|\b5\d{2}\b|timeout|timed\s*out|deadline|rate[\s-]*limit|limit\s*exceeded|超时|限流|网络|network|网关|gateway|连接|connection|connect|重置|reset|refused|被拒|temporary|temporarily|unavailable|unreachable|dns)/i.test(errMsg);

    let state;

    if (isFatalError) {
        state = 'dead';
    } else if (isTempError) {
        state = 'temp';
    } else if (success > 0) {
        state = 'grade';
    } else if (total > 0) {
        // 有节点，只是当前全部不可用
        state = 'silent';
    } else {
        // 没获取到任何节点
        state = 'empty';
    }

    const rateNum = total > 0
        ? Math.min(100, Math.max(0, success / total * 100))
        : 0;

    const scoreNum = success > 0
        ? success * Math.sqrt(rateNum / 100)
        : 0;

    const tier = state === 'grade' ? getSubTier(scoreNum) : null;

    return {
        state,
        success,
        total,
        errMsg,
        rateNum,
        scoreNum,
        tier,
        isFatalError,
        isTempError
    };
}

// 状态 SVG：只用于非评级状态
function getSubStateIcon(state, size = 16) {
    const svgAttrs = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;

    switch (state) {
        // 睡眠：月亮 + Z
        case 'silent':
            return `<svg class="sub-state-icon sub-state-icon--sleep" ${svgAttrs}>
                <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.7 6.7 0 0 0 9.8 9.8z"/>
                <path d="M17 4h3l-3 3h3"/>
            </svg>`;

        // 临时异常：警告三角
        case 'temp':
            return `<svg class="sub-state-icon sub-state-icon--temp" ${svgAttrs}>
                <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>
                <path d="M12 9v4"/>
                <path d="M12 17h.01"/>
            </svg>`;

        // 失效：圆圈 X
        case 'dead':
            return `<svg class="sub-state-icon sub-state-icon--dead" ${svgAttrs}>
                <circle cx="12" cy="12" r="9"/>
                <path d="m9 9 6 6"/>
                <path d="m15 9-6 6"/>
            </svg>`;

        // 无节点：圆圈 + 斜杠
        case 'empty':
            return `<svg class="sub-state-icon sub-state-icon--empty" ${svgAttrs}>
                <circle cx="12" cy="12" r="9"/>
                <path d="m8 8 8 8"/>
            </svg>`;

        // 未匹配：问号
        case 'unknown':
        default:
            return `<svg class="sub-state-icon sub-state-icon--unknown" ${svgAttrs}>
                <circle cx="12" cy="12" r="9"/>
                <path d="M9.6 9a2.4 2.4 0 1 1 4.1 1.7c-.8.7-1.7 1.1-1.7 2.3"/>
                <path d="M12 16.5h.01"/>
            </svg>`;
    }
}

// 非评级状态在徽章里的显示内容。
// 控制在两个字符以内：沉默 / 异常 / 失效 / 0
function getSubStateBadgeText(state) {
    switch (state) {
        case 'silent':
            return '沉默';
        case 'temp':
            return '异常';
        case 'dead':
            return '失效';
        case 'empty':
            return '0';
        default:
            return '';
    }
}

/* ═══════════ 订阅附加统计：解析 / 格式化 / 渲染 ═══════════
 * 报告中每个订阅带有（字符串形式，均为可选）：
 *   avg_speed: "0.4 MB/s"   节点平均下载速度
 *   traffic:   "6.75 MB"    该订阅的节点检测消耗的流量
 *   file_size: "710 B"      订阅文件自身大小
 *   locations: { SG: 1 }    该订阅检测通过节点的地区分布
 * 远程订阅清单需要把多个订阅的这些值合并，所以先解析回数值再汇总。
 */

/* "6.75 MB" / "710 B" → 字节数（1024 进制）；无法解析返回 0 */
function parseSizeBytes(str) {
    const m = /^\s*([\d.]+)\s*([KMGTP]?)(?:i?B)?\s*$/i.exec(String(str ?? ''));
    if (!m) return 0;
    const exp = 'KMGTP'.indexOf(m[2].toUpperCase()) + 1;
    return (parseFloat(m[1]) || 0) * Math.pow(1024, Math.max(0, exp));
}

function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return Math.round(n) + ' B';

    const units = ['KB', 'MB', 'GB', 'TB', 'PB'];
    let i = -1;

    do {
        n /= 1024;
        i++;
    } while (n >= 1024 && i < units.length - 1);

    return n.toFixed(2).replace(/\.?0+$/, '') + ' ' + units[i];
}

/* "0.4 MB/s" / "85 KB/s" → KB/s；无法解析返回 0 */
function parseSpeedKB(str) {
    const m = /^\s*([\d.]+)\s*([KM])B\/s\s*$/i.exec(String(str ?? ''));
    if (!m) return 0;

    return (parseFloat(m[1]) || 0)
        * (m[2].toUpperCase() === 'M' ? 1024 : 1);
}

/* KB/s → 与后端 avg_speed 相同的展示规则 */
function fmtSpeed(kb) {
    kb = Number(kb) || 0;
    return kb < 100
        ? Math.round(kb) + ' KB/s'
        : (kb / 1024).toFixed(1) + ' MB/s';
}

/* 取订阅的地区分布，按数量降序。
 * 优先 locations；旧版报告只有 top_locations 时兜底。
 */
function getSubLocations(subData) {
    const loc = subData?.locations;

    if (
        loc &&
        typeof loc === 'object' &&
        !Array.isArray(loc) &&
        Object.keys(loc).length
    ) {
        return Object.entries(loc)
            .map(([k, v]) => [k, Number(v) || 0])
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    }

    const legacy = Array.isArray(subData?.top_locations)
        ? subData.top_locations.join('').split('|').filter(Boolean)
        : [];

    return legacy.map(k => [k, 0]);
}

/* 地区标签：数量降序，最多显示 limit 个，其余折叠为 "+N" */
function buildLocPillsHtml(subData, limit = 8, iconHtml = '') {
    const all = getSubLocations(subData);
    if (!all.length) return '';

    const shown = all.slice(0, limit);
    const rest = all.slice(limit);

    const pills = shown.map(([k, n]) =>
        `<span class="tag-pill loc" title="${esc(k)}${n ? ' × ' + n : ''}">${iconHtml}<span class="loc-code">${esc(k)}</span>${n ? `<span class="loc-n">${n}</span>` : ''}</span>`
    ).join('');

    const more = rest.length
        ? `<span class="tag-pill loc loc-more" title="${esc(rest.map(([k, n]) => k + (n ? ' × ' + n : '')).join('、'))}">+${rest.length}</span>`
        : '';

    return pills + more;
}

/* 平均速度 / 消耗流量 / 文件大小 三项统计条（统一胶囊样式） */
function buildSubExtraStatsHtml(subData, opts = {}) {
    const svgSpeed = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
    const svgTraffic = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/></svg>`;
    const svgFile = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`;

    let fSize = subData?.file_size;
    // 补齐 0 B 逻辑：如果数据没传体积，且确定是被拉取过的（沉默或无节点）
    if (!fSize && subData) {
        const st = opts.state || subData._state || getSubReportState(subData).state;
        if (st === 'silent' || st === 'empty') {
            fSize = '0 B';
        }
    }

    // 解析体积判定是否 >= 20MB (20 << 20)
    const bytes = parseSizeBytes(fSize);
    const isWarn = bytes >= 20 * 1024 * 1024;
    const fileClass = isWarn ? ' ses-warn' : '';
    const fileTip = opts.sizeTitle || (isWarn ? '文件体积较大' : '文件大小');

    const items = [
        { icon: svgSpeed, val: subData?.avg_speed, tip: '平均速度', cls: '' },
        { icon: svgTraffic, val: subData?.traffic, tip: '消耗流量', cls: '' },
        { icon: svgFile, val: fSize, tip: fileTip, cls: fileClass },
    ].filter(i => i.val !== undefined && i.val !== null && String(i.val).trim() !== '');

    if (!items.length) return '';

    return `<div class="sub-extra-stats">${items.map(i =>
        `<span class="ses-item${i.cls}" title="${esc(i.tip)}">${i.icon}<span>${esc(i.val)}</span></span>`
    ).join('')}</div>`;
}

/* ═══════════ 远程订阅清单：与订阅报告数据的关联 / 聚合 ═══════════
 * 远程订阅拉取到的是「订阅链接列表」。后端报告 remote_subs 只记录
 *   { url, count, error?, urls: [...] }
 * 每个订阅链接自身的统计已在 subs_ranking / subs_ranking_bad 中，这里按 URL 关联并聚合。
 * 以下函数同时被报告页（renderRemoteSubs）与配置页悬浮窗（config-form.js）使用。
 */

// 将配置中的 {Ymd} 等占位符转换为通配符做容错匹配，并无视两边的 #Tag。
function matchSubUrl(cfgUrlRaw, reportUrls) {
    const cfgBase = String(cfgUrlRaw || '').split('#')[0].trim();
    if (!cfgBase) return null;

    // 对基础字符串进行正则转义，然后将 {字母数字_} 替换为 .* 通配符
    let regexStr = cfgBase.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    regexStr = regexStr.replace(/\\\{[a-zA-Z0-9_]+\\\}/g, '.*');

    const regex = new RegExp('^' + regexStr + '$', 'i');

    for (const rUrl of reportUrls) {
        const rBase = String(rUrl || '').split('#')[0].trim();
        if (cfgBase === rBase || regex.test(rBase)) return rUrl;
    }
    return null;
}

// 把 report.remote_subs 的一个条目聚合成与本地订阅同构的 subData，
// 评级 / 状态 / 环形图等逻辑可直接复用 getSubReportState。
//   entry:  { url, count, error?, urls }
//   report: 含 subs_ranking / subs_ranking_bad 的报告对象
function buildRemoteAggregate(entry, report) {
    const allSubs = [...(report.subs_ranking || []), ...(report.subs_ranking_bad || [])];
    const reportUrls = allSubs.map(s => s.url);

    const links = (entry.urls || []).map(u => {
        const matched = matchSubUrl(u, reportUrls);
        const data = matched ? allSubs.find(s => s.url === matched) : null;
        return { url: u, data, st: data ? getSubReportState(data) : null };
    });

    let success = 0, total = 0;
    let trafficBytes = 0, sizeBytes = 0;
    let speedWeighted = 0, speedWeight = 0; // 平均速度按各订阅存活节点数加权
    const protocols = {}, locations = {};
    const seen = new Set();
    const counts = new Map(); // 各评级/状态的订阅数量，用于小标签

    for (const l of links) {
        // 评级/状态分布：清单里列了几次就算几次
        const key = l.st
            ? (l.st.state === 'grade' ? 'tier-' + l.st.tier.key : 'tier-' + l.st.state)
            : 'tier-unknown';
        const label = l.st
            ? (l.st.state === 'grade' ? l.st.tier.label : getSubStateBadgeText(l.st.state))
            : '?';
        const c = counts.get(key) || { cls: key, label, n: 0 };
        c.n++;
        counts.set(key, c);

        // 节点数按订阅去重累计，避免清单重复列出同一订阅时翻倍
        if (!l.data || seen.has(l.data.url)) continue;
        seen.add(l.data.url);
        success += l.st.success;
        total += l.st.total;

        trafficBytes += parseSizeBytes(l.data.traffic);
        sizeBytes += parseSizeBytes(l.data.file_size);

        const spd = parseSpeedKB(l.data.avg_speed);

        if (spd > 0 && l.st.success > 0) {
            speedWeighted += spd * l.st.success;
            speedWeight += l.st.success;
        }

        for (const [k, v] of Object.entries(l.data.protocols || {}))
            protocols[k] = (protocols[k] || 0) + Number(v || 0);
        for (const [k, v] of Object.entries(l.data.locations || {})) locations[k] = (locations[k] || 0) + Number(v || 0);
    }

    // 订阅链接按综合分降序，未匹配的排最后
    links.sort((a, b) => (b.st ? b.st.scoreNum : -1) - (a.st ? a.st.scoreNum : -1));

    // 清单自身获取正常、但没有任何订阅取得节点时给出说明。
    // 文案刻意避开「链接失效」等会被 getSubReportState 判定为 dead 的字样。
    let error = entry.error || '';
    if (!error && links.length > 0 && total === 0) error = `${links.length} 个订阅均未取得节点`;

    const order = ['tier-s', 'tier-a', 'tier-b', 'tier-c', 'tier-silent', 'tier-empty', 'tier-temp', 'tier-dead', 'tier-unknown'];
    const chips = [...counts.values()].sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls));

    const hasProcessed = links.some(l => l.st && (l.st.state === 'grade' || l.st.state === 'silent' || l.st.state === 'empty'));

    return {
        url: entry.url,
        error,
        stats: { success, total },
        protocols,
        locations,

        // 以下三项与本地订阅同名同格式，缺失时留空，渲染层自动省略
        avg_speed: speedWeight > 0 ? fmtSpeed(speedWeighted / speedWeight) : undefined,
        traffic: trafficBytes > 0 ? fmtBytes(trafficBytes) : undefined,
        // 如果 size 为 0，但只要有处理过的链接就回退成 0 B
        file_size: (sizeBytes > 0 || hasProcessed) ? fmtBytes(sizeBytes) : undefined,

        _remote: {
            count: Number(entry.count) || links.length,
            activeCount: links.filter(l => l.st && l.st.total > 0).length, // 修改为 total > 0 即视为链接存活
            links,
            chips,
        },
    };
}

// 「订阅链接明细」区块（小标签 + 逐条链接）。报告页卡片与配置页悬浮窗共用。
function buildRemoteLinksHtml(remote) {
    if (!remote || !remote.links.length) return '';

    const chips = remote.chips.map(c =>
        `<span class="sub-remote-chip ${c.cls}" title="${esc(c.label)} × ${c.n}"><b>${esc(c.label)}</b>${c.n}</span>`
    ).join('');

    const rows = remote.links.map(l => {
        const rawUrl = l.url || '';
        const hashIdx = rawUrl.lastIndexOf('#');
        const cleanUrl = hashIdx !== -1 ? rawUrl.substring(0, hashIdx) : rawUrl;
        let tag = '';
        if (hashIdx !== -1) {
            try { tag = decodeURIComponent(rawUrl.substring(hashIdx + 1)); } catch (e) { tag = rawUrl.substring(hashIdx + 1); }
        }

        let cls = 'tier-unknown', badge = '?', nums = '-', extra = '';
        let tip = '报告中无此订阅（可能被其他来源去重，或未被检测）';
        const st = l.st;
        if (st) {
            if (st.state === 'grade') {
                cls = 'tier-' + st.tier.key;
                badge = esc(st.tier.label);
                tip = `${st.tier.label} 级 | 存活 ${st.success}/${st.total} | ${fmtRate(st.rateNum)}`;
            } else {
                cls = 'tier-' + st.state;
                badge = getSubStateIcon(st.state, 10);
                tip = getSubStateBadgeText(st.state) + (st.errMsg ? ' | ' + st.errMsg : ` | 节点总数 ${st.total}`);
            }
            nums = `<span class="srl-ok">${st.success}</span><span class="srl-sep">/</span>${st.total}`;
        }

        const d = l.data || {}; // 安全兜底，防止解析空数据导致整个卡片白屏报错

        const svgSpeed = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
        const svgTraffic = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/></svg>`;
        const svgFile = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>`;
        const copyIcon = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

        // 补全 0B 以及 警告样式判定
        let fSize = d.file_size;
        if (!fSize && st && (st.state === 'silent' || st.state === 'empty')) {
            fSize = '0 B';
        }
        const fileBytes = parseSizeBytes(fSize);
        const isWarn = fileBytes >= 20 * 1024 * 1024;
        const fileClass = isWarn ? ' srl-tag-warn' : '';

        const parts = [
            d.avg_speed && `<span class="srl-tag" title="平均速度">${svgSpeed}<span>${esc(d.avg_speed)}</span></span>`,
            d.traffic && `<span class="srl-tag" title="消耗流量">${svgTraffic}<span>${esc(d.traffic)}</span></span>`,
            fSize && `<span class="srl-tag${fileClass}" title="${isWarn ? '文件体积较大' : '文件大小'}">${svgFile}<span>${esc(fSize)}</span></span>`,
        ].filter(Boolean);

        return `<div class="sub-remote-link ${cls}" title="${esc(tip + '\n' + rawUrl)}">
            <span class="srl-badge">${badge}</span>
            <div class="sub-url-box">
                <span class="srl-url">${tag ? `<em>${esc(tag)}</em>` : ''}${esc(cleanUrl)}</span>
                <button class="sub-copy-btn" onclick="window._copySingleUrl(event, '${esc(rawUrl)}')" title="复制链接">${copyIcon}</button>
            </div>
            <div class="srl-bottom-row">
                <div class="srl-extra-tags">${parts.join('')}</div>
                <span class="srl-nums">${nums}</span>
            </div>
        </div>`;
    }).join('');

    return `<div class="sub-remote-box">
        <div class="sub-remote-head">
            <span class="srh-title">订阅链接明细</span>
            <span class="srh-meta">${remote.activeCount} / ${remote.links.length} 个链接存活</span>
        </div>
        <div class="sub-remote-chips">${chips}</div>
        <div class="sub-remote-list">${rows}</div>
    </div>`;
}

window.matchSubUrl = matchSubUrl;
window.buildLocPillsHtml = buildLocPillsHtml;
window.buildSubExtraStatsHtml = buildSubExtraStatsHtml;
window.buildRemoteAggregate = buildRemoteAggregate;
window.buildRemoteLinksHtml = buildRemoteLinksHtml;

window.toggleRemoteCard = function (id) {
    const card = document.getElementById(id);
    if (card) card.classList.toggle('open');
};

// 报告页「远程订阅」区块：每个远程订阅清单一张可折叠卡片，
// 头部展示拉取到的订阅链接总数与聚合统计，展开后列出每个订阅链接的情况。
function renderRemoteSubs(remoteSubs, subs, subsBad) {
    let box = document.getElementById('remoteContent');
    if (!box) {
        // 页面 HTML 没有预留容器时，动态挂在失效/沉默订阅区块之后
        const anchor = document.getElementById('badContent');
        if (!anchor) return;
        box = document.createElement('div');
        box.id = 'remoteContent';
        anchor.insertAdjacentElement('afterend', box);
    }

    if (!Array.isArray(remoteSubs) || !remoteSubs.length) {
        box.innerHTML = '';
        return;
    }

    const report = { subs_ranking: subs || [], subs_ranking_bad: subsBad || [] };
    const chevron = '<svg class="toggle-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    const copyIcon = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

    let totalLinks = 0;

    const cards = remoteSubs.map((entry, i) => {
        const agg = buildRemoteAggregate(entry, report);
        const st = getSubReportState(agg);
        const remote = agg._remote;
        totalLinks += remote.count;

        const isGrade = st.state === 'grade';
        const tierClass = isGrade ? `tier-${st.tier.key}` : `tier-${st.state}`;
        const badge = isGrade ? st.tier.label : getSubStateBadgeText(st.state);
        const tip = isGrade
            ? `${st.tier.label} 级（聚合综合分: ${st.scoreNum.toFixed(1)}）`
            : st.state === 'silent' ? '沉默 | 订阅有节点，但当前没有可用节点'
                : st.state === 'empty' ? `无节点 | ${st.errMsg || '未获取到任何节点'}`
                    : st.state === 'temp' ? `异常 | ${st.errMsg || '临时异常'}`
                        : `失效 | ${st.errMsg || '链接已失效'}`;

        const rawUrl = entry.url || '';
        let nameTag = '', cleanUrl = rawUrl;
        const hashIdx = rawUrl.lastIndexOf('#');
        if (hashIdx !== -1) {
            try { nameTag = decodeURIComponent(rawUrl.substring(hashIdx + 1)); } catch (e) { nameTag = rawUrl.substring(hashIdx + 1); }
            cleanUrl = rawUrl.substring(0, hashIdx);
        }

        const protos = Object.entries(agg.protocols).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const locPills = buildLocPillsHtml(agg, 8);
        const showErr = (st.state === 'temp' || st.state === 'dead' || st.state === 'empty') && !!st.errMsg;

        const tagsHtml = (nameTag || locPills || protos.length) ? `<div class="tag-wrap remote-tags" style="margin-top:10px;">
                ${nameTag ? `<span class="remote-tag">${esc(nameTag)}</span>` : ''}
                ${locPills}
                ${protos.map(([k, v]) => `<span class="tag-pill proto">${esc(k)}:${v}</span>`).join('')}
            </div>` : '';

        const speedHtml = agg.avg_speed
            ? `<div class="rs-item" title="所有节点平均下载速度"><div class="rs-label">平均速度</div><div class="rs-val">${esc(agg.avg_speed)}</div></div>`
            : `<div class="rs-item" title="暂无测速数据"><div class="rs-label">平均速度</div><div class="rs-val">-</div></div>`;

        // 合计体积警告判定
        const aggFileBytes = parseSizeBytes(agg.file_size);
        const isAggWarn = aggFileBytes >= 30 * 1024 * 1024;
        const aggFileHtml = `<div class="rs-item" title="${isAggWarn ? '合并体积较大，可能导致较高内存消耗' : '文件大小合计'}"><div class="rs-label">文件总计</div><div class="rs-val" ${isAggWarn ? 'style="color:var(--warning)"' : ''}>${esc(agg.file_size || '-')}</div></div>`;

        return `<div class="remote-card ${tierClass}" id="remoteCard${i}">
            <div class="remote-head" onclick="toggleRemoteCard('remoteCard${i}')">
                <span class="remote-badge" title="${esc(tip)}">${isGrade ? esc(badge) : getSubStateIcon(st.state, 13)}</span>
                <div class="sub-url-box">
                    <span class="sub-url js-truncate" data-full-text="${esc(cleanUrl)}" title="${esc(rawUrl)}"></span>
                    <button class="sub-copy-btn" onclick="window._copySingleUrl(event, '${esc(rawUrl)}')" title="复制链接">${copyIcon}</button>
                </div>
                ${chevron}
            </div>

            ${tagsHtml}

            <div class="remote-stats-board">
                <div class="rs-grid">
                    <div class="rs-item" title="存活订阅 / 总订阅"><div class="rs-label">链接存活</div><div class="rs-val" style="color:var(--tc)">${remote.activeCount}<span class="rs-sub">/${remote.count}</span></div></div>
                    <div class="rs-item" title="存活节点 / 总节点"><div class="rs-label">节点存活</div><div class="rs-val" style="color:var(--tc)">${st.success}<span class="rs-sub">/${st.total}</span></div></div>
                    <div class="rs-item" title="聚合成功率"><div class="rs-label">成功率</div><div class="rs-val">${st.total > 0 ? fmtRate(st.rateNum) : '-'}</div></div>
                    ${speedHtml}
                    <div class="rs-item" title="消耗流量合计"><div class="rs-label">消耗流量</div><div class="rs-val">${esc(agg.traffic || '-')}</div></div>
                    ${aggFileHtml}
                </div>
            </div>

            ${showErr ? `<div class="remote-error" title="${esc(st.errMsg)}">${getSubStateIcon(st.state, 12)}<span>${esc(st.errMsg)}</span></div>` : ''}

            <div class="remote-body">${buildRemoteLinksHtml(remote)}</div>
        </div>`;
    }).join('');

    box.innerHTML = `<div class="section-title" id="remoteTitle">远程订阅（${remoteSubs.length} 个清单，共 ${totalLinks} 个订阅链接）</div>
        <div class="remote-list">${cards}</div>`;

    requestAnimationFrame(() => {
        box.querySelectorAll('.js-truncate').forEach(el => _urlTruncator.observe(el));
    });
}

let _currentSortMode = 'score'; // 默认排序：综合分
let _lastRenderCfg = {};        // 缓存配置，供动态排序重绘使用

let _currentFilterMode = 'score'; // 默认筛选：综合分
let _filterThresholds = { rate: -1, score: -1, count: -1 };

// 排序切换：综合分 / 存活数 / 成功率
window._setSortMode = function (mode) {
    if (!['score', 'count', 'rate'].includes(mode)) return;
    if (!_reportData) return;

    _currentSortMode = mode;

    renderSubs(
        _reportData.subs_ranking || [],
        _reportData.subs_ranking_bad || [],
        _lastRenderCfg
    );
};

// 筛选切换：综合分 / 存活数 / 成功率
window._setFilterMode = function (mode) {
    if (!['score', 'count', 'rate'].includes(mode)) return;
    if (!_reportData) return;

    _currentFilterMode = mode;

    renderSubs(
        _reportData.subs_ranking || [],
        _reportData.subs_ranking_bad || [],
        _lastRenderCfg
    );
};

window._copySingleUrl = async function (e, url) {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const ok = await writeClipboard(url);
    if (ok) {
        const oldHtml = btn.innerHTML;
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--success)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        setTimeout(() => { btn.innerHTML = oldHtml; }, 1500);
    } else {
        window.showToast?.('复制失败', 'error');
    }
};

function renderSubs(subs, subsBad, cfg) {
    cfg = cfg || {};
    _lastRenderCfg = cfg;

    // 清除上一次的 ResizeObserver
    _urlTruncator.disconnect();

    // 复制工具栏
    document.getElementById('copyToolbar').innerHTML = subs.length
        ? `<div class="copy-toolbar">
        <span class="copy-toolbar-label">复制：</span>
        <button class="copy-btn" id="copyUrlsBtn" onclick="copyUrls(false)" title="每行一个 URL">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <span class="btn-text">URL 列表</span>
        </button>
        <button class="copy-btn" id="copyYamlBtn" onclick="copyUrls(true)" title="可直接替换 sub-urls 配置段">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
          <span class="btn-text">YAML 格式</span>
        </button>
        <div class="copy-scope">
          <label title="同时包含沉默订阅">
            <input type="checkbox" id="copyIncludeBad">
            <span class="scope-text">含沉默订阅</span>
          </label>
        </div>
      </div>` : '';

    if (!subs.length) {
        document.getElementById('rankingContent').innerHTML =
            '<p style="color:var(--muted);font-size:13px">暂无活跃订阅</p>';
    } else {
        // 1. 数据预处理：统一计算状态、成功率、综合分
        const processedSubs = subs.map(s => {
            const report = getSubReportState(s);

            return {
                ...s,
                _success: report.success,
                _total: report.total,
                _rate: report.rateNum,
                _score: report.scoreNum,
                _state: report.state,
                _tier: report.tier
            };
        });

        // 2. 动态排序
        processedSubs.sort((a, b) => {
            if (_currentSortMode === 'count') {
                return (b._success - a._success)
                    || (b._score - a._score)
                    || (b._rate - a._rate);
            }

            if (_currentSortMode === 'rate') {
                return (b._rate - a._rate)
                    || (b._score - a._score)
                    || (b._success - a._success);
            }

            // 默认：综合分 → 存活数 → 成功率
            return (b._score - a._score)
                || (b._success - a._success)
                || (b._rate - a._rate);
        });

        const maxRate = Math.max(...processedSubs.map(s => s._rate), 1);

        const legendHTML = `<div class="tier-legend" style="justify-content: space-between; width: 100%;">
            <div style="display:flex; flex-wrap:wrap; gap:6px 12px; align-items:center;">
                <span class="tier-legend-title" title="公式: 存活数量 × √(成功率)">评级(基于综合分)</span>
                ${SUB_TIERS.map((t, i) => {
            let range;

            if (i === 0) {
                range = `≥ ${t.minScore}分`;
            } else if (t.minScore === 0) {
                range = `< ${SUB_TIERS[i - 1].minScore}分`;
            } else {
                range = `${t.minScore}–<${SUB_TIERS[i - 1].minScore}分`;
            }

            return `<span class="tier-legend-item" title="${t.desc}">
                    <span class="sub-tier tier-${t.key}">${t.label}</span>
                    <em>${range}</em>
                </span>`;
        }).join('')}
            </div>

            <div class="sort-toggles" style="display:flex; gap:8px; font-size:11px; align-items:center;">
                <span style="color:var(--muted); opacity:0.8;">排序:</span>
                <a href="javascript:void(0)" onclick="window._setSortMode('score')" style="text-decoration:none;transition:0.2s;color:${_currentSortMode === 'score' ? 'var(--accent)' : 'var(--muted)'};font-weight:${_currentSortMode === 'score' ? '700' : '500'}">综合分</a>
                <a href="javascript:void(0)" onclick="window._setSortMode('count')" style="text-decoration:none;transition:0.2s;color:${_currentSortMode === 'count' ? 'var(--accent)' : 'var(--muted)'};font-weight:${_currentSortMode === 'count' ? '700' : '500'}">存活数</a>
                <a href="javascript:void(0)" onclick="window._setSortMode('rate')" style="text-decoration:none;transition:0.2s;color:${_currentSortMode === 'rate' ? 'var(--accent)' : 'var(--muted)'};font-weight:${_currentSortMode === 'rate' ? '700' : '500'}">成功率</a>
            </div>
        </div>`;

        const listHTML = processedSubs.map((s, i) => {
            const rateStr = fmtRate(s._rate);
            const isGrade = s._state === 'grade';

            const tierClass = isGrade
                ? `tier-${s._tier.key}`
                : `tier-${s._state}`;

            const tierLabel = isGrade
                ? s._tier.label
                : getSubStateBadgeText(s._state);

            const tierTip = isGrade
                ? `${s._tier.label} 级（${s._tier.desc}，综合分: ${s._score.toFixed(1)}）`
                : s._state === 'silent'
                    ? `沉默 | 有 ${s._total} 个节点，但当前没有可用节点`
                    : s._state === 'empty'
                        ? `无节点 | 已读取订阅，但未获取到任何节点`
                        : s._state === 'temp'
                            ? `异常 | ${s.error || '临时异常'}`
                            : `失效 | ${s.error || '链接已失效'}`;

            const barPct = Math.min(100, s._rate / maxRate * 100);

            const locPills = buildLocPillsHtml(s, 6);

            const protos = s.protocols
                ? Object.entries(s.protocols).sort((a, b) => b[1] - a[1])
                : [];

            let rawUrl = s.url || '';
            let nameTag = '';
            let cleanUrl = rawUrl;

            const hashIdx = rawUrl.lastIndexOf('#');

            if (hashIdx !== -1) {
                try {
                    nameTag = decodeURIComponent(rawUrl.substring(hashIdx + 1));
                } catch (e) {
                    nameTag = rawUrl.substring(hashIdx + 1);
                }

                cleanUrl = rawUrl.substring(0, hashIdx);
            }

            const barTitle = isGrade
                ? `当前成功率: ${rateStr}`
                : `状态: ${tierTip}`;

            return `<div class="sub-item ${tierClass}"
                data-rate="${s._rate}"
                data-score="${s._score}"
                data-count="${s._success}">

           <div class="sub-top-row">
                <div class="sub-corner-tag${nameTag ? '' : ' empty-name-tag'}">
                    <svg class="tag-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
                    <span class="tag-text">${esc(nameTag || '无标签')}</span>
                </div>
                <div class="sub-metrics">
                    <span class="sub-tier ${tierClass}" title="${esc(tierTip)}">${tierLabel}</span>
                </div>
            </div>

            <div class="sub-header">
                <span class="sub-rank">${i + 1}</span>
                <div class="sub-url-box">
                    <span class="sub-url js-truncate" data-full-text="${esc(cleanUrl)}" title="${esc(rawUrl)}"></span>
                    <button class="sub-copy-btn" onclick="window._copySingleUrl(event, '${esc(rawUrl)}')" title="复制链接">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    </button>
                </div>
            </div>

            <div class="sub-bar-wrap" title="${esc(barTitle)}">
                <div class="sub-bar" style="width:${barPct.toFixed(2)}%;min-width:${s._rate > 0 ? '4px' : '0'};background:var(--accent)"></div>
            </div>

            <div class="sub-meta">
                ${buildSubExtraStatsHtml(s)}

                <div class="stats-wrap">
                    <span class="stats-group survival-group">
                        <span class="stats-label">存活</span>
                        <span class="stats-success">${s._success}</span>
                        <span style="opacity:0.4; margin:0 3px;">/</span>
                        <span class="stats-total">${s._total}</span>
                    </span>
                    <span class="stats-group score-group">
                        <span class="stats-label">评分</span>
                        <span class="stats-score">${isGrade ? s._score.toFixed(1) : '-'}</span>
                        ${_currentSortMode === 'count' ? `<span class="stats-label" style="margin-left:8px">存活数</span><span class="stats-score">${s._success}</span>` : ''}
                        ${_currentSortMode === 'rate' ? `<span class="stats-label" style="margin-left:8px">成功率</span><span class="stats-score">${rateStr}</span>` : ''}
                    </span>
                </div>

                <div class="tag-wrap">
                    ${locPills}
                    ${protos.map(([k, v]) => `<span class="tag-pill proto">${esc(k)}:${v}</span>`).join('')}
                </div>

            </div>

            ${s._state === 'temp' || s._state === 'dead' ? `
            <div class="sub-time-footer">
                <span class="time-label">${getSubStateIcon(s._state, 12)}</span>
                <span class="time-val" title="${esc(s.error || '')}">${esc(s.error || '未知异常')}</span>
            </div>` : ''}

            </div>`;
        }).join('');

        document.getElementById('rankingContent').innerHTML =
            `<div id="thresholdSlot"></div>
       <div class="section-title" id="rankingTitle">订阅排名（${subs.length} 个活跃）</div>
       ${legendHTML}
       <div class="sub-list">${listHTML}</div>`;

        initThresholdSlider(processedSubs, cfg);
    }

    if (!subsBad.length) {
        document.getElementById('badContent').innerHTML = '';
    } else {
        const badGroups = [
            {
                key: 'silent',
                title: '沉默订阅',
                items: subsBad.filter(s => getSubReportState(s).state === 'silent')
            },
            {
                key: 'empty',
                title: '无节点订阅',
                items: subsBad.filter(s => getSubReportState(s).state === 'empty')
            },
            {
                key: 'temp',
                title: '临时异常',
                items: subsBad.filter(s => getSubReportState(s).state === 'temp')
            },
            {
                key: 'dead',
                title: '失效订阅',
                items: subsBad.filter(s => getSubReportState(s).state === 'dead')
            }
        ];

        let badHtml = '';

        badGroups.forEach(group => {
            if (!group.items.length) return;

            const listId = `${group.key}List`;
            const chevronId = `${group.key}Chevron`;

            badHtml += `
         <div class="section-title-toggle" onclick="toggleBad('${listId}', '${chevronId}')">
           ${group.title}&nbsp;<span style="font-weight:400;text-transform:none;letter-spacing:0">(${group.items.length})</span>
           <span class="toggle-line"></span>
           <svg class="toggle-chevron" id="${chevronId}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
         </div>

         <div id="${listId}" style="display:none">
           <div class="bad-list" style="margin-bottom:12px;">
             ${group.items.map(s => renderBadItem(s, group.key)).join('')}
           </div>
         </div>`;
        });

        document.getElementById('badContent').innerHTML = badHtml;
    }

    requestAnimationFrame(() => {
        document.querySelectorAll('.js-truncate').forEach(el => _urlTruncator.observe(el));
    });
}

function renderBadItem(s, type) {
    const report = getSubReportState(s);

    const state = report.state;
    const success = report.success;
    const total = report.total;
    const errMsg = report.errMsg;

    let rawUrl = s.url || '';
    let nameTag = '';
    let cleanUrl = rawUrl;

    const hashIdx = rawUrl.lastIndexOf('#');

    if (hashIdx !== -1) {
        try {
            nameTag = decodeURIComponent(rawUrl.substring(hashIdx + 1));
        } catch (e) {
            nameTag = rawUrl.substring(hashIdx + 1);
        }

        cleanUrl = rawUrl.substring(0, hashIdx);
    }

    let tagColorClass = 'bad-tag';
    let tagBadCountClass = 'bad-count';

    if (state === 'dead') {
        tagColorClass = 'dead-tag';
        tagBadCountClass = 'bad-count-hidden';
    } else if (state === 'temp') {
        tagColorClass = 'temp-tag';
        tagBadCountClass = 'bad-count-hidden';
    } else if (state === 'empty') {
        tagColorClass = 'empty-tag';
    } else if (state === 'silent') {
        tagColorClass = 'silent-tag';
    }

    const showError =
        (state === 'temp' || state === 'dead' || state === 'empty') &&
        !!errMsg;

    const errText = showError
        ? `<span class="bad-error ${tagColorClass}" title="${esc(errMsg)}">${esc(errMsg)}</span>`
        : '';

    // 如果没有报错信息，就不渲染外层容器，避免多余的 padding
    const errHtml = errText ? `<div class="bad-status-wrap">${errText}</div>` : '';

    // 提取体积、消耗流量等附加统计数据，传入 state 以便准确补齐 0 B
    const extraStats = buildSubExtraStatsHtml(s, { state: state });
    const hasCount = tagBadCountClass !== 'bad-count-hidden';

    // 构建底部同行容器：左侧为 extraStats，右侧为节点数统计
    let bottomRow = '';
    if (extraStats || hasCount) {
        bottomRow = `
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 6px;">
                <div style="flex: 1; min-width: 0;">${extraStats}</div>
                <span class="bad-count ${tagBadCountClass}" style="margin-left: auto; font-variant-numeric: tabular-nums;">
                    ${success}/${total}
                </span>
            </div>
        `;
    }

    return `<div class="bad-item">
                <div class="bad-top-row">
                     <div class="sub-corner-tag ${tagColorClass}${nameTag ? '' : ' empty-name-tag'}">
                       <svg class="tag-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
                       <span class="tag-text">${esc(nameTag || '无标签')}</span>
                     </div>
                     ${errHtml}
                </div>

                <div class="bad-item-row">
                   <div class="sub-url-box">
                     <span class="sub-url js-truncate" data-full-text="${esc(cleanUrl)}" title="${esc(rawUrl)}"></span>
                     <button class="sub-copy-btn" onclick="window._copySingleUrl(event, '${esc(rawUrl)}')" title="复制链接">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                     </button>
                   </div>
                </div>
                ${bottomRow}
               </div>`;
}

function drawRuler(svgEl, maxVal, threshold, unit, fmt) {
    if (!svgEl) return;
    const W = svgEl.getBoundingClientRect().width || svgEl.parentElement?.clientWidth || 400;
    const H = 40;
    const midY = H * 0.5;
    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);

    const pct = Math.max(0, Math.min(1, threshold / maxVal));
    const fillX = pct * W;
    const steps = 5;
    let html = '';

    // 底线 + 填充线，仅保留坐标计算和 class
    html += `<line x1="0" y1="${midY}" x2="${W}" y2="${midY}" class="ruler-base-line"/>`;
    if (fillX > 0) {
        html += `<line x1="0" y1="${midY}" x2="${fillX.toFixed(1)}" y2="${midY}" class="ruler-fill-line"/>`;
    }

    // 主刻度 + 底部数字
    for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * W;
        const anchor = i === 0 ? 'start' : i === steps ? 'end' : 'middle';
        html += `<line x1="${x.toFixed(1)}" y1="${midY - 9}" x2="${x.toFixed(1)}" y2="${midY - 1}" class="ruler-tick-main"/>`;
        html += `<text x="${x.toFixed(1)}" y="${midY + 18}" text-anchor="${anchor}" class="ruler-text-bottom">${fmt(i / steps * maxVal)}${unit}</text>`;
    }

    // 副刻度
    for (let i = 1; i < steps * steps; i++) {
        if (i % steps === 0) continue;
        const x = (i / (steps * steps)) * W;
        html += `<line x1="${x.toFixed(1)}" y1="${midY - 7}" x2="${x.toFixed(1)}" y2="${midY - 1}" class="ruler-tick-sub"/>`;
    }

    // 手柄上方数值（threshold > 0 时显示）
    if (threshold > 0) {
        const tx = Math.max(14, Math.min(W - 14, fillX));
        const anchor = fillX < 20 ? 'start' : fillX > W - 20 ? 'end' : 'middle';
        html += `<text x="${tx.toFixed(1)}" y="${midY - 16}" text-anchor="${anchor}" class="ruler-text-top">${fmt(threshold)}${unit}</text>`;
    } else {
        html += `<text x="0" y="${midY - 16}" text-anchor="start" class="ruler-text-top zero">${fmt(0)}</text>`;
    }

    svgEl.innerHTML = html;
}

function initThresholdSlider(subs, cfg) {
    const slot = document.getElementById('thresholdSlot');
    if (!slot) return;

    const metrics = {
        rate: { max: Math.max(...subs.map(s => s._rate), 1), unit: '%', fmt: v => v.toFixed(1).replace(/\.0$/, '') },
        score: { max: Math.max(...subs.map(s => s._score), 1), unit: '分', fmt: v => v.toFixed(1).replace(/\.0$/, '') },
        count: { max: Math.max(...subs.map(s => s._success), 1), unit: '个', fmt: v => Math.round(v) }
    };

    // 首次渲染加载 cfg 里的 success-rate 偏好设定，默认其他维度阈值为 0
    if (_filterThresholds.score === -1) {
        const cfgRate = parseFloat(cfg['success-rate'] || '0') * 100;
        _filterThresholds.rate = cfgRate > 0
            ? Math.min(cfgRate, metrics.rate.max)
            : 0;

        _filterThresholds.score = 0;
        _filterThresholds.count = 0;
    }

    const currentMax = metrics[_currentFilterMode].max;
    let threshold = _filterThresholds[_currentFilterMode];
    if (threshold > currentMax) threshold = currentMax;

    slot.innerHTML = `
        <div class="threshold-container">
            <div class="threshold-row">
   <span class="threshold-meta" style="gap:8px">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
        stroke-linecap="round" stroke-linejoin="round">
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>

    <a href="javascript:void(0)"
       onclick="window._setFilterMode('score')"
       style="text-decoration:none;transition:0.2s;color:${_currentFilterMode === 'score' ? 'var(--fg-accent)' : 'var(--muted)'};font-weight:${_currentFilterMode === 'score' ? '700' : '600'}">
        综合分
    </a>

    <span style="opacity:0.3">|</span>

    <a href="javascript:void(0)"
       onclick="window._setFilterMode('count')"
       style="text-decoration:none;transition:0.2s;color:${_currentFilterMode === 'count' ? 'var(--fg-accent)' : 'var(--muted)'};font-weight:${_currentFilterMode === 'count' ? '700' : '600'}">
        存活数
    </a>

    <span style="opacity:0.3">|</span>

    <a href="javascript:void(0)"
       onclick="window._setFilterMode('rate')"
       style="text-decoration:none;transition:0.2s;color:${_currentFilterMode === 'rate' ? 'var(--fg-accent)' : 'var(--muted)'};font-weight:${_currentFilterMode === 'rate' ? '700' : '600'}">
        成功率
    </a>
</span>
                <span class="threshold-chip" id="thresholdChip"></span>
            </div>
            <div class="ruler-outer" id="rulerOuter">
                <svg class="ruler-svg" id="rulerSvg"></svg>
                <div class="ruler-dot-hit" id="rulerDotHit"></div>
                <div class="ruler-dot" id="rulerDot"></div>
            </div>
        </div>`;

    const rulerOuter = document.getElementById('rulerOuter');
    const svgEl = document.getElementById('rulerSvg');
    const dot = document.getElementById('rulerDot');
    const dotHit = document.getElementById('rulerDotHit');

    const updateUI = () => {
        const pct = Math.max(0, Math.min(1, threshold / currentMax));
        dot.style.left = `${pct * 100}%`;
        dotHit.style.left = `${pct * 100}%`;

        const chip = document.getElementById('thresholdChip');
        if (threshold <= 0) {
            chip.classList.remove('visible');
            chip.textContent = '请拖动手柄';
        } else {
            chip.classList.add('visible');
            chip.textContent = `≥ ${metrics[_currentFilterMode].fmt(threshold)}${metrics[_currentFilterMode].unit}`;
        }

        let above = 0, below = 0;
        document.querySelectorAll('.sub-item[data-rate]').forEach(el => {
            const val = parseFloat(el.dataset[_currentFilterMode]);
            const dim = threshold > 0 && val < threshold;
            el.classList.toggle('sub-item--dim', dim);
            dim ? below++ : above++;
        });

        const rankingTitle = document.getElementById('rankingTitle');
        if (rankingTitle) {
            const totalActive = above + below;
            if (threshold > 0) {
                rankingTitle.innerHTML = `订阅排名（${totalActive} 个活跃<span class="title-divider">丨</span><span class="title-highlight">${above} 个达标</span><span class="title-divider">丨</span><span class="title-muted">${below} 个已隐藏</span>）`;
            } else {
                rankingTitle.innerHTML = `订阅排名（${totalActive} 个活跃）`;
            }
        }

        const activeCount = document.querySelectorAll('.sub-item[data-rate]:not(.sub-item--dim)').length;
        const urlsBtn = document.getElementById('copyUrlsBtn');
        const yamlBtn = document.getElementById('copyYamlBtn');
        if (urlsBtn) urlsBtn.querySelector('.btn-text').textContent =
            activeCount < subs.length ? `URL 列表 (${activeCount})` : 'URL 列表';
        if (yamlBtn) yamlBtn.querySelector('.btn-text').textContent =
            activeCount < subs.length ? `YAML 格式 (${activeCount})` : 'YAML 格式';

        drawRuler(svgEl, currentMax, threshold, metrics[_currentFilterMode].unit, metrics[_currentFilterMode].fmt);
    };

    const setFromX = clientX => {
        const rect = rulerOuter.getBoundingClientRect();
        let p = (clientX - rect.left) / rect.width;
        p = Math.max(0, Math.min(1, p));
        threshold = p < 0.03 ? 0 : p * currentMax;
        _filterThresholds[_currentFilterMode] = threshold; // 持久化手柄状态
        updateUI();
    };

    let dragging = false;
    dotHit.addEventListener('pointerdown', e => {
        dragging = true;
        dotHit.setPointerCapture(e.pointerId);
        dotHit.classList.add('dragging');
    });
    dotHit.addEventListener('pointermove', e => { if (dragging) setFromX(e.clientX); });
    dotHit.addEventListener('pointerup', () => {
        dragging = false;
        dotHit.classList.remove('dragging');
    });
    rulerOuter.addEventListener('click', e => { if (!dragging) setFromX(e.clientX); });

    requestAnimationFrame(() => {
        drawRuler(svgEl, currentMax, threshold, metrics[_currentFilterMode].unit, metrics[_currentFilterMode].fmt);
        new ResizeObserver(() => drawRuler(svgEl, currentMax, threshold, metrics[_currentFilterMode].unit, metrics[_currentFilterMode].fmt)).observe(rulerOuter);
    });

    updateUI();
}

const _copyTimers = {};
const _COPY_SVG_URL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const _COPY_SVG_YML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`;
const _COPY_SVG_OK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
const _COPY_SVG_ERR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

function _resetBtn(id) {
    if (_copyTimers[id]) { clearTimeout(_copyTimers[id]); delete _copyTimers[id]; }
    const btn = document.getElementById(id); if (!btn) return;
    btn.classList.remove('copied');
    btn.innerHTML = id === 'copyUrlsBtn' ? `${_COPY_SVG_URL}<span class="btn-text">URL 列表</span>` : `${_COPY_SVG_YML}<span class="btn-text">YAML 格式</span>`;
}
function _flashBtn(id, ok) {
    if (_copyTimers[id]) { clearTimeout(_copyTimers[id]); delete _copyTimers[id]; }
    const btn = document.getElementById(id); if (!btn) return;
    if (ok) { btn.classList.add('copied'); btn.innerHTML = `${_COPY_SVG_OK}<span class="btn-text">已复制</span>`; _copyTimers[id] = setTimeout(() => _resetBtn(id), 1800); }
    else { btn.classList.remove('copied'); btn.innerHTML = `${_COPY_SVG_ERR}<span class="btn-text">请手动复制</span>`; _copyTimers[id] = setTimeout(() => _resetBtn(id), 2200); }
}
// copyUrls 改为只复制未被 dim 的条目
function copyUrls(asYaml) {
    if (!_reportData) return;
    const subs = _reportData.subs_ranking || [];
    const subsBad = _reportData.subs_ranking_bad || [];
    const includeBad = document.getElementById('copyIncludeBad')?.checked;
    const btnId = asYaml ? 'copyYamlBtn' : 'copyUrlsBtn';

    // 读取当前未被阈值过滤的订阅（保持原始顺序）
    const activeSubs = subs.filter((_, i) => {
        const el = document.querySelector(`.sub-item[data-rate]:nth-of-type(${i + 1})`);
        // 更可靠：直接查 DOM
        return true; // 见下方替代写法
    });

    // 更可靠：从 DOM 读取可见项的 URL
    const visibleUrls = new Set(
        [...document.querySelectorAll('.sub-item[data-rate]:not(.sub-item--dim) .sub-url')]
            .map(el => el.getAttribute('title')) // title 存的是原始 URL
    );
    const filteredSubs = subs.filter(s => visibleUrls.has(s.url));

    let text = '';
    if (asYaml) {
        const fmt = s => {
            const st = s.stats || {};
            const protos = s.protocols
                ? Object.entries(s.protocols).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join('; ')
                : '';
            return `  - ${s.url} # ${String(st.rate || '0%')} (${st.success || 0}/${st.total || 0})${protos ? ' [' + protos + ']' : ''}`;
        };
        text = `# 活跃订阅列表\nsub-urls:\n` + filteredSubs.map(fmt).join('\n');
        if (includeBad && subsBad.length)
            text += `\n\n# 沉默订阅\nsub-urls-silent:\n` +
                subsBad.map(s => { const st = s.stats || {}; return `  - ${s.url} # 0.0% (${st.success || 0}/${st.total || 0})`; }).join('\n');
    } else {
        text = filteredSubs.map(s => s.url).join('\n');
        if (includeBad && subsBad.length)
            text += '\n\n# 沉默订阅\n' + subsBad.map(s => s.url).join('\n');
    }

    writeClipboard(text).then(ok => _flashBtn(btnId, ok));
}

function renderConfig(ci, ga, sr, sb, cfg, report = {}) {
    const total = parseCount(ga.alive_count);
    const checked = parseCount(ci.check_count_raw);
    const speed = parseInt(String(ci.check_min_speed || '0').replace(/[^0-9]/g, '')) || 0;
    const badCnt = sb.length, goodCnt = sr.length;
    const qm = ga.quality_metrics || {};
    const passRate = checked > 0
        ? Math.min(100, total / checked * 100) : 0;
    const geoCount = Object.keys(ga.geography_distribution || {}).length;
    const protoCount = Object.keys(ga.protocol_distribution || {}).length;
    let vps = {}; for (const [k, v] of Object.entries(qm)) { if (k.startsWith('vps_details') && typeof v === 'object') { vps = v; break; } }
    const vpsTotal = Object.values(vps).reduce((a, b) => a + b, 0);

    const ghProxy = cfg['github-proxy'] || '';
    const ghToken = cfg['github-token'] || '';
    const recipientUrl = cfg['recipient-url'];
    const speedTestUrl = cfg['speed-test-url'] || '';
    const mediaCheck = cfg['media-check'] !== false;
    const configuredPlatforms = Array.isArray(ci.configured_platforms) ? ci.configured_platforms : (Array.isArray(report.configured_platforms) ? report.configured_platforms : (Array.isArray(report.check_info?.configured_platforms) ? report.check_info.configured_platforms : (Array.isArray(cfg.configured_platforms) ? cfg.configured_platforms : (Array.isArray(cfg.platforms) ? cfg.platforms : []))));
    const nodePrefix = cfg['node-prefix'] || '';
    const autoUpdate = cfg['update'] !== false;
    const useLastResult = cfg['use-last-result'] !== false;
    const useHistoryResult = cfg['use-history-result'] !== false;
    const minSpeed = parseInt(cfg['min-speed']) || 0;
    const dlTimeout = parseInt(cfg['download-timeout']) || 0;
    const dlMb = parseInt(cfg['download-mb']) || 0;
    const checkInterval = parseInt(cfg['check-interval']) || 0;
    const cronExpr = cfg['cron-expression'] || '';
    const concurrent = parseInt(cfg['concurrent']) || 20;
    const aliveCon = parseInt(cfg['alive-concurrent']) || 0;
    const speedCon = parseInt(cfg['speed-concurrent']) || 0;
    const mediaCon = parseInt(cfg['media-concurrent']) || 0;
    const successRate = parseFloat(cfg['success-rate']) || 0;
    const successLimit = parseInt(cfg['success-limit']) || 0;
    const nodeType = cfg['node-type'];
    const nodeLoc = cfg['node-loc'];
    const ispCheck = cfg['isp-check'] === true;
    const saveMethod = cfg['save-method'] || 'local';
    const sharePassword = cfg['share-password'] || '';
    const dropBadCf = cfg['drop-bad-cf-nodes'] === true;
    const updateOnStart = cfg['update-on-startup'] !== false;

    // 拉取订阅内存优化
    const subsParseBatch = parseInt(cfg['subs-parse-batch']) || 0;
    const subsDedupeBatch = parseInt(cfg['subs-dedupe-batch']) || 0;
    const memoryLimitMb = parseInt(cfg['memory-limit-mb']) || 0;
    const gcPercent = parseInt(cfg['gc-percent']) || 0;

    const subUrls = Array.isArray(cfg['sub-urls']) ? cfg['sub-urls'] : [];
    const hasLocalhostAll = subUrls.some(u => typeof u === 'string' && /127\.0\.0\.1.*all\.yaml/i.test(u));

    function isGitHubToken(token) {
        return typeof token === 'string'
            && /^(ghp_|github_pat_|gho_|ghu_|ghs_)/.test(token.trim())
            && token.trim().length >= 20;
    }

    let hasGhToken = isGitHubToken(ghToken);

    let hasNotify = false;
    if (Array.isArray(recipientUrl)) hasNotify = recipientUrl.filter(v => typeof v === 'string' && v.trim()).length > 0;
    else if (typeof recipientUrl === 'string') hasNotify = recipientUrl.trim().length > 0;

    // KV: 本次检测运行参数
    const kvs = [
        { k: '检测节点数', v: ci.check_count_raw || '-' },
        { k: '检测耗时', v: ci.check_duration || '-' },
        { k: '流量消耗', v: ci.check_traffic_total || '-' },
        { k: '速度下限', v: speed > 0 ? speed + ' KB/s' : '未设置', cls: speed > 0 ? 'ok' : 'warn' },
        { k: '可用节点', v: total, cls: total > 0 ? 'ok' : 'bad' },
        { k: '通过率', v: checked > 0 ? fmtRate(passRate) : '—', cls: passRate >= 1 ? 'ok' : passRate > 0 ? 'warn' : 'bad' },
        { k: '活跃订阅', v: goodCnt + ' 个' },
        { k: '沉默订阅', v: badCnt + ' 个', cls: badCnt > 0 ? 'warn' : 'ok' },
        { k: '检测时间', v: ci.check_time || '-' },
    ];

    // KV: 关键配置项
    const cfgKvs = [
        { k: 'Github 代理', v: ghProxy ? esc(ghProxy) : '未设置', cls: ghProxy ? 'ok' : 'warn', title: ghProxy ? ghProxy : undefined },
        { k: 'Github 密钥', v: hasGhToken ? '已配置' : '未配置', cls: hasGhToken ? 'ok' : 'warn' },
        { k: '通知渠道', v: hasNotify ? '已配置' : '未配置', cls: hasNotify ? 'ok' : 'warn' },
        { k: '流媒体检测', v: mediaCheck ? '开启' : '关闭', cls: mediaCheck ? 'ok' : 'warn' },
        { k: '检测平台', v: configuredPlatforms.length ? configuredPlatforms.join('、') : '未指定' },
        { k: '测速功能', v: speedTestUrl ? '已启用' : '关闭', cls: speedTestUrl ? 'ok' : 'warn' },
        { k: '自动更新', v: autoUpdate ? '开启' : '关闭', cls: autoUpdate ? 'ok' : 'warn' },
        { k: '加载上次检测结果', v: useLastResult ? '开启' : '关闭', cls: useLastResult ? 'ok' : 'warn' },
        { k: '加载并保存历史检测结果', v: useHistoryResult ? '开启' : '关闭', },
        { k: '存储方式', v: saveMethod === 'local' ? '本地' : saveMethod, cls: 'ok' },
        { k: '节点前缀', v: nodePrefix ? esc(nodePrefix) : '无前缀', cls: 'ok' },
        { k: '去重释放', v: subsDedupeBatch > 0 ? subsDedupeBatch : '已禁用', cls: subsDedupeBatch > 0 ? (subsDedupeBatch < 20000 ? 'warn' : 'ok') : 'warn' },
        { k: '内存上限', v: memoryLimitMb > 0 ? `${memoryLimitMb} MB` : '自动', cls: memoryLimitMb > 512 ? 'ok' : '' },
    ];

    // KV: 并发 & 速度参数
    const concKvs = [
        { k: '测活并发', v: aliveCon > 0 ? aliveCon : '自动' },
        { k: '测速并发', v: speedCon > 0 ? speedCon : '自动' },
        { k: '媒体检测并发', v: mediaCon > 0 ? mediaCon : '自动' },
        { k: '最低测速', v: minSpeed > 0 ? minSpeed + ' KB/s' : '未设置', cls: minSpeed > 0 ? 'ok' : 'warn' },
        { k: '测速超时', v: dlTimeout > 0 ? dlTimeout + 's' : '未设置', cls: dlTimeout > 0 ? 'ok' : 'warn' },
        { k: '单节点下载限制', v: dlMb > 0 ? `${dlMb} MB` : '无限制', cls: dlMb > 0 ? 'ok' : 'warn' },
        { k: '检测间隔', v: cronExpr || (checkInterval > 0 ? `${checkInterval} 分钟` : '未配置'), cls: (cronExpr || checkInterval >= 720) ? 'ok' : 'warn' },
        { k: '节点数上限', v: successLimit > 0 ? successLimit : '未设置', cls: successLimit > 0 ? 'ok' : 'warn' },
        { k: '解析批次', v: subsParseBatch > 0 ? subsParseBatch : '默认 (5000)', cls: (subsParseBatch > 20000 || (subsParseBatch > 0 && subsParseBatch < 1000)) ? 'warn' : 'ok' },
        { k: 'GC 阈值', v: gcPercent > 0 ? String(gcPercent) : '默认 (70)', cls: 'ok' },
    ];

    const deployCards = [];
    if (!ghProxy) deployCards.push({ tab: 'schedule', title: 'Github 代理未设置', desc: '国内环境获取 GitHub 订阅源易超时，建议部署自有代理加速（或使用内置 ghproxy-group）。', actions: [{ label: 'CF-Proxy 一键部署', href: 'https://github.com/sinspired/CF-Proxy', primary: true }] });

    if (!hasGhToken) deployCards.push({
        tab: 'schedule', title: 'Github Token 未设置', desc: '如订阅链接较多,设置 GitHub Token 可提升订阅拉取速率及限制', actions: [{ label: '查看文档', href: 'https://docs.github.com/zh/actions/concepts/security/github_token', icon: 'github', primary: true },
        { label: '创建密钥', href: 'https://github.com/settings/personal-access-tokens', icon: 'github' }]
    });

    if (!hasNotify) deployCards.push({ tab: 'notify', title: '通知渠道未配置', desc: '配置 Apprise 后，检测完成自动推送到微信、Telegram、邮件等 100+ 渠道。', actions: [{ label: '3分钟快速配置', href: 'https://apprise.linkpc.dpdns.org/docs/QuicSet', primary: true }, { label: '测试通知渠道', href: 'https://apprise.linkpc.dpdns.org', primary: false }] });

    function analyzeCron(cronExpr) {
        try {
            const parts = cronExpr.trim().split(/\s+/);
            if (parts.length < 5) return null;
            const hours = parts[1].split(',').map(h => parseInt(h, 10)).filter(h => !isNaN(h));
            if (hours.length === 0) return null;
            hours.sort((a, b) => a - b);
            let intervals = [];
            for (let i = 0; i < hours.length; i++) {
                const next = hours[(i + 1) % hours.length];
                const diff = (next - hours[i] + 24) % 24 || 24;
                intervals.push(diff);
            }
            return intervals.reduce((a, b) => a + b, 0) / intervals.length; // 平均间隔（小时）
        } catch {
            return null;
        }
    }

    function addCard(target, level, tab, title, desc, actions = []) {
        // deployCards 用 title/desc/actions，suggests 用 l/tab/t
        if (target === 'deploy') {
            deployCards.push({ tab, title, desc, actions });
        } else if (target === 'suggest') {
            suggests.push({ l: level, tab, t: desc }); // suggest 没有 actions/title
        }
    }

    const cronActions = [
        { label: 'Cron 语法文档', href: 'https://crontab.guru/examples.html' },
        { label: '在线测试', href: 'https://crontab.guru', primary: true }
    ];

    if (cronExpr) {
        const avgInterval = analyzeCron(cronExpr);
        if (avgInterval === null) {
            addCard('deploy', null, 'schedule', 'Cron 表达式错误', '检测到无效的 cron 表达式，请检查配置。', cronActions);
        } else if (avgInterval < 6) {
            addCard('deploy', null, 'schedule', '检测间隔过短', `当前 cron 表达式平均间隔约 ${avgInterval} 小时，过于频繁，可能触发 QoS。建议间隔大于 48h（2880）。`, cronActions);
        } else if (avgInterval < 48) {
            addCard('deploy', null, 'schedule', '建议使用更长的检测间隔', `当前 cron 表达式平均间隔约 ${avgInterval} 小时，建议检测间隔大于 48h（2880）。`, cronActions);
        }
    } else {
        if (checkInterval <= 120) {
            const desc = !speedTestUrl
                ? '频繁的检测间隔可能触发运营商 QoS，导致代理节点拒绝服务。请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。'
                : '开启下载测速的情况下，过于频繁的检测间隔将在一段时间后获取到的可用节点急剧减少，直到无可用节点！请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。';
            addCard('deploy', null, 'schedule', '检测间隔过短', desc);
        } else if (checkInterval <= 360 && speedTestUrl) {
            addCard('deploy', null, 'schedule', '检测间隔过短', '开启下载测速的情况下，过于频繁的检测间隔将在一段时间后获取到的可用节点急剧减少，直到无可用节点！请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。');
        } else if (checkInterval <= 2880 && speedTestUrl) {
            addCard('deploy', null, 'schedule', '建议使用更长的检测间隔', '开启下载测速的情况下，建议检测间隔大于 48h（2880），仅在可用节点过少时加大检测频率。');
        }
    }

    //配置分析建议
    const suggests = [];
    // 1. 通过率
    if (checked > 0) {
        if (passRate === 0) suggests.push({ l: 'warn', t: '通过率为 0%，未获得任何可用节点。请检查订阅源可用性或网络连接。' });
        else if (passRate < 1) suggests.push({ l: 'warn', t: `通过率仅 ${fmtRate(passRate)}，低于正常水平。建议检查网络质量或订阅源状态。` });
        else if (passRate >= 5) suggests.push({ l: 'good', t: `通过率 ${fmtRate(passRate)}，节点筛选效果优秀。` });
    }
    // 2. 订阅活跃率（success-rate 影响活跃/无效分界线）
    const totalSubs = goodCnt + badCnt;
    if (successRate > 0) suggests.push({
        l: 'info',
        t: `<code>success-rate: ${(successRate * 100).toFixed(1)}%</code> 已设置，成功率低于此值的订阅会在日志中打印。`
    });
    if (badCnt > 0 && totalSubs > 0) {
        const r = Math.round(badCnt / totalSubs * 100);
        if (r > 50) suggests.push({ l: 'warn', t: `沉默订阅占比 ${r}%（${badCnt}/${totalSubs}），超半数沉默，建议清理或替换低质订阅源。` });
        else suggests.push({ l: 'info', t: `存在 ${badCnt} 个沉默订阅（${r}%），可前往"订阅排名"标签查看。` });
    } else if (badCnt === 0 && goodCnt > 0) {
        suggests.push({ l: 'good', t: '所有订阅源均活跃，订阅源状态良好。' });
    }

    // 3. 速度测试参数
    if (minSpeed === 0) suggests.push({ l: 'warn', tab: 'subscriptions', t: '<code>min-speed</code> 未设置，所有节点（含极慢节点）均被收录，建议设为 128–500 KB/s。' });
    else if (minSpeed > 2000) suggests.push({ l: 'warn', tab: 'subscriptions', t: `<code>min-speed: ${minSpeed} KB/s</code> 偏高，会对节点造成较大压力，建议降低至 500 KB/s 以内。` });
    else suggests.push({ l: 'good', t: `<code>min-speed: ${minSpeed} KB/s</code> 设置合理。` });
    if (!dlTimeout) suggests.push({ l: 'warn', tab: 'subscriptions', t: '<code>download-timeout</code> 未设置，测速无时间上限，极慢节点会阻塞测速队列，建议设为 10s。' });
    if (!dlMb) suggests.push({ l: 'info', tab: 'subscriptions', t: '<code>download-mb</code> 未限制单节点下载量，高并发时可能占满带宽，建议设为 20–50 MB。' });

    // 4. 检测间隔
    if (cronExpr) {
        const avgInterval = analyzeCron(cronExpr);
        if (avgInterval === null) {
            addCard('suggest', 'warn', 'schedule', null, `检测到无效的 cron 表达式 <code>${esc(cronExpr)}</code>，请检查配置。`);
        } else if (avgInterval < 6) {
            addCard('suggest', 'warn', 'schedule', null, `当前 cron 表达式平均间隔约 ${avgInterval} 小时，过于频繁，建议调整至 48h（2880）以上。`);
        } else if (avgInterval <= 24) {
            addCard('suggest', 'info', 'schedule', null, `当前 cron 表达式平均间隔约 ${avgInterval} 小时，建议 48 小时，每周两次比较好。`);
        } else if (avgInterval < 48) {
            addCard('suggest', 'good', '', null, `使用 cron 表达式 <code>${esc(cronExpr)}</code> 精确调度检测任务，推荐在网络空闲时段执行。`);
        }
    } else {
        if (checkInterval <= 120) {
            const desc = !speedTestUrl
                ? '频繁的检测间隔可能触发运营商 QoS，导致代理节点拒绝服务。请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。'
                : '开启下载测速的情况下，过于频繁的检测间隔将在一段时间后获取到的可用节点急剧减少，直到无可用节点！请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。';
            addCard('suggest', 'warn', 'schedule', null, `检测间隔 ${checkInterval} 分钟过于频繁，建议设为 720 分钟或使用 <code>cron-expression</code>。`);
        } else if (checkInterval <= 360 && speedTestUrl) {
            addCard('suggest', null, 'subscriptions', '检测间隔过短', '开启下载测速的情况下，过于频繁的检测间隔将在一段时间后获取到的可用节点急剧减少，直到无可用节点！请使用 <code>check-interval: 2880</code> 设置较长的检测间隔，建议检测间隔大于 48h（2880）。');
        } else if (checkInterval <= 2880 && speedTestUrl) {
            addCard('suggest', 'good', 'schedule', null, `检测间隔 ${checkInterval} 分钟（约 ${Math.round(checkInterval / 60)} 小时），频率合理。`);
        }
    }

    if (ghToken) {
        suggests.push({ l: 'good', t: '已设置 GitHub Token <code>github-token: </code>，将支持更多 GitHub 订阅链接' });
    } else {
        suggests.push({ l: 'warn', t: 'GitHub Token <code>github-token: </code> 未设置，如 GitHub 订阅链接较多，可能触发 GitHub 速率限制' });
    }

    // 5. 加载上次检测结果及历史结果加载和保存，避免冗余设置
    if (useLastResult) {
        suggests.push({ l: 'good', t: '<code>use-last-result: true</code> 已开启，每次检测加载上次检测结果' });
        if (hasLocalhostAll) suggests.push({ l: 'warn', t: '检测到 <code>sub-urls</code> 中包含 <code>127.0.0.1/all.yaml</code>。已启用 <code>use-last-result</code> 时，程序会自动加载上次检测结果，无需再订阅本地 all.yaml，可移除该条目以减少冗余。' });
    } else {
        suggests.push({ l: 'info', tab: 'detection', t: '<code>use-last-result: false</code>，每次检测不加载上次检测结果，上游订阅临时沉默时可用节点可能清零' });
    }

    // 6. 并发数
    if (aliveCon > 500) suggests.push({ l: 'warn', tab: 'detection', t: `测活并发 ${aliveCon} 过高，超出一般路由器芯片处理能力，建议设为 100–300，量力而行。` });
    else if (aliveCon === 0) suggests.push({ l: 'info', t: '测活并发已设为自动，程序将根据 <code>concurrent</code> 基准自动计算，首次运行后可根据实际情况调整。' });
    if (speedCon > 32) suggests.push({ l: 'warn', tab: 'detection', t: `测速并发 ${speedCon} 较高，并发测速会占用大量带宽，建议配合 <code>total-speed-limit</code> 避免拉满出口。` });

    // 7. 节点筛选选项
    if (Array.isArray(nodeType) && nodeType.length > 0) suggests.push({ l: 'info', t: `已启用协议筛选：<code>${nodeType.join(' / ')}</code>，仅测试指定协议的节点。若需覆盖更多场景，可注释掉 <code>node-type</code>。` });
    if (Array.isArray(nodeLoc) && nodeLoc.length > 0) suggests.push({ l: 'info', t: `已启用地理位置筛选：<code>${nodeLoc.join(' / ')}</code>，仅测试指定地区的节点。若需覆盖更多场景，可注释掉 <code>node-loc</code>。` });
    if (ispCheck) suggests.push({ l: 'info', t: '<code>isp-check</code> 已开启，检测节点 ISP 类型（原生 / 住宅 / 机房），会增加少量检测耗时。' });
    if (dropBadCf) suggests.push({ l: 'info', t: '<code>drop-bad-cf-nodes: true</code> 已开启，无法访问 Cloudflare 的节点会被丢弃，可能导致可用节点明显减少。' });

    // 8. 节点数 & 地理分布
    const cfNum = parseFloat(String(qm.cf_consistent_ratio || '0')) || 0;
    if (cfNum > 80) suggests.push({ l: 'info', t: `CF 中转节点占比 ${qm.cf_consistent_ratio || cfNum + '%'} 偏高，CF 节点稳定性弱于独立 VPS，建议补充直连节点订阅源。` });
    if (geoCount >= 10) suggests.push({ l: 'good', t: `节点覆盖 ${geoCount} 个国家/地区，地理分布良好。` });
    else if (geoCount > 0 && geoCount < 5) suggests.push({ l: 'info', t: `节点仅覆盖 ${geoCount} 个地区，分布较集中，如有多地区需求建议增加订阅源。` });
    if (protoCount === 1) suggests.push({ l: 'info', t: '所有节点使用同一协议，多协议可提升不同网络环境下的兼容性。' });

    // 9. 版本更新
    if (!autoUpdate) suggests.push({ l: 'info', tab: 'advanced', t: '<code>update: false</code>，已关闭自动更新。仍会提示新版本，建议保持开启以获取最新修复。' });
    else if (!updateOnStart) suggests.push({ l: 'info', t: '<code>update-on-startup: false</code>，启动时不检查更新，版本可能滞后。' });

    // 10. 分享订阅
    if (!sharePassword) suggests.push({ l: 'info', tab: 'advanced', t: '未设置 <code>share-password</code>，订阅分享功能未启用。如需对外共享节点文件，设置后可通过 /sub/{password}/all.yaml 访问。' });

    // 11. 存储方式补充
    if (saveMethod !== 'local') suggests.push({ l: 'info', t: `存储方式为 <code>${esc(saveMethod)}</code>，请确认对应的凭证（gist-id / webdav 等）已正确配置，否则节点文件将无法保存。` });

    // ── 12. 内存与解析批次控制 ──
    const actualParseBatch = subsParseBatch > 0 ? subsParseBatch : 3000;
    const peak = Math.max(1, concurrent) * actualParseBatch * 2;
    const peakStr = peak.toLocaleString();

    if (subsParseBatch > 0 && subsParseBatch < 1000) {
        suggests.push({ l: 'info', tab: 'advanced', t: `<code>subs-parse-batch: ${subsParseBatch}</code> 偏小，进入去重队列频率变高；按基准并发 ${concurrent} 估算瞬时占用约 ${peakStr} 个节点。` });
    } else if (peak > 1000000) {
        suggests.push({ l: 'warn', tab: 'advanced', t: `解析批次与并发配置较高，估算最坏瞬时占用约 ${peakStr} 个节点，可能导致内存溢出，建议调小 <code>subs-parse-batch</code> 或降低并发。` });
    } else if (peak > 300000) {
        suggests.push({ l: 'info', tab: 'advanced', t: `当前解析批次配合基准并发，估算瞬时占用约 ${peakStr} 个节点，请关注程序内存占用。` });
    }

    if (!subsDedupeBatch || subsDedupeBatch <= 0) {
        suggests.push({ l: 'warn', tab: 'advanced', t: '<code>subs-dedupe-batch</code> 未设置或为 0（禁用分段释放）。全部订阅处理完才统一去重，当订阅量大时会导致内存持续增长并可能 OOM。' });
    } else if (subsDedupeBatch < 20000) {
        suggests.push({ l: 'warn', tab: 'advanced', t: `<code>subs-dedupe-batch: ${subsDedupeBatch}</code> 偏低，内存释放过于频繁，会增加 CPU 去重合并带来的开销。` });
    } else if (subsDedupeBatch <= 500000) {
        suggests.push({ l: 'good', t: `<code>subs-dedupe-batch: ${subsDedupeBatch}</code> 分段释放阈值设置合理，可有效进行内存削峰。` });
    } else {
        suggests.push({ l: 'warn', tab: 'advanced', t: `<code>subs-dedupe-batch: ${subsDedupeBatch}</code> 较高，释放间隔变长，内存波峰会变大，请关注实际系统内存占用。` });
    }

    // ── 13. memory-limit-mb / gc-percent ──
    if (memoryLimitMb > 0 && memoryLimitMb < 512) {
        suggests.push({ l: 'warn', tab: 'subscriptions', t: `<code>memory-limit-mb: ${memoryLimitMb}</code> 过小，极易触发 OOM，建议至少 512 MB；内存充裕时推荐 2048 MB 以上。` });
    } else if (memoryLimitMb === 0) {
        suggests.push({ l: 'info', tab: 'subscriptions', t: '<code>memory-limit-mb</code> 未设置（自动），程序将按系统可用内存 ×75% 作为软上限；内存充裕时可显式设为 <code>2048</code>–<code>4096</code> 以减少 GC 压力。' });
    }
    if (gcPercent > 0 && gcPercent < 70) {
        suggests.push({ l: 'info', tab: 'subscriptions', t: `<code>gc-percent: ${gcPercent}</code> 较小，GC 相对积极；内存充裕时可调至 100–150 以降低 CPU 开销。` });
    } else if (gcPercent === 0) {
        suggests.push({ l: 'info', tab: 'subscriptions', t: '<code>gc-percent</code> 未设置（默认 70）；内存充裕时可设为 <code>100</code>–<code>150</code>，在内存与 CPU 之间取得更好平衡。' });
    }

    if (!suggests.length) suggests.push({ l: 'good', t: '配置状态良好，暂无优化建议。' });

    // svg 图标

    const SVG_OK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
    const SVG_WARN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    const SVG_INFO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
    const getIcon = l => l === 'good' ? SVG_OK : l === 'warn' ? SVG_WARN : SVG_INFO;
    const LINK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
    const WARN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--warning)"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    const ARROW_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;

    const deployHTML = deployCards.length
        ? `<div class="deploy-cards-col"><div class="section-title" style="margin:0 0 10px">待配置项</div>${deployCards.map(c => `<div class="deploy-card"><div class="deploy-card-title">${WARN_ICON}${c.title}</div><div class="deploy-card-desc">${c.desc}</div><div class="deploy-card-actions">${c.actions.map(a => `<a class="deploy-badge${a.primary ? ' primary' : ''}" href="${a.href}" target="_blank" rel="noopener">${LINK_ICON}${a.label}</a>`).join('')}${c.tab ? `<a class="deploy-badge" href="/admin#cfg-tab-${c.tab}" target="_blank" rel="noopener">${ARROW_ICON}配置入口</a>` : ''}</div></div>`).join('')}</div>`
        : `<div class="deploy-cards-col"><div class="suggest-item good" style="font-size:12px">${SVG_OK}<span>所有关键配置项已就绪。</span></div></div>`;

    const CFG_ADMIN_URL = '/admin';
    const renderSuggest = s => {
        const actionHtml = s.tab ? `<div><a class="suggest-action" href="${CFG_ADMIN_URL}#cfg-tab-${s.tab}" target="_blank" rel="noopener">${ARROW_ICON}去配置</a></div>` : '';
        return `<div class="suggest-item ${s.l}">${getIcon(s.l)}<div class="suggest-item-body"><div>${s.t}</div>${actionHtml}</div></div>`;
    };
    const suggestHTML = `<div><div class="section-title" style="margin:0 0 10px">配置建议</div><div class="suggest-list">${suggests.map(renderSuggest).join('')}</div></div>`;

    document.getElementById('cfganaContent').innerHTML = `
        <div class="section-title">本次检测参数</div>
        <div class="cfg-analysis-grid">
            <div class="cfg-card">
                <div class="cfg-card-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>运行结果</div>
                ${kvs.map(kv => `<div class="cfg-kv"><span class="cfg-k">${kv.k}</span><span class="cfg-v ${kv.cls || ''}">${kv.v}</span></div>`).join('')}
            </div>
            <div class="cfg-card">
                <div class="cfg-card-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>关键配置项</div>
                ${cfgKvs.map(kv => `<div class="cfg-kv"><span class="cfg-k">${kv.k}</span><span class="cfg-v ${kv.cls || ''}"${kv.title ? ` title="${esc(kv.title)}"` : ''}>${kv.v}</span></div>`).join('')}
            </div>
            <div class="cfg-card">
                <div class="cfg-card-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>并发 &amp; 速度参数</div>
                ${concKvs.map(kv => `<div class="cfg-kv"><span class="cfg-k">${kv.k}</span><span class="cfg-v ${kv.cls || ''}">${kv.v}</span></div>`).join('')}
            </div>
            <div class="cfg-card">
                <div class="cfg-card-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>节点分布概要</div>
                <div class="cfg-kv"><span class="cfg-k">覆盖地区</span><span class="cfg-v">${geoCount} 个</span></div>
                <div class="cfg-kv"><span class="cfg-k">协议种类</span><span class="cfg-v">${protoCount} 种</span></div>
                <div class="cfg-kv"><span class="cfg-k">CF 中转占比</span><span class="cfg-v">${qm.cf_consistent_ratio || '-'}</span></div>
                <div class="cfg-kv"><span class="cfg-k">独立 VPS 占比</span><span class="cfg-v">${total > 0 ? Math.round(vpsTotal / total * 100) + '%' : '-'}</span></div>
                <div class="cfg-kv"><span class="cfg-k">最优订阅节点数</span><span class="cfg-v ok">${sr[0] ? (sr[0].stats?.success || '-') + ' 个' : '-'}</span></div>
                <div class="cfg-kv"><span class="cfg-k">最优订阅通过率</span><span class="cfg-v ok">${sr[0] ? String(sr[0].stats?.rate || '-') : '-'}</span></div>
            </div>
        </div>
        <div class="cfg-bottom-grid">${deployHTML}${suggestHTML}</div>`;
}

function toggleBad(listId, chevronId) {
    const list = document.getElementById(listId);
    const chevron = document.getElementById(chevronId);
    if (!list || !chevron) return;
    const open = list.style.display === 'none';
    list.style.display = open ? '' : 'none';
    chevron.classList.toggle('open', open);
}

function esc(str) { return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) { try { await navigator.clipboard.writeText(text); return true; } catch (e) { } }
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:absolute;top:' + (window.scrollY || document.documentElement.scrollTop) + 'px;left:0;width:1px;height:1px;padding:0;border:none;outline:none;box-shadow:none;background:transparent;opacity:0';
    document.body.appendChild(ta);
    const isIOS = /ipad|iphone/i.test(navigator.userAgent);
    if (isIOS) { const range = document.createRange(); range.selectNodeContents(ta); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); ta.setSelectionRange(0, 999999); }
    else { ta.select(); }
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
    document.body.removeChild(ta); return ok;
}

if (document.getElementById('loginScene')) initPage();

// 独立版本获取 —— 不依赖 admin.js 模块内部函数
// 用 applyVersion 函数封装，支持延迟重试，避免与 admin.js 的 checkVersion 产生竞争。
(async function fetchAnalysisVersion() {
    const versionEl = document.getElementById('versionInline-analysis')
    if (!versionEl) return

    const row = versionEl.closest('.sb-status-row')

    // 默认点击跳转 Release 页
    if (row) {
        row.style.cursor = 'pointer'
        row.onclick = () =>
            window.open('https://github.com/sinspired/subs-check-pro/releases', '_blank')
    }

    try {
        const r = await fetch('/admin/version')
        const p = await r.json()
        if (!p?.version) return

        const currentV = p.version
        const latestV = p.latest_version
        const isPre = v => v && v.includes('-')

        // span 只负责文字
        versionEl.textContent = currentV
        if (isPre(currentV)) versionEl.classList.add('is-pre')

        if (!row) return

        if (latestV && currentV !== latestV) {
            row.classList.add('sb-has-update')
            if (isPre(latestV)) {
                row.classList.add('sb-pre-release')
                row.title = '发现新预览版，建议谨慎更新'
            } else {
                row.title = '点击前往 GitHub 更新稳定版'
            }
            row.onclick = () =>
                window.open('https://github.com/sinspired/subs-check-pro/releases/latest', '_blank')
        } else {
            row.title = '当前已是最新版本'
        }
    } catch (e) {
        console.error('Version check failed', e)
    }

})();
