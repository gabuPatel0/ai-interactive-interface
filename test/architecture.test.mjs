import test from 'node:test';
import assert from 'node:assert/strict';

import { validate, promptFor, parseLoose, buildSystemPrompt, reasoningForCall } from '../server.mjs';
import { createDiagram } from '../public/diagram.js';
import { ARCH_DEMO, ARCH_DEMO_CHILDREN, VISUAL_GALLERY } from '../public/demo.js';

test('validate accepts classic flowchart JSON without layers', () => {
  const flow = {
    title: 'How Coffee Brews',
    boxes: [
      { id: 'b1', label: 'Grind Beans' },
      { id: 'b2', label: 'Heat Water' },
      { id: 'b3', label: 'Pour Over' },
      { id: 'b4', label: 'Serve Cup' },
    ],
    links: [
      { from: 'b1', to: 'b3' },
      { from: 'b2', to: 'b3' },
      { from: 'b3', to: 'b4' },
    ],
  };
  assert.equal(validate(flow), null);
});

test('validate accepts stack pattern (TCP/IP) with colored bands and 0 links', () => {
  const tcpip = {
    pattern: 'stack',
    title: 'TCP/IP Layers',
    layers: [
      { id: 'l1', label: 'Application', tone: 'blue' },
      { id: 'l2', label: 'Transport', tone: 'green' },
      { id: 'l3', label: 'Internet', tone: 'amber' },
      { id: 'l4', label: 'Network Access', tone: 'coral' },
    ],
    boxes: [
      { id: 'b1', label: 'HTTP', layer: 'l1', role: 'Web pages' },
      { id: 'b2', label: 'DNS', layer: 'l1', role: 'Name lookup' },
      { id: 'b3', label: 'TCP', layer: 'l2', role: 'Reliable stream' },
      { id: 'b4', label: 'UDP', layer: 'l2', role: 'Fast packets' },
      { id: 'b5', label: 'IP', layer: 'l3', role: 'Packet routing' },
      { id: 'b6', label: 'ARP', layer: 'l3', role: 'MAC lookup' },
      { id: 'b7', label: 'Ethernet', layer: 'l4', role: 'Wired frames' },
    ],
    links: [],
  };
  assert.equal(validate(tcpip), null);
});

test('validate accepts topology, anatomy, and ratio patterns with icons, shapes, sizes, and curved/bidirectional links', () => {
  const topo = {
    pattern: 'topology',
    title: 'Client Server Architecture',
    boxes: [
      { id: 'b1', label: 'Mobile Client', icon: 'mobile', tier: 0, tone: 'blue' },
      { id: 'b2', label: 'Internet', icon: 'cloud', tier: 1, tone: 'blue' },
      { id: 'b3', label: 'Server', icon: 'server', tier: 2, tone: 'amber' },
      { id: 'b4', label: 'Database', icon: 'database', tier: 3, tone: 'violet' },
    ],
    links: [
      { from: 'b1', to: 'b2', label: 'request', bidirectional: true },
      { from: 'b2', to: 'b3', label: 'forward', curved: true },
      { from: 'b3', to: 'b2', label: 'response', curved: true },
      { from: 'b3', to: 'b4', label: 'query', dashed: false },
    ],
  };
  assert.equal(validate(topo), null);

  const anatomy = {
    pattern: 'anatomy',
    title: 'Proton And Neutron',
    layers: [
      { id: 'l1', label: 'Proton', tone: 'blue' },
      { id: 'l2', label: 'Neutron', tone: 'violet' },
    ],
    boxes: [
      { id: 'b1', label: 'u', layer: 'l1', role: 'Up quark', tone: 'blue', shape: 'circle' },
      { id: 'b2', label: 'u', layer: 'l1', role: 'Up quark', tone: 'coral', shape: 'circle' },
      { id: 'b3', label: 'd', layer: 'l1', role: 'Down quark', tone: 'green', shape: 'circle' },
      { id: 'b4', label: 'u', layer: 'l2', role: 'Up quark', tone: 'blue', shape: 'circle' },
      { id: 'b5', label: 'd', layer: 'l2', role: 'Down quark', tone: 'coral', shape: 'circle' },
      { id: 'b6', label: 'd', layer: 'l2', role: 'Down quark', tone: 'green', shape: 'circle' },
    ],
    links: [],
  };
  assert.equal(validate(anatomy), null);

  const ratio = {
    pattern: 'ratio',
    title: 'Pareto 80/20 Principle',
    layers: [
      { id: 'l1', label: 'Effort', tone: 'blue' },
      { id: 'l2', label: 'Result', tone: 'violet' },
    ],
    boxes: [
      { id: 'b1', label: '80%', layer: 'l1', role: 'Most inputs', tone: 'blue', shape: 'circle', size: 0.95 },
      { id: 'b2', label: '20%', layer: 'l1', role: 'Vital few', tone: 'amber', shape: 'circle', size: 0.45 },
      { id: 'b3', label: '80%', layer: 'l2', role: 'Most outcomes', tone: 'green', shape: 'circle', size: 0.95 },
      { id: 'b4', label: '20%', layer: 'l2', role: 'Minor gain', tone: 'coral', shape: 'circle', size: 0.45 },
    ],
    links: [
      { from: 'b2', to: 'b3', label: 'drives', curved: true, dashed: true },
    ],
  };
  assert.equal(validate(ratio), null);
});

test('validate rejects invalid tone or unknown layer', () => {
  const bad = {
    pattern: 'stack',
    title: 'Broken Stack',
    layers: [{ id: 'l1', label: 'App', tone: 'neon-pink' }],
    boxes: [
      { id: 'b1', label: 'HTTP', layer: 'l1' },
      { id: 'b2', label: 'DNS', layer: 'l99' },
      { id: 'b3', label: 'TCP', layer: 'l1' },
      { id: 'b4', label: 'UDP', layer: 'l1' },
    ],
    links: [],
  };
  assert.ok(validate(bad) !== null);
});

test('promptFor includes multi-pattern instructions when mode is auto', () => {
  const p = promptFor('TCP/IP protocol suite', [], 'auto');
  assert.match(p, /stack|topology|anatomy|ratio|flow/i);
});

test('createDiagram lays out stack rows top-to-bottom and chips left-to-right', () => {
  const d = createDiagram({
    pattern: 'stack',
    title: 'TCP/IP',
    layers: [
      { id: 'l1', label: 'Application', tone: 'blue' },
      { id: 'l2', label: 'Transport', tone: 'green' },
    ],
    boxes: [
      { id: 'b1', label: 'HTTP', layer: 'l1' },
      { id: 'b2', label: 'DNS', layer: 'l1' },
      { id: 'b3', label: 'TCP', layer: 'l2' },
      { id: 'b4', label: 'UDP', layer: 'l2' },
    ],
    links: [],
  }, 100);
  assert.equal(d.pattern, 'stack');
  assert.equal(d.groups.length, 2);
  assert.ok(d.groups[0].cy < d.groups[1].cy);
  assert.ok(d.boxes[0].x < d.boxes[1].x);
  assert.equal(d.boxes[0].y, d.boxes[1].y);
});

test('createDiagram lays out anatomy circles side-by-side with circular group containers', () => {
  const d = createDiagram({
    pattern: 'anatomy',
    title: 'Proton And Neutron',
    layers: [
      { id: 'l1', label: 'Proton', tone: 'blue' },
      { id: 'l2', label: 'Neutron', tone: 'violet' },
    ],
    boxes: [
      { id: 'b1', label: 'u', layer: 'l1', shape: 'circle', tone: 'blue' },
      { id: 'b2', label: 'u', layer: 'l1', shape: 'circle', tone: 'coral' },
      { id: 'b3', label: 'd', layer: 'l1', shape: 'circle', tone: 'green' },
      { id: 'b4', label: 'u', layer: 'l2', shape: 'circle', tone: 'blue' },
      { id: 'b5', label: 'd', layer: 'l2', shape: 'circle', tone: 'coral' },
      { id: 'b6', label: 'd', layer: 'l2', shape: 'circle', tone: 'green' },
    ],
    links: [],
  }, 100);
  assert.equal(d.pattern, 'anatomy');
  assert.equal(d.groups[0].shape, 'circle');
  assert.ok(d.groups[0].cx < d.groups[1].cx);
  assert.equal(d.boxes[0].shape, 'circle');
});

test('createDiagram preserves topology icons, tiers, and curved/bidirectional link flags', () => {
  const d = createDiagram({
    pattern: 'topology',
    title: 'Client Server',
    boxes: [
      { id: 'b1', label: 'Client', icon: 'mobile', tier: 0 },
      { id: 'b2', label: 'Cloud', icon: 'cloud', tier: 1 },
      { id: 'b3', label: 'Server', icon: 'server', tier: 2 },
      { id: 'b4', label: 'DB', icon: 'database', tier: 3 },
    ],
    links: [
      { from: 'b1', to: 'b2', label: 'HTTPS', bidirectional: true },
      { from: 'b2', to: 'b3', label: 'forward', curved: true },
      { from: 'b3', to: 'b4', label: 'SQL', dashed: true },
    ],
  }, 100);
  assert.equal(d.pattern, 'topology');
  assert.ok(d.boxes[0].x < d.boxes[1].x && d.boxes[1].x < d.boxes[2].x && d.boxes[2].x < d.boxes[3].x);
  assert.equal(d.boxes[0].icon, 'mobile');
  assert.equal(d.links[0].bidirectional, true);
  assert.equal(d.links[1].curved, true);
  assert.equal(d.links[2].dashed, true);
});

test('ARCH_DEMO and its child sub-architectures pass validate and createDiagram', () => {
  assert.equal(validate(ARCH_DEMO), null);
  const root = createDiagram(ARCH_DEMO, 0);
  assert.equal(root.kind, 'architecture');
  for (const child of Object.values(ARCH_DEMO_CHILDREN)) {
    assert.equal(validate(child), null);
    createDiagram(child, 0);
  }
});

test('all VISUAL_GALLERY patterns pass validate and createDiagram', () => {
  assert.equal(VISUAL_GALLERY.length, 4);
  for (const item of VISUAL_GALLERY) {
    assert.equal(validate(item.data), null);
    const d = createDiagram(item.data, 0);
    assert.ok(['stack', 'topology', 'anatomy', 'ratio'].includes(d.pattern));
  }
});

test('parseLoose normalizes string layers and label-referenced boxes', () => {
  const raw = JSON.stringify({
    pattern: 'stack',
    title: 'Normalized Stack',
    layers: ['Frontend', 'Backend'],
    boxes: [
      { id: 'b1', label: 'Browser', layer: 'Frontend' },
      { id: 'b2', label: 'Mobile', layer: 'Frontend' },
      { id: 'b3', label: 'API', layer: 'Backend' },
      { id: 'b4', label: 'DB', layer: 'Backend' },
    ],
  });
  const parsed = parseLoose(raw);
  assert.equal(validate(parsed), null);
  assert.equal(parsed.layers[0].id, 'l1');
  assert.equal(parsed.boxes[0].layer, 'l1');
});

test('buildSystemPrompt injects visual grammar distilled from diagram-design skill', () => {
  const sys = buildSystemPrompt('auto');
  assert.match(sys, /deletion|distinct idea/i);
  assert.match(sys, /density|9 nodes|overview/i);
  assert.match(sys, /coral|focal/i);
});

test('reasoningForCall uses medium for root question and low for prefetches', () => {
  assert.equal(reasoningForCall(true, []), 'medium');
  assert.equal(reasoningForCall(false, ['HTTP']), 'low');
  assert.equal(reasoningForCall(true, ['HTTP']), 'low');
});
