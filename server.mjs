// Local server for the gesture presenter: serves the page and turns a spoken
// topic into diagram JSON by calling the Groq Chat Completions API.
// Start it with ./go on Mac and Linux, or with "node server.mjs" on Windows.
// Needs Node 18 or newer (built-in fetch). No npm install: only Node's own modules are used.

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 4817;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const CALL_TIMEOUT_MS = 35000;
const DIAGRAM_SKILL_PATH = path.join(ROOT, '.agents', 'skills', 'diagram-design', 'SKILL.md');

/** Extracts Philosophy & Anti-pattern visual grammar rules from the installed diagram-design skill. */
let cachedSkillGrammar = null;
function loadSkillGrammar() {
  if (cachedSkillGrammar !== null) return cachedSkillGrammar;
  try {
    const md = readFileSync(DIAGRAM_SKILL_PATH, 'utf8');
    const sec = (heading) => {
      const i = md.indexOf(heading);
      if (i < 0) return '';
      const rest = md.slice(i + heading.length);
      const next = rest.search(/\r?\n---\r?\n/);
      return (next >= 0 ? rest.slice(0, next) : rest).trim();
    };
    const philosophy = sec('## 1. Philosophy');
    const anti = sec('## 4. Universal Anti-patterns')
      .split(/\r?\n/)
      .filter((l) => l.startsWith('|') && !l.startsWith('|---') && !l.startsWith('| Anti-pattern'))
      .slice(0, 6)
      .join('\n');
    cachedSkillGrammar = [
      'Visual Grammar (from diagram-design skill):',
      philosophy,
      anti ? `Avoid these visual anti-patterns:\n${anti}` : '',
    ].filter(Boolean).join('\n');
  } catch {
    cachedSkillGrammar = '';
  }
  return cachedSkillGrammar;
}

/** Root question gets medium reasoning for stronger pattern/label choices; background prefetches stay low. */
export function reasoningForCall(priority, path) {
  if (priority && (!Array.isArray(path) || path.length === 0)) {
    return (process.env.GROQ_ROOT_REASONING || 'medium').trim();
  }
  return 'low';
}

export function buildSystemPrompt(mode = 'auto') {
  const base = mode === 'auto' ? AUTO_SYSTEM_PROMPT : (mode === 'architecture' ? ARCH_SYSTEM_PROMPT : SYSTEM_PROMPT);
  const grammar = mode === 'flowchart' ? '' : loadSkillGrammar();
  return grammar ? `${base}\n\n${grammar}` : base;
}

const NOT_FOUND = 'GROQ_API_KEY not set. Add GROQ_API_KEY to .env or your environment to ask your own questions.';

/** Loads key=value pairs from a local .env file without overriding existing env vars. */
async function loadDotEnv(file) {
  let raw;
  try { raw = await readFile(file, 'utf8'); } catch { return; }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

function getGroqModel() {
  return (process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim();
}

/** Turns a Groq HTTP failure into one line a user can act on. */
function friendlyError(status, bodyText) {
  let msg = '';
  try { msg = JSON.parse(bodyText)?.error?.message || ''; } catch {}
  if (status === 401 || status === 403) {
    return 'Groq API key is invalid or unauthorized. Check GROQ_API_KEY, then ask again.';
  }
  if (status === 429) {
    return 'Groq rate limit reached. Wait a moment and ask again.';
  }
  const detail = (msg || bodyText || `HTTP ${status}`).trim().split('\n')[0].slice(0, 160);
  return `Groq API could not answer: ${detail}`;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

const SYSTEM_PROMPT = `You turn a spoken topic into a small flow diagram for a video explainer.
Output ONLY one JSON object. No prose, no code fences.
Shape: {"title": string, "boxes": [{"id": "b1", "label": string}], "links": [{"from": "b1", "to": "b2"}]}
Rules:
- title: at most 5 words.
- 4 to 7 boxes, listed in the order the process flows. ids are b1, b2, b3 and so on.
- Every label is 1, 2 or 3 words. NEVER 4 or more words. Plain words a viewer knows, Title Case.
  Good: "Compressor", "Token Splitting", "Next Token Guess". Bad: "Hot Refrigerant Releases Heat".
- 3 to 8 links, each from and to an existing id, no link from a box to itself.
- Prefer a simple chain, plus at most two extra links where they really help.`;

const PATTERNS = new Set(['flow', 'stack', 'topology', 'anatomy', 'ratio']);
const TONES = new Set(['blue', 'green', 'amber', 'coral', 'violet']);
const SHAPES = new Set(['rect', 'circle']);
const ICONS = new Set(['browser', 'mobile', 'desktop', 'cloud', 'server', 'database', 'cpu', 'shield', 'queue', 'cache', 'globe', 'layers', 'lock', 'bolt', 'box']);

const AUTO_SYSTEM_PROMPT = `You turn a spoken topic into the single clearest visual diagram for intuitive learning.
Output ONLY one JSON object. No prose, no code fences.
Shape: {"pattern": "stack"|"topology"|"anatomy"|"ratio"|"flow", "title": string, "layers"?: [{"id": "l1", "label": string, "tone"?: "blue"|"green"|"amber"|"coral"|"violet"}], "boxes": [{"id": "b1", "label": string, "layer"?: "l1", "tier"?: 0, "icon"?: string, "tone"?: string, "shape"?: "rect"|"circle", "size"?: number, "role"?: string}], "links": [{"from": "b1", "to": "b2", "label"?: string, "bidirectional"?: boolean, "curved"?: boolean, "dashed"?: boolean}]}

Pick the BEST "pattern" for the topic:
1. "stack": layered protocols or tiers (TCP/IP, OSI, memory, tech stack). Use 2 to 5 "layers" (objects with id, label, tone), 4 to 12 "boxes" inside those layers (max 4 per layer), "links": [].
2. "topology": networked systems or pipelines (Client-Server-DB, CDN, microservices). Use 4 to 9 "boxes" with "icon" (browser|mobile|desktop|cloud|server|database|cpu|shield|queue|cache|globe|layers|lock|bolt|box), "tier" (0..3 left-to-right), optional "tone", and 2 to 14 "links" with short 1-2 word "label" and optional "bidirectional": true or "curved": true.
3. "anatomy": structure/composition comparison (Proton vs Neutron, Atom, Cell, Docker vs VM). Use 1 to 3 "layers" (outer container objects with id, label, tone), 3 to 10 "boxes" inside with "shape": "circle", short 1-2 word "label", "role", and "tone", "links": [].
4. "ratio": proportional tradeoff or 80/20 contrast (Pareto, CAP theorem, risk vs reward). Use 2 "layers" (objects with id, label, tone), 2 to 6 "boxes" with "shape": "circle", "size" (0.55 to 1.0), "tone", and 1 to 6 "links" with "curved": true, "dashed": true, short "label".
5. "flow": step-by-step process or how something works. 4 to 7 "boxes" and 3 to 8 "links".

Rules for ALL patterns:
- title: at most 5 words.
- Every box label: 1 to 3 words (NEVER 4+), Title Case or crisp symbol (like "u", "80%", "HTTP").
- Optional box "role": 2 to 4 words shown as subtitle/detail.
- Every layer MUST be an object {"id":"l1","label":"..."} (never a plain string), label 1 to 3 words.
- Never crowd the screen: show major parts; users zoom in to see smaller details.`;

const ARCH_SYSTEM_PROMPT = `You turn a spoken topic into a rich visual architecture diagram for interactive learning.
Output ONLY one JSON object. No prose, no code fences.
Choose the clearest "pattern": "stack" (horizontal colored layers + protocol/part chips), "topology" (iconic nodes + labeled/bidirectional arrows), or "anatomy" (nested circular parts).
Shape: {"pattern": "stack"|"topology"|"anatomy", "title": string, "layers"?: [{"id": "l1", "label": string, "tone"?: "blue"|"green"|"amber"|"coral"|"violet"}], "boxes": [{"id": "b1", "label": string, "layer"?: "l1", "tier"?: 0, "icon"?: string, "tone"?: string, "shape"?: "rect"|"circle", "role"?: string}], "links": [{"from": "b1", "to": "b2", "label"?: string, "bidirectional"?: boolean, "curved"?: boolean, "dashed"?: boolean}]}
Rules:
- title: at most 5 words.
- Keep top level high-signal (4 to 12 boxes total, max 4 per layer). Every box label is 1 to 3 words; optional role is 2 to 5 words.
- Valid tones: blue, green, amber, coral, violet.
- Valid icons: browser, mobile, desktop, cloud, server, database, cpu, shield, queue, cache, globe, layers, lock, bolt, box.`;

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

/** Checks the model output at the system boundary. Returns an error string or null. */
export function validate(d) {
  if (!d || typeof d !== 'object') return 'not an object';
  if (typeof d.title !== 'string' || !d.title.trim()) return 'missing title';
  if (d.pattern !== undefined && !PATTERNS.has(d.pattern)) return `unknown pattern "${d.pattern}"`;
  const pat = d.pattern || (d.kind === 'architecture' || Array.isArray(d.layers) ? 'architecture' : 'flow');
  const hasLayers = Array.isArray(d.layers) && d.layers.length > 0;
  const needsLayers = pat === 'stack' || pat === 'anatomy' || pat === 'ratio' || d.kind === 'architecture';
  if (needsLayers && !hasLayers) return `${pat} needs layers`;

  const layerIds = new Set();
  if (hasLayers) {
    if (d.layers.length < 1 || d.layers.length > 5) return 'layers must be 1 to 5';
    for (const ly of d.layers) {
      if (!ly || typeof ly.id !== 'string' || typeof ly.label !== 'string') return 'layer without id or label';
      const lw = wordCount(ly.label);
      if (lw < 1 || lw > 3) return `layer label "${ly.label}" is not 1 to 3 words`;
      if (ly.label.length > 28) return `layer label "${ly.label}" is too long`;
      if (ly.tone !== undefined && !TONES.has(ly.tone)) return `unknown tone "${ly.tone}"`;
      if (layerIds.has(ly.id)) return `duplicate layer id ${ly.id}`;
      layerIds.add(ly.id);
    }
  }

  const maxBoxes = pat === 'stack' ? 14 : (pat === 'flow' ? 7 : 10);
  const minBoxes = pat === 'ratio' || pat === 'anatomy' ? 2 : 4;
  if (!Array.isArray(d.boxes) || d.boxes.length < minBoxes || d.boxes.length > maxBoxes) {
    return `need ${minBoxes} to ${maxBoxes} boxes`;
  }
  const ids = new Set();
  for (const b of d.boxes) {
    if (!b || typeof b.id !== 'string' || typeof b.label !== 'string') return 'box without id or label';
    const words = wordCount(b.label);
    if (words < 1 || words > 3) return `label "${b.label}" is not 1 to 3 words`;
    if (b.label.length > 32) return `label "${b.label}" is too long`;
    if (hasLayers && b.layer !== undefined && !layerIds.has(b.layer)) return `box "${b.label}" references unknown layer`;
    if (needsLayers && (typeof b.layer !== 'string' || !layerIds.has(b.layer))) return `box "${b.label}" references unknown layer`;
    if (b.role !== undefined && (typeof b.role !== 'string' || wordCount(b.role) < 1 || wordCount(b.role) > 6 || b.role.length > 44)) {
      return `role for "${b.label}" must be 1 to 6 words`;
    }
    if (b.tone !== undefined && !TONES.has(b.tone)) return `unknown tone "${b.tone}"`;
    if (b.shape !== undefined && !SHAPES.has(b.shape)) return `unknown shape "${b.shape}"`;
    if (b.icon !== undefined && !ICONS.has(b.icon)) return `unknown icon "${b.icon}"`;
    if (b.size !== undefined && (typeof b.size !== 'number' || b.size < 0.2 || b.size > 1.2)) return `invalid size on "${b.label}"`;
    if (ids.has(b.id)) return `duplicate id ${b.id}`;
    ids.add(b.id);
  }

  const minLinks = pat === 'stack' || pat === 'anatomy' || pat === 'ratio' ? 0 : 1;
  const maxLinks = pat === 'flow' ? 12 : 14;
  if (!Array.isArray(d.links) || d.links.length < minLinks || d.links.length > maxLinks) {
    return `need ${minLinks} to ${maxLinks} links`;
  }
  for (const l of d.links) {
    if (!l || !ids.has(l.from) || !ids.has(l.to)) return 'link to an unknown box';
    if (l.from === l.to) return 'self link';
    if (l.label !== undefined && (typeof l.label !== 'string' || wordCount(l.label) > 3 || l.label.length > 24)) {
      return `link label "${l.label}" is too long`;
    }
  }
  return null;
}

/** Normalizes minor LLM schema quirks (e.g. string layers or label references) before validate(). */
function normalizeDiagram(d) {
  if (!d || typeof d !== 'object') return d;
  if (Array.isArray(d.layers)) {
    const labelToId = new Map();
    d.layers = d.layers.map((ly, i) => {
      if (typeof ly === 'string') {
        const id = `l${i + 1}`;
        labelToId.set(ly.toLowerCase(), id);
        return { id, label: ly };
      }
      if (ly && typeof ly === 'object' && typeof ly.label === 'string') {
        const id = typeof ly.id === 'string' && ly.id ? ly.id : `l${i + 1}`;
        labelToId.set(ly.label.toLowerCase(), id);
        return { ...ly, id };
      }
      return ly;
    });
    if (Array.isArray(d.boxes)) {
      d.boxes = d.boxes.map((b) => {
        if (!b || typeof b !== 'object' || typeof b.layer !== 'string') return b;
        const mapped = labelToId.get(b.layer.toLowerCase());
        return mapped ? { ...b, layer: mapped } : b;
      });
    }
  }
  if (!Array.isArray(d.links)) d.links = [];
  return d;
}

/** Strips anything around the outermost JSON object and parses it. */
export function parseLoose(text) {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON object in model output');
  return normalizeDiagram(JSON.parse(text.slice(a, b + 1)));
}

/** Calls Groq Chat Completions API and returns the raw assistant text. */
async function runGroq(userPrompt, systemPrompt = SYSTEM_PROMPT, reasoningEffort = 'low') {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) throw new Error(NOT_FOUND);
  const model = getGroqModel();
  const payload = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.2,
  };
  if (model.startsWith('openai/gpt-oss-')) payload.reasoning_effort = reasoningEffort;

  let res;
  try {
    res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') {
      throw new Error('Groq API took too long to answer. Try again.');
    }
    throw new Error(`Groq API could not be reached: ${e.message}`);
  }

  const text = await res.text();
  if (!res.ok) throw new Error(friendlyError(res.status, text));
  const data = JSON.parse(text);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Groq API returned an empty response');
  }
  return content;
}

/** Prompt for a top-level topic, or for one box inside it when path is given. */
export function promptFor(topic, path, mode = 'auto') {
  const hint = mode === 'auto'
    ? '\nChoose the clearest visual pattern (stack | topology | anatomy | ratio | flow) and return valid JSON.'
    : (mode === 'architecture'
      ? '\nReturn an architecture JSON using pattern "stack", "topology", or "anatomy" with layers/icons/roles.'
      : '');
  if (!path.length) return `Topic: ${topic}${hint}`;
  const label = path[path.length - 1];
  return `Topic: ${label}\nContext: this is one part of a bigger visual about "${topic}" (path: ${[topic, ...path].join(' > ')}).\n` +
    `Make a visual diagram that zooms into "${label}": its own inner parts, protocols, or mechanics, in that context. Do not repeat the parent diagram.${hint}`;
}

/** Topic (and optional path) to validated diagram. One retry with the problem named, since small models sometimes overrun the word limit. */
async function makeDiagram(topic, path, mode = 'auto', reasoningEffort = 'low') {
  const sys = buildSystemPrompt(mode);
  const base = promptFor(topic, path, mode);
  let prompt = base;
  let problem = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await runGroq(prompt, sys, reasoningEffort);
    let d;
    try { d = parseLoose(raw); problem = validate(d); } catch (e) { problem = e.message; }
    if (!problem) return { diagram: d, attempts: attempt + 1 };
    prompt = `${base}\nYour previous answer was rejected: ${problem}. Fix it and follow every rule.`;
  }
  throw new Error(`model returned a bad diagram: ${problem}`);
}

// Background prefetches run at most MAX_PARALLEL at a time. A request the presenter
// is waiting for (priority) starts at once, and pulls its key out of the queue if
// a prefetch for it was still waiting there.
const MAX_PARALLEL = 2;
const cache = new Map();   // key -> promise of { diagram, ms, attempts }
const queue = [];          // jobs not started yet: { key, run }
let running = 0;

function pump() {
  while (running < MAX_PARALLEL && queue.length) queue.shift().run();
}

// A root topic the presenter asks again must really call the model again (an instant
// answer with a 0 s timer looks fake on camera), and its old sub-diagrams belong to the
// old answer. So a fresh root ask drops every cached entry of that topic, and fails any
// of its prefetches still waiting in the queue. A root call still running is reused.
function forgetTopic(topic, mode = 'flowchart') {
  const t = topic.toLowerCase();
  const ofTopic = (key) => { const p = JSON.parse(key); return p[0] === mode && p[1] === t; };
  for (const key of [...cache.keys()]) if (ofTopic(key)) cache.delete(key);
  for (let i = queue.length - 1; i >= 0; i--) {
    if (ofTopic(queue[i].key)) queue.splice(i, 1)[0].reject(new Error('replaced by a new answer'));
  }
}

function getDiagram(topic, path, priority, fresh, mode = 'flowchart') {
  const key = JSON.stringify([mode, topic.toLowerCase(), ...path]);
  if (fresh && !path.length && !(cache.has(key) && cache.get(key).pending)) forgetTopic(topic, mode);
  const queued = queue.findIndex((j) => j.key === key);
  if (queued >= 0 && priority) queue.splice(queued, 1)[0].run();
  if (cache.has(key)) return cache.get(key);
  let run, fail;
  const promise = new Promise((resolve, reject) => {
    fail = reject;
    run = () => {
      running++;
      const t0 = performance.now();
      makeDiagram(topic, path, mode, reasoningForCall(priority, path))
        .then((r) => {
          r.ms = Math.round(performance.now() - t0);
          console.log(`${priority ? 'diagram' : 'prefetch'} ${key} ${r.ms} ms, ${r.attempts} attempt(s)`);
          promise.pending = false;
          resolve(r);
        })
        .catch((e) => {
          promise.pending = false;
          // A failure is not cached, so a later request tries again. Only this call's own
          // entry: a fresh root ask may have replaced it with a newer call meanwhile.
          if (cache.get(key) === promise) cache.delete(key);
          console.log(`failed ${key}: ${e.message}`);
          reject(e);
        })
        .finally(() => { running--; pump(); });
    };
  });
  promise.pending = true;
  cache.set(key, promise);
  if (priority) run();
  else { queue.push({ key, run, reject: fail }); pump(); }
  return promise;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function handleDiagram(req, res) {
  let body = '';
  for await (const c of req) {
    body += c;
    if (body.length > 4000) return sendJson(res, 413, { error: 'request too large' });
  }
  let topic, path, prefetch, fresh, mode;
  try {
    const j = JSON.parse(body);
    topic = String(j.topic || '').trim();
    path = Array.isArray(j.path) ? j.path.map((p) => String(p).trim()).filter(Boolean) : [];
    prefetch = j.prefetch === true;
    fresh = j.fresh === true;
    mode = j.mode === 'architecture' ? 'architecture' : (j.mode === 'flowchart' ? 'flowchart' : 'auto');
  } catch { return sendJson(res, 400, { error: 'bad request JSON' }); }
  if (!topic || topic.length > 300) return sendJson(res, 400, { error: 'topic must be 1 to 300 characters' });
  if (path.length > 6 || path.some((p) => p.length > 40)) return sendJson(res, 400, { error: 'path too deep or too long' });
  const t0 = performance.now();
  try {
    const r = await getDiagram(topic, path, !prefetch, fresh, mode);
    sendJson(res, 200, { diagram: r.diagram, ms: r.ms, attempts: r.attempts, waitedMs: Math.round(performance.now() - t0) });
  } catch (e) {
    sendJson(res, 502, { error: e.message });
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/public/index.html';
  const file = path.normalize(path.join(ROOT, p));
  // Only the page and the vendored MediaPipe files are served.
  const allowed = [path.join(ROOT, 'public') + path.sep, path.join(ROOT, 'vendor') + path.sep];
  if (!allowed.some((dir) => file.startsWith(dir))) { res.writeHead(404); return res.end(); }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await loadDotEnv(path.join(ROOT, '.env'));

  const server = http.createServer((req, res) => {
    if (req.url === '/api/ping') return sendJson(res, 200, { app: 'gesture-presenter', pid: process.pid });
    if (req.url === '/api/diagram' && req.method === 'POST') return handleDiagram(req, res);
    if (req.method === 'GET') return serveStatic(req, res);
    res.writeHead(405);
    res.end();
  });
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Close the other copy of the app, or start with another PORT.` : e.message);
    process.exit(1);
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`AI interactive interface is running. Open http://localhost:${PORT} in Chrome.`);
    if (!(process.env.GROQ_API_KEY || '').trim()) console.log(`${NOT_FOUND} Music mode and the built in diagrams work without it.`);
    else console.log(`Using Groq model: ${getGroqModel()}`);
  });
}
