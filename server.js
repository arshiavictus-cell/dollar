// USD Tracker - Real-time USD/IRT Price
// Fetches from multiple sources, pushes via SSE, stores history

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// Static files
// ============================================
app.use(express.static(path.join(__dirname, 'public')));

// ============================================
// State
// ============================================
const state = {
  history: [],          // [{timestamp, price, sources: {}}]
  sources: {},          // latest per source
  current: null,        // aggregated current price
  stats: {
    high24h: null,
    low24h: null,
    open24h: null,
    change24h: 0,
    changePercent24h: 0,
  },
  lastUpdate: null,
  isOffline: false,
};

// SSE clients
const clients = new Set();

// ============================================
// Source fetcher
// ============================================
const SOURCES = [
  {
    id: 'openex',
    name: 'Open Exchange Rates',
    url: 'https://open.er-api.com/v6/latest/USD',
    parse: (data) => {
      // data.rates.IRR is rate for 1 USD in IRR (Rial)
      if (!data?.rates?.IRR) throw new Error('No IRR rate');
      const irr = Number(data.rates.IRR);
      // IRR -> Toman (IRT) = divide by 10
      return irr / 10;
    },
  },
  {
    id: 'frankfurter',
    name: 'Frankfurter (ECB)',
    url: 'https://api.frankfurter.app/latest?from=USD&to=IRR',
    parse: (data) => {
      if (!data?.rates?.IRR) throw new Error('No IRR rate');
      const irr = Number(data.rates.IRR);
      return irr / 10;
    },
  },
  {
    id: 'fawaz',
    name: 'Currency API',
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
    parse: (data) => {
      if (!data?.irr) throw new Error('No IRR rate');
      const irr = Number(data.irr);
      return irr / 10;
    },
  },
  {
    id: 'tgju',
    name: 'TGJU (بازار آزاد)',
    url: 'https://api.tgju.org/v1/price-dollar',
    parse: (data) => {
      const v = Number(data?.p);
      if (!v || v < 1000) throw new Error('Invalid price');
      // TGJU returns Toman directly
      return v;
    },
  },
  {
    id: 'exchangerate',
    name: 'ExchangeRate API',
    url: 'https://api.exchangerate-api.com/v4/latest/USD',
    parse: (data) => {
      if (!data?.rates?.IRR) throw new Error('No IRR rate');
      const irr = Number(data.rates.IRR);
      return irr / 10;
    },
  },
];

async function fetchSource(source) {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'USD-Tracker/1.0', Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const price = source.parse(data);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Invalid price value');
    }

    return {
      id: source.id,
      name: source.name,
      price: Number(price.toFixed(4)),
      latency: Date.now() - start,
      success: true,
      timestamp: Date.now(),
    };
  } catch (err) {
    return {
      id: source.id,
      name: source.name,
      error: err.message?.slice(0, 100) || 'Unknown error',
      latency: Date.now() - start,
      success: false,
      timestamp: Date.now(),
    };
  }
}

async function fetchAllPrices() {
  const results = await Promise.all(SOURCES.map(fetchSource));

  const successResults = results.filter((r) => r.success);
  state.sources = {};
  for (const r of results) {
    state.sources[r.id] = r;
  }

  if (successResults.length === 0) {
    state.isOffline = true;
    return null;
  }

  state.isOffline = false;

  // Aggregate: use median to be robust against outliers
  const prices = successResults.map((r) => r.price).sort((a, b) => a - b);
  const median = prices[Math.floor(prices.length / 2)];
  const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
  // Use median if close to mean, otherwise mean
  const aggregated = Math.abs(median - mean) / mean < 0.05 ? median : mean;

  state.current = {
    price: Number(aggregated.toFixed(4)),
    median: Number(median.toFixed(4)),
    mean: Number(mean.toFixed(4)),
    min: Number(prices[0].toFixed(4)),
    max: Number(prices[prices.length - 1].toFixed(4)),
    sources: successResults.length,
    timestamp: Date.now(),
  };

  // Add to history (deduped by minute)
  const lastHist = state.history[state.history.length - 1];
  const oneMin = 60_000;
  if (!lastHist || state.current.timestamp - lastHist.timestamp >= oneMin) {
    state.history.push({
      timestamp: state.current.timestamp,
      price: state.current.price,
      min: state.current.min,
      max: state.current.max,
      sources: state.current.sources,
    });

    // Trim history to last 30 days
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - thirtyDays;
    state.history = state.history.filter((h) => h.timestamp >= cutoff);
  } else {
    // Update last entry's price (live update within same minute)
    lastHist.price = state.current.price;
    lastHist.min = Math.min(lastHist.min, state.current.min);
    lastHist.max = Math.max(lastHist.max, state.current.max);
  }

  // Compute 24h stats
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const dayHistory = state.history.filter((h) => h.timestamp >= dayAgo);
  if (dayHistory.length > 0) {
    state.stats.high24h = Math.max(...dayHistory.map((h) => h.max));
    state.stats.low24h = Math.min(...dayHistory.map((h) => h.min));
    state.stats.open24h = dayHistory[0].price;
    const change = state.current.price - state.stats.open24h;
    state.stats.change24h = Number(change.toFixed(4));
    state.stats.changePercent24h = Number(((change / state.stats.open24h) * 100).toFixed(4));
  }

  state.lastUpdate = Date.now();
  return state.current;
}

// ============================================
// SSE broadcast
// ============================================
function broadcast() {
  const payload = JSON.stringify({
    current: state.current,
    sources: state.sources,
    stats: state.stats,
    history: state.history,
    lastUpdate: state.lastUpdate,
    isOffline: state.isOffline,
  });
  for (const client of clients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch (e) {
      clients.delete(client);
    }
  }
}

app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  // Send current state immediately
  const payload = JSON.stringify({
    current: state.current,
    sources: state.sources,
    stats: state.stats,
    history: state.history,
    lastUpdate: state.lastUpdate,
    isOffline: state.isOffline,
  });
  res.write(`data: ${payload}\n\n`);

  const heartbeat = setInterval(() => {
    res.write(`: heartbeat ${Date.now()}\n\n`);
  }, 25_000);

  clients.add(res);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
});

app.get('/api/state', (req, res) => {
  res.json({
    current: state.current,
    sources: state.sources,
    stats: state.stats,
    history: state.history,
    lastUpdate: state.lastUpdate,
    isOffline: state.isOffline,
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    uptime: process.uptime(),
    lastUpdate: state.lastUpdate,
    sources: Object.keys(state.sources).length,
    history: state.history.length,
    clients: clients.size,
  });
});

// ============================================
// Polling loop
// ============================================
const POLL_INTERVAL = Number(process.env.POLL_INTERVAL || 30_000); // 30s
let pollTimer = null;

async function startPolling() {
  await fetchAllPrices();
  broadcast();
  pollTimer = setInterval(async () => {
    try {
      await fetchAllPrices();
      broadcast();
    } catch (e) {
      console.error('Poll error:', e.message);
    }
  }, POLL_INTERVAL);
}

// ============================================
// Start
// ============================================
app.listen(PORT, () => {
  console.log(`USD Tracker running on port ${PORT}`);
  console.log(`Polling ${SOURCES.length} sources every ${POLL_INTERVAL / 1000}s`);
  startPolling();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Shutting down...');
  if (pollTimer) clearInterval(pollTimer);
  process.exit(0);
});
