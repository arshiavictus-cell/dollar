// ============================================
// USD Tracker - Frontend
// ============================================

const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const fmtInt = new Intl.NumberFormat('en-US');
const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(4)}%`;
const fmtAbs = (v) => `${v >= 0 ? '+' : ''}${fmt.format(v)}`;

function toFa(n) {
  const map = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  return String(n).replace(/[0-9]/g, (d) => map[+d]);
}

// ============================================
// State
// ============================================
let lastState = null;
let lastPrice = null;
let currentRange = 1440; // minutes (default 24h)
let priceChart = null;

// ============================================
// DOM refs
// ============================================
const $ = (id) => document.getElementById(id);

const els = {
  statusDot: $('statusDot'),
  statusText: $('statusText'),
  lastUpdate: $('lastUpdate'),
  priceValue: $('priceValue'),
  priceEquivalent: $('priceEquivalent'),
  priceChange: $('priceChange'),
  changeArrow: $('changeArrow'),
  changeValue: $('changeValue'),
  changePct: $('changePct'),
  statHigh: $('statHigh'),
  statLow: $('statLow'),
  statOpen: $('statOpen'),
  statSources: $('statSources'),
  tickerTrack: $('tickerTrack'),
  rangeFill: $('rangeFill'),
  rangeMarker: $('rangeMarker'),
  rangeLowLabel: $('rangeLowLabel'),
  rangeHighLabel: $('rangeHighLabel'),
  changesList: $('changesList'),
  sourcesGrid: $('sourcesGrid'),
  sourcesMeta: $('sourcesMeta'),
  detailMean: $('detailMean'),
  detailMedian: $('detailMedian'),
  detailMin: $('detailMin'),
  detailMax: $('detailMax'),
  detailSpread: $('detailSpread'),
  detailSpreadPct: $('detailSpreadPct'),
  detailCount: $('detailCount'),
  detailUpdated: $('detailUpdated'),
  detailHistoryCount: $('detailHistoryCount'),
  detailRange: $('detailRange'),
  detailChangeAbs: $('detailChangeAbs'),
  detailChangePct: $('detailChangePct'),
  historyBody: $('historyBody'),
  historyMeta: $('historyMeta'),
  calc1: $('calc1'),
  calc10: $('calc10'),
  calc100: $('calc100'),
  calc1000: $('calc1000'),
  calc10000: $('calc10000'),
  calc100000: $('calc100000'),
  calc1m: $('calc1m'),
  calcRial: $('calcRial'),
  calcEur: $('calcEur'),
  calcGbp: $('calcGbp'),
  calcAed: $('calcAed'),
  calcBtc: $('calcBtc'),
};

// ============================================
// Chart.js
// ============================================
function initChart() {
  const ctx = document.getElementById('priceChart').getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, 320);
  gradient.addColorStop(0, 'rgba(0, 217, 163, 0.35)');
  gradient.addColorStop(1, 'rgba(0, 217, 163, 0)');

  priceChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'قیمت',
          data: [],
          borderColor: '#00d9a3',
          backgroundColor: gradient,
          fill: true,
          tension: 0.3,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointHoverBackgroundColor: '#00d9a3',
          pointHoverBorderColor: '#fff',
          pointHoverBorderWidth: 2,
        },
        {
          label: 'بیشترین',
          data: [],
          borderColor: 'rgba(0, 217, 163, 0.4)',
          borderDash: [4, 4],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
        {
          label: 'کمترین',
          data: [],
          borderColor: 'rgba(255, 85, 119, 0.4)',
          borderDash: [4, 4],
          borderWidth: 1,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: {
            color: '#97a2c0',
            font: { family: 'Vazirmatn', size: 12 },
            usePointStyle: true,
            pointStyle: 'circle',
          },
        },
        tooltip: {
          backgroundColor: 'rgba(11, 16, 32, 0.95)',
          borderColor: 'rgba(120, 140, 200, 0.3)',
          borderWidth: 1,
          titleColor: '#f4f6ff',
          bodyColor: '#d8deef',
          titleFont: { family: 'Vazirmatn', size: 13, weight: '600' },
          bodyFont: { family: 'JetBrains Mono', size: 12 },
          padding: 12,
          displayColors: false,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${fmt.format(ctx.parsed.y)} تومان`,
          },
        },
      },
      scales: {
        x: {
          ticks: {
            color: '#6b7595',
            font: { family: 'JetBrains Mono', size: 11 },
            maxTicksLimit: 8,
          },
          grid: { color: 'rgba(120, 140, 200, 0.06)' },
        },
        y: {
          ticks: {
            color: '#6b7595',
            font: { family: 'JetBrains Mono', size: 11 },
            callback: (v) => fmtInt.format(Math.round(v)),
          },
          grid: { color: 'rgba(120, 140, 200, 0.06)' },
        },
      },
    },
  });
}

function updateChart(history, rangeMinutes) {
  if (!priceChart) return;
  const cutoff = Date.now() - rangeMinutes * 60 * 1000;
  const data = history.filter((h) => h.timestamp >= cutoff);

  if (data.length === 0) {
    priceChart.data.labels = [];
    priceChart.data.datasets.forEach((d) => (d.data = []));
    priceChart.update('none');
    return;
  }

  const fmtLabel = (ts) => {
    const d = new Date(ts);
    if (rangeMinutes <= 60) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    if (rangeMinutes <= 1440) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  priceChart.data.labels = data.map((h) => fmtLabel(h.timestamp));
  priceChart.data.datasets[0].data = data.map((h) => h.price);
  priceChart.data.datasets[1].data = data.map((h) => h.max);
  priceChart.data.datasets[2].data = data.map((h) => h.min);
  priceChart.update('none');
}

// ============================================
// Updates
// ============================================
function setStatus(online, text) {
  els.statusDot.classList.toggle('live', online);
  els.statusDot.classList.toggle('offline', !online);
  els.statusText.textContent = text || (online ? 'متصل - لحظه‌ای' : 'قطع');
}

function fmtTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function updateAll(state) {
  if (!state) return;
  lastState = state;

  const { current, sources, stats, history, lastUpdate, isOffline } = state;

  setStatus(!isOffline && !!current, isOffline ? 'آفلاین' : 'متصل - لحظه‌ای');
  els.lastUpdate.textContent = fmtTime(lastUpdate);

  if (current) {
    if (lastPrice !== null && lastPrice !== current.price) {
      els.priceValue.classList.remove('flash-up', 'flash-down');
      void els.priceValue.offsetWidth;
      els.priceValue.classList.add(current.price > lastPrice ? 'flash-up' : 'flash-down');
    }
    lastPrice = current.price;

    els.priceValue.textContent = fmt.format(current.price);
    els.priceEquivalent.textContent = `${fmtInt.format(Math.round(current.price))} تومان`;

    const change = stats.change24h || 0;
    const pct = stats.changePercent24h || 0;
    const isUp = change >= 0;

    els.priceChange.classList.toggle('up', isUp);
    els.priceChange.classList.toggle('down', !isUp);
    els.changeArrow.textContent = isUp ? '▲' : '▼';
    els.changeValue.textContent = fmtAbs(change);
    els.changePct.textContent = fmtPct(pct);

    els.statHigh.textContent = stats.high24h ? fmt.format(stats.high24h) : '—';
    els.statLow.textContent = stats.low24h ? fmt.format(stats.low24h) : '—';
    els.statOpen.textContent = stats.open24h ? fmt.format(stats.open24h) : '—';
    els.statSources.textContent = current.sources;

    if (stats.high24h && stats.low24h) {
      const range = stats.high24h - stats.low24h;
      const pos = range > 0 ? ((current.price - stats.low24h) / range) * 100 : 50;
      els.rangeFill.style.right = '0';
      els.rangeFill.style.width = '100%';
      els.rangeMarker.style.right = `${pos}%`;
      els.rangeLowLabel.textContent = fmt.format(stats.low24h);
      els.rangeHighLabel.textContent = fmt.format(stats.high24h);
    }

    els.detailMean.textContent = fmt.format(current.mean);
    els.detailMedian.textContent = fmt.format(current.median);
    els.detailMin.textContent = fmt.format(current.min);
    els.detailMax.textContent = fmt.format(current.max);
    const spread = current.max - current.min;
    els.detailSpread.textContent = fmt.format(spread);
    els.detailSpreadPct.textContent = `${((spread / current.mean) * 100).toFixed(4)}%`;
    els.detailCount.textContent = current.sources;
    els.detailUpdated.textContent = fmtDate(lastUpdate);
    els.detailHistoryCount.textContent = history.length;
    if (stats.high24h && stats.low24h) {
      els.detailRange.textContent = `${fmt.format(stats.low24h)} — ${fmt.format(stats.high24h)}`;
    }
    els.detailChangeAbs.textContent = fmtAbs(change);
    els.detailChangePct.textContent = fmtPct(pct);

    const p = current.price;
    els.calc1.textContent = fmt.format(p);
    els.calc10.textContent = fmt.format(p * 10);
    els.calc100.textContent = fmt.format(p * 100);
    els.calc1000.textContent = fmt.format(p * 1000);
    els.calc10000.textContent = fmt.format(p * 10000);
    els.calc100000.textContent = fmt.format(p * 100000);
    els.calc1m.textContent = fmt.format(p * 1000000);
    els.calcRial.textContent = `${fmtInt.format(Math.round(p * 10))} ریال`;
    els.calcEur.textContent = `~${fmt.format(p / 70000)} یورو`;
    els.calcGbp.textContent = `~${fmt.format(p / 80000)} پوند`;
    els.calcAed.textContent = `~${fmt.format(p / 3.6731)} درهم`;
    els.calcBtc.textContent = `~${fmt.format(p / 60000 / 60000)} BTC`;
  }

  updateSources(sources);
  updateChanges(history);
  updateHistory(history);
  updateChart(history, currentRange);
}

function updateSources(sourcesObj) {
  if (!sourcesObj) return;
  const arr = Object.values(sourcesObj);
  const successCount = arr.filter((s) => s.success).length;

  els.sourcesMeta.textContent = `${successCount} از ${arr.length} فعال`;
  els.sourcesGrid.innerHTML = arr.map((s) => {
    if (s.success) {
      return `
        <div class="source-card success">
          <div class="source-name">
            <span>${s.name}</span>
            <span class="source-status"></span>
          </div>
          <div class="source-price">${fmt.format(s.price)}</div>
          <div class="source-meta">
            <span>${s.latency}ms</span>
            <span>${fmtTime(s.timestamp)}</span>
          </div>
        </div>
      `;
    } else {
      return `
        <div class="source-card error">
          <div class="source-name">
            <span>${s.name}</span>
            <span class="source-status"></span>
          </div>
          <div class="source-price">— خطا —</div>
          <div class="source-meta">
            <span>${s.error || 'نامشخص'}</span>
          </div>
        </div>
      `;
    }
  }).join('');

  const tickerItems = arr.map((s) => {
    if (s.success) {
      return `<span class="ticker-item"><span class="name">${s.name}:</span><span class="price">${fmtInt.format(Math.round(s.price))}</span></span>`;
    } else {
      return `<span class="ticker-item"><span class="name">${s.name}:</span><span class="err">— خطا —</span></span>`;
    }
  }).join('');
  els.tickerTrack.innerHTML = tickerItems + tickerItems;
}

function updateChanges(history) {
  const recent = history.slice(-15).reverse();
  if (recent.length === 0) {
    els.changesList.innerHTML = '<div class="change-row"><span class="t">در انتظار داده...</span></div>';
    return;
  }
  els.changesList.innerHTML = recent.map((h, i) => {
    const next = recent[i + 1];
    let diff = null;
    if (next) diff = h.price - next.price;
    const cls = diff === null ? '' : (diff >= 0 ? 'd-up' : 'd-down');
    const arrow = diff === null ? '' : (diff >= 0 ? '▲' : '▼');
    const t = new Date(h.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="change-row">
        <span class="t">${t}</span>
        <span class="p">${fmt.format(h.price)}</span>
        <span class="${cls}">${arrow} ${diff === null ? '' : fmtAbs(diff)}</span>
      </div>
    `;
  }).join('');
}

function updateHistory(history) {
  els.historyMeta.textContent = `${history.length} نمونه`;
  const recent = history.slice(-100).reverse();
  els.historyBody.innerHTML = recent.map((h) => {
    const d = new Date(h.timestamp);
    return `
      <tr>
        <td>${d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
        <td>${fmt.format(h.price)}</td>
        <td>${h.min ? fmt.format(h.min) : '—'}</td>
        <td>${h.max ? fmt.format(h.max) : '—'}</td>
        <td>${h.sources || '—'}</td>
      </tr>
    `;
  }).join('');
}

// ============================================
// SSE connection
// ============================================
function connect() {
  if (typeof EventSource === 'undefined') {
    setStatus(false, 'مرورگر شما از SSE پشتیبانی نمی‌کند');
    return;
  }
  const es = new EventSource('/api/stream');

  es.onopen = () => {
    setStatus(true, 'متصل - لحظه‌ای');
  };

  es.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      updateAll(data);
    } catch (e) {
      console.error('Parse error', e);
    }
  };

  es.onerror = () => {
    setStatus(false, 'قطع - تلاش برای اتصال مجدد...');
    es.close();
    setTimeout(connect, 3000);
  };

  window.__es = es;
}

// ============================================
// Range tabs
// ============================================
document.getElementById('rangeTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-range]');
  if (!btn) return;
  document.querySelectorAll('#rangeTabs button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  currentRange = Number(btn.dataset.range);
  if (lastState) updateChart(lastState.history, currentRange);
});

// ============================================
// Boot
// ============================================
initChart();
connect();

setInterval(() => {
  if (!lastState?.lastUpdate) return;
  const diff = Date.now() - lastState.lastUpdate;
  const sec = Math.floor(diff / 1000);
  let label;
  if (sec < 60) label = `${sec} ثانیه پیش`;
  else if (sec < 3600) label = `${Math.floor(sec / 60)} دقیقه پیش`;
  else label = `${Math.floor(sec / 3600)} ساعت پیش`;
  els.lastUpdate.textContent = `${fmtTime(lastState.lastUpdate)} (${label})`;
}, 1000);
