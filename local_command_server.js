/*
 * Lightweight local command queue server for the extension.
 * Endpoints:
 *   POST /enqueue { id?: string, action: string, ...payload }
 *   GET  /queue          -> current queue
 *   GET  /next           -> pop next command (or { empty: true })
 *   POST /discardNext    -> drop the next item
 *   POST /clear          -> clear the queue
 *   GET  /history        -> executed commands history
 */

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 6060;

app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));

let queue = [];
let history = [];

const SETTINGS_FILE = path.join(__dirname, 'settings.json');
let settings = {
  defaultKeepTab: false,
  defaultCloseDelayMinutes: 0,
  pollIntervalSeconds: 2,
  allowedActions: ['likeMany', 'repostList', 'quoteList', 'replyList'],
  adminToken: ''
};

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      settings = Object.assign(settings, JSON.parse(raw || '{}'));
    } else {
      saveSettings();
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}

loadSettings();

// serve a small admin UI and assets from /public
app.use('/admin', express.static(path.join(__dirname, 'public')));

const QUEUE_FILE = path.join(__dirname, 'queue.json');
const HISTORY_FILE = path.join(__dirname, 'history.json');

function loadQueue() {
  try {
    if (fs.existsSync(QUEUE_FILE)) {
      const raw = fs.readFileSync(QUEUE_FILE, 'utf8');
      queue = JSON.parse(raw || '[]');
    }
  } catch (err) {
    console.error('Failed to load queue:', err);
  }
}

function saveQueue() {
  try {
    fs.writeFileSync(QUEUE_FILE, JSON.stringify(queue, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save queue:', err);
  }
}

function loadHistory() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
      history = JSON.parse(raw || '[]');
    }
  } catch (err) {
    console.error('Failed to load history:', err);
  }
}

function saveHistory() {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save history:', err);
  }
}

loadQueue();
loadHistory();

function requireAdmin(req, res, next) {
  if (!settings.adminToken) return next(); // no token set -> allow
  const header = req.headers['x-admin-token'] || req.query.token || '';
  if (header === settings.adminToken) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

app.post('/enqueue', (req, res) => {
  const payload = req.body || {};
  if (!payload.action) {
    res.status(400).json({ error: 'Missing action' });
    return;
  }
  // enforce allowed actions
  if (settings.allowedActions && !settings.allowedActions.includes(payload.action)) {
    res.status(400).json({ error: 'Action not allowed' });
    return;
  }
  const item = {
    id: payload.id || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ...payload,
  };

  // apply defaults from settings when missing
  if (typeof item.keepTab === 'undefined') item.keepTab = settings.defaultKeepTab;
  if (typeof item.closeDelayMinutes === 'undefined') item.closeDelayMinutes = settings.defaultCloseDelayMinutes;

  queue.push(item);
  saveQueue();
  console.log('Enqueued', item);
  res.json({ ok: true, queued: item, queueLength: queue.length });
});

app.get('/queue', (_req, res) => {
  res.json({ queue, length: queue.length });
});

// get or update settings
app.get('/settings', (_req, res) => {
  res.json({ settings });
});

app.post('/settings', (req, res) => {
  const body = req.body || {};
  // allow partial updates
  settings = Object.assign(settings, body);
  saveSettings();
  console.log('Settings updated', settings);
  res.json({ ok: true, settings });
});

// status endpoint
app.get('/status', (_req, res) => {
  res.json({ queueLength: queue.length, historyLength: history.length, settings });
});

app.get('/next', (_req, res) => {
  if (!queue.length) {
    res.json({ empty: true });
    return;
  }
  const next = queue.shift();
  history.push({ ...next, dequeuedAt: new Date().toISOString() });
  console.log('Dequeued', next);
  saveQueue();
  saveHistory();
  res.json(next);
});

app.post('/discardNext', (_req, res) => {
  if (!queue.length) {
    res.json({ ok: true, discarded: null, queueLength: 0 });
    return;
  }
  const discarded = queue.shift();
  console.log('Discarded next', discarded);
  history.push({ ...discarded, discardedAt: new Date().toISOString() });
  saveQueue();
  saveHistory();
  res.json({ ok: true, discarded, queueLength: queue.length });
});

app.post('/clear', (_req, res) => {
  queue = [];
  console.log('Queue cleared');
  saveQueue();
  res.json({ ok: true, queueLength: 0 });
});

app.get('/history', (_req, res) => {
  res.json({ history, length: history.length });
});

// delete specific queue item (admin)
app.post('/queue/discard', requireAdmin, (req, res) => {
  const id = (req.body && req.body.id) || req.query.id;
  if (!id) return res.status(400).json({ error: 'Missing id' });
  const idx = queue.findIndex(q => q.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const [removed] = queue.splice(idx, 1);
  history.push({ ...removed, discardedAt: new Date().toISOString() });
  saveQueue();
  saveHistory();
  res.json({ ok: true, removed, queueLength: queue.length });
});

app.post('/history/clear', requireAdmin, (_req, res) => {
  history = [];
  saveHistory();
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Local command server listening on http://127.0.0.1:${PORT}`);
});
