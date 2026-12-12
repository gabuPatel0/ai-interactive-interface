# Implementation Log

Log of all changes made on top of the original `ai-interactive-interface` repository so it runs on Windows with cloud LLM inference (Groq) and supports multi-pattern interactive visual learning.

---

## 1. Groq Cloud API Backend & Windows Setup
- **[server.mjs](server.mjs)**:
  - Replaced local `claude` CLI spawning (`findClaude`, `runClaude`, temp `system-prompt.txt`) with direct `fetch()` calls (`runGroq`) to Groq Chat Completions (`https://api.groq.com/openai/v1/chat/completions`) using Node's built-in `fetch` (zero `npm install` needed).
  - Default model: `openai/gpt-oss-20b` (`reasoning_effort: "low"`, `response_format: { type: "json_object" }`), overridable via `GROQ_MODEL`.
  - Added `loadDotEnv()` to load local `.env` variables at startup without overriding terminal environment variables.
  - Guarded server startup behind `isMain` so pure validation/prompt functions can be imported and tested directly with `node --test`.
- **[.env.example](.env.example)**:
  - Added template for `GROQ_API_KEY` and optional `GROQ_MODEL`.

## 2. Pinch Cursor Stacking Fix
- **[public/style.css](public/style.css)**, **[public/glass.css](public/glass.css)**:
  - Set explicit z-index hierarchy across all stage layers so the pinch cursor (`#glassCursors`, `z-index: 40`), hold rings (`#holdRings`, `z-index: 41`), and explain tags (`#tags`, `z-index: 42`) always render above frosted layer groups (`#glassUnder`, `z-index: 1`), canvas arrows (`#fx`, `z-index: 3`), component panes (`#glass`, `z-index: 5`), and live panes (`#live`, `z-index: 6`).

## 3. Full-Screen Architecture Mode & Multi-Pattern Visual Grammar (Option 1)
Instead of forcing every concept into one generic box layout, the renderer now supports **5 distinct visual patterns** while preserving drag, throw, step-by-step reveal (`R`), and two-hand pull-open drill-down:

1. **`stack`** (Horizontal Layered Matrix — e.g., TCP/IP Protocol Suite):
   - Color-coded horizontal layer bands with left header labels and interactive protocol/part chips.
2. **`topology`** (Iconic System Graph — e.g., Client–Server–Database):
   - Left-to-right tiers with crisp built-in SVG icons (`public/icons.js`), labeled arrows, automatic arc separation for bidirectional/parallel paths, and dashed/double-headed link options.
3. **`anatomy`** (Circular Containment — e.g., Proton & Neutron):
   - Side-by-side circular frosted containers holding color-coded circular sub-components.
4. **`ratio`** (Proportional Comparison — e.g., Pareto 80/20 Principle):
   - Scaled circular nodes inside comparative containers linked by dashed curved connectors.
5. **`flow`** (Classic U-Loop Flowchart):
   - Preserves the original process/step-by-step diagram behavior.

### Modified & Added Files
- **[public/icons.js](public/icons.js)**: Built-in uniform-stroke SVG icon set (`browser`, `mobile`, `desktop`, `cloud`, `server`, `database`, `cpu`, `shield`, `queue`, `cache`, `globe`, `layers`, `lock`, `bolt`, `box`) for both DOM Glass panes and 2D Canvas.
- **[server.mjs](server.mjs)**: Added `AUTO_SYSTEM_PROMPT` (`mode: "auto"` default) and `ARCH_SYSTEM_PROMPT` (`mode: "architecture"`), plus `validate()` support for `pattern`, `tone` (`blue | green | amber | coral | violet`), `shape` (`rect | circle`), `icon`, `size`, `tier`, `role`, and link flags (`label`, `curved`, `dashed`, `bidirectional`).
- **[public/diagram.js](public/diagram.js)**: Implemented `stackLayout()`, `topologyLayout()`, `circleContainerLayout()`, `architectureLayout()`, `ARCH_REGION` full-screen bounds (`left 0.04..0.96`, `top 0.175..0.81`), Bezier link geometry (`linkGeom`, `bezierPoint`, `drawChevron`), shared `drawLinkLabel()` pill renderer, and Clean-look support for circles, tones, and icons.
- **[public/glass.css](public/glass.css)** & **[public/glass.js](public/glass.js)**: Added semantic `data-tone` color variables, `.shape-circle` / `.group-circle` / `.stack-row` styles, `.pane-icon` + `.label-role` subtitles, full-stage `.dim.arch`, and column/slot width clamping (`measureGlass`).
- **[public/glasslinks.js](public/glasslinks.js)**: Added quadratic Bezier curves, dashed lines, bidirectional arrowheads, midpoint label pills, and curve-following light pulses.
- **[public/sparks.js](public/sparks.js)**: Guarded `document` sprite initialization so diagram modules can be imported in Node tests.
- **[public/demo.js](public/demo.js)**, **[public/levels.js](public/levels.js)**, **[public/main.js](public/main.js)**, **[public/index.html](public/index.html)**:
  - `Shift+D` cycles through the 4 built-in visual gallery demos (`TCP/IP Stack`, `Client-Server-DB Topology`, `Proton & Neutron Anatomy`, `Pareto 80/20 Principle`).
  - `A` cycles AI visual mode (`auto` → `architecture` → `flowchart`), defaulting to `auto`.

## 4. Visual Grammar Injection, Medium Root Reasoning & High-Contrast Surfaces
- Installed `cathrynlavery/diagram-design@diagram-design` and `anthropics/knowledge-work-plugins@data-visualization` in `.agents/skills/`.
- **[server.mjs](server.mjs)**:
  - `loadSkillGrammar()` reads Philosophy & Anti-pattern visual grammar rules directly from `.agents/skills/diagram-design/SKILL.md` and appends them to `buildSystemPrompt(mode)` for every `auto` and `architecture` request.
  - `reasoningForCall(priority, path)` sets `reasoning_effort: "medium"` (overridable via `GROQ_ROOT_REASONING`) on root questions while keeping background prefetches and sub-diagrams at `"low"`.
- **[public/glass.css](public/glass.css)** & **[public/glass.js](public/glass.js)**:
  - Added `.solid` contrast mode automatically for `stack`, `anatomy`, and `ratio` patterns (stronger color-coded fills, lighter blur) while keeping classic translucent frosted Glass for `topology` and `flow`.

## 5. Project-Local Agent Skills & Tests
- Installed project-local skills in `.agents/skills/` (`tdd`, `deslop`, `impeccable`, `better-interface`, `improve-codebase-architecture`, `create-verification-skill`, `graphify`, `diagram-design`, `data-visualization`).
- **[test/architecture.test.mjs](test/architecture.test.mjs)**: Automated Node test suite (`node --test`) verifying schema validation, skill grammar injection, root/prefetch reasoning effort, prompt modes, all 5 layout geometries, and all built-in `VISUAL_GALLERY` demos.
