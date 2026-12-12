// Canned demo: a top diagram and one sub-diagram per box, so the whole
// pull-open move can be tried with no model call.

const chain = (n) => Array.from({ length: n - 1 }, (_, i) => ({ from: `b${i + 1}`, to: `b${i + 2}` }));
const boxes = (labels) => labels.map((label, i) => ({ id: `b${i + 1}`, label }));

export const DEMO = {
  title: 'How an LLM Works',
  boxes: boxes(['Text Input', 'Tokens', 'Embeddings', 'Transformer', 'Next Token']),
  links: [...chain(5), { from: 'b5', to: 'b1' }],
};

// Keyed by box label.
export const DEMO_CHILDREN = {
  'Text Input': {
    title: 'Text Input',
    boxes: boxes(['System Prompt', 'Chat History', 'Your Message', 'Context Window']),
    links: [{ from: 'b1', to: 'b4' }, { from: 'b2', to: 'b4' }, { from: 'b3', to: 'b4' }],
  },
  Tokens: {
    title: 'Tokens',
    boxes: boxes(['Raw Text', 'Tokenizer', 'Subword Pieces', 'Token IDs']),
    links: chain(4),
  },
  Embeddings: {
    title: 'Embeddings',
    boxes: boxes(['Token IDs', 'Lookup Table', 'Meaning Vectors', 'Position Info', 'Model Input']),
    links: [...chain(3), { from: 'b3', to: 'b5' }, { from: 'b4', to: 'b5' }],
  },
  Transformer: {
    title: 'Transformer',
    boxes: boxes(['Input Vectors', 'Self Attention', 'Feed Forward', 'Many Layers', 'Output Scores']),
    links: [...chain(5), { from: 'b4', to: 'b2' }],
  },
  'Next Token': {
    title: 'Next Token',
    boxes: boxes(['Output Scores', 'Probabilities', 'Sampling', 'Chosen Token', 'Append And Repeat']),
    links: chain(5),
  },
};

// W: "How this works", the app explaining itself. Facts only from the build brief, no numbers
// that were never measured.
export const HOW = {
  title: 'How This Works',
  boxes: boxes(['Webcam', 'MediaPipe', 'Gestures', 'Claude Code', 'Diagram']),
  links: chain(5),
};

export const HOW_CHILDREN = {
  Webcam: {
    title: 'Webcam',
    boxes: boxes(['4K Camera', 'Mirrored Picture', 'Tracker Copy']),
    links: chain(3),
  },
  // A live pane instead of a sub-diagram (live.js): his hands as the model sees them.
  MediaPipe: { live: 'hands' },
  Gestures: {
    title: 'Gestures',
    boxes: boxes(['Pinch', 'Grab And Throw', 'Pull Open', 'Clap']),
    links: [{ from: 'b1', to: 'b2' }, { from: 'b1', to: 'b3' }],
  },
  // A live pane: the JSON the model returned for the last typed or spoken diagram.
  'Claude Code': { live: 'json' },
  Diagram: {
    title: 'Diagram',
    boxes: boxes(['Glass Panes', 'Arrows', 'Light Pulses']),
    links: chain(3),
  },
};

export const ARCH_DEMO = {
  pattern: 'stack',
  title: 'TCP/IP Protocol Suite',
  layers: [
    { id: 'l1', label: 'Application', tone: 'blue' },
    { id: 'l2', label: 'Transport', tone: 'green' },
    { id: 'l3', label: 'Internet', tone: 'amber' },
    { id: 'l4', label: 'Network Access', tone: 'coral' },
  ],
  boxes: [
    { id: 'b1', label: 'HTTP', layer: 'l1', role: 'Web pages and APIs', tone: 'blue' },
    { id: 'b2', label: 'DNS', layer: 'l1', role: 'Domain to IP lookup', tone: 'blue' },
    { id: 'b3', label: 'SMTP', layer: 'l1', role: 'Email delivery', tone: 'blue' },
    { id: 'b4', label: 'TCP', layer: 'l2', role: 'Reliable ordered stream', tone: 'green' },
    { id: 'b5', label: 'UDP', layer: 'l2', role: 'Low-latency datagrams', tone: 'green' },
    { id: 'b6', label: 'IP', layer: 'l3', role: 'Packet routing', tone: 'amber' },
    { id: 'b7', label: 'ARP', layer: 'l3', role: 'IP to MAC mapping', tone: 'amber' },
    { id: 'b8', label: 'ICMP', layer: 'l3', role: 'Ping and diagnostics', tone: 'amber' },
    { id: 'b9', label: 'Ethernet', layer: 'l4', role: 'Wired frame delivery', tone: 'coral' },
    { id: 'b10', label: 'Wi-Fi', layer: 'l4', role: 'Wireless link frames', tone: 'coral' },
  ],
  links: [],
};

export const ARCH_DEMO_CHILDREN = {
  TCP: {
    pattern: 'flow',
    title: 'TCP Handshake',
    boxes: boxes(['SYN Sent', 'SYN-ACK Reply', 'ACK Established', 'Data Stream', 'FIN Close']),
    links: [
      { from: 'b1', to: 'b2', label: 'Step 1' },
      { from: 'b2', to: 'b3', label: 'Step 2' },
      { from: 'b3', to: 'b4', label: 'Reliable' },
      { from: 'b4', to: 'b5', label: 'Teardown' },
    ],
  },
};

export const TOPOLOGY_DEMO = {
  pattern: 'topology',
  title: 'Client Server Architecture',
  boxes: [
    { id: 'b1', label: 'Mobile Client', icon: 'mobile', tier: 0, tone: 'blue', role: 'iOS & Android' },
    { id: 'b2', label: 'Web Client', icon: 'desktop', tier: 0, tone: 'blue', role: 'Browser requests' },
    { id: 'b3', label: 'Internet', icon: 'cloud', tier: 1, tone: 'blue', role: 'Public routing' },
    { id: 'b4', label: 'App Server', icon: 'server', tier: 2, tone: 'amber', role: 'Handles business logic' },
    { id: 'b5', label: 'Database', icon: 'database', tier: 3, tone: 'violet', role: 'Stores records' },
  ],
  links: [
    { from: 'b1', to: 'b3', label: 'request', bidirectional: true },
    { from: 'b2', to: 'b3', label: 'HTTPS', bidirectional: true },
    { from: 'b3', to: 'b4', label: 'forward' },
    { from: 'b4', to: 'b3', label: 'response' },
    { from: 'b4', to: 'b5', label: 'query' },
    { from: 'b5', to: 'b4', label: 'data' },
  ],
};

export const ANATOMY_DEMO = {
  pattern: 'anatomy',
  title: 'Proton And Neutron',
  layers: [
    { id: 'l1', label: 'Proton (+1)', tone: 'blue' },
    { id: 'l2', label: 'Neutron (0)', tone: 'violet' },
  ],
  boxes: [
    { id: 'b1', label: 'u', layer: 'l1', role: '+2/3 Up', tone: 'blue', shape: 'circle' },
    { id: 'b2', label: 'u', layer: 'l1', role: '+2/3 Up', tone: 'coral', shape: 'circle' },
    { id: 'b3', label: 'd', layer: 'l1', role: '-1/3 Down', tone: 'green', shape: 'circle' },
    { id: 'b4', label: 'u', layer: 'l2', role: '+2/3 Up', tone: 'blue', shape: 'circle' },
    { id: 'b5', label: 'd', layer: 'l2', role: '-1/3 Down', tone: 'coral', shape: 'circle' },
    { id: 'b6', label: 'd', layer: 'l2', role: '-1/3 Down', tone: 'green', shape: 'circle' },
  ],
  links: [],
};

export const RATIO_DEMO = {
  pattern: 'ratio',
  title: 'Pareto 80/20 Principle',
  layers: [
    { id: 'l1', label: 'Effort', tone: 'blue' },
    { id: 'l2', label: 'Result', tone: 'violet' },
  ],
  boxes: [
    { id: 'b1', label: '80%', layer: 'l1', role: 'Low-impact work', tone: 'blue', shape: 'circle', size: 0.95 },
    { id: 'b2', label: '20%', layer: 'l1', role: 'Vital few', tone: 'amber', shape: 'circle', size: 0.62 },
    { id: 'b3', label: '80%', layer: 'l2', role: 'Most outcomes', tone: 'green', shape: 'circle', size: 0.95 },
    { id: 'b4', label: '20%', layer: 'l2', role: 'Minor gain', tone: 'coral', shape: 'circle', size: 0.62 },
  ],
  links: [
    { from: 'b2', to: 'b3', label: 'drives', curved: true, dashed: true },
    { from: 'b1', to: 'b4', label: 'yields', curved: true, dashed: true },
  ],
};

export const VISUAL_GALLERY = [
  { data: ARCH_DEMO, kids: ARCH_DEMO_CHILDREN },
  { data: TOPOLOGY_DEMO, kids: {} },
  { data: ANATOMY_DEMO, kids: {} },
  { data: RATIO_DEMO, kids: {} },
];
