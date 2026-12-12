# Open Ideas & Future Directions

A living backlog of ideas to make complex concepts easier to understand visually with minimal cognitive load.

---

## 1. Relaxing Glass Constraints When Clarity Wins
- **Current state:** Visuals use translucent frosted glass (`backdrop-filter`) over the webcam feed so the presenter stays visible and the UI feels unified.
- **Open idea:** When a concept needs stronger contrast, crisp solid color blocks, anatomical sketches, or light-background diagrams (like textbook physics or dense protocol tables), allow a **"Clarity / Focus" surface** (clean matte/opaque canvas cards or high-contrast dark/light plates) instead of forcing every visual through frosted glass.
- **Balance:** Keep frosted glass as the signature default, and let specific patterns (`anatomy`, `ratio`, or `custom-svg`) opt into opaque or solid-tinted shapes whenever translucency lowers readability.

## 2. Option 2 — Hybrid `custom-svg` Fallback for Bespoke Visuals
- Some concepts do not fit boxes, stacks, or circles (e.g., human heart circulation, CPU instruction pipeline wave, planetary orbits, or mechanical engines).
- **Idea:** Add a 6th pattern (`custom-svg`) where the LLM outputs a constrained `<svg viewBox="0 0 1200 675">` with `data-box="Part Name"` attributes on interactive parts.
- Any `data-box` group still supports hover tooltips (`role`), highlight glow, and two-hand **pull-open** drill-down into structured sub-diagrams.
- **Requirement:** Works best with a stronger reasoning model (`GROQ_MODEL=openai/gpt-oss-120b`) plus strict SVG sanitization.

## 3. Progressive Disclosure for Dense Systems (TCP/IP & Beyond)
- **Top level:** Show only high-recognition structure (e.g., 4 colored bands + 2–4 major chips per band).
- **On hover / pinch:** Show a concise `role` explanation without cluttering the stage.
- **On two-hand pull-open:** Zoom into sub-mechanics (e.g., pulling open `TCP` shows the 3-way handshake; pulling open `Application` shows DNS → HTTP request flow).
- **Open idea:** Add a quick "detail peek" gesture (hold pinch briefly on any chip/circle) to float an expanded explanation card without replacing the whole screen.

## 4. Expanded Icon & Spatial Layout Tooling
- **Icons:** Currently uses 15 built-in uniform-stroke SVG icons (`public/icons.js`) for zero-dependency offline reliability. Could expand to domain-specific packs (hardware, biology, cloud/DevOps, math) or import from `lucide` (`https://esm.sh/lucide`) when online.
- **Dense Graph Layout:** If topology diagrams grow past ~10–12 nodes with complex cross-links, integrate a pure layout solver (`elkjs`) solely for `(x, y)` coordinates while keeping native Glass/Canvas rendering and hand gestures.

## 5. Multi-Turn Visual Exploration & Voice Compare
- Allow follow-up voice prompts on an open diagram: e.g., *"compare this with UDP"*, *"highlight the security layer"*, or *"simplify this for a beginner"*.
- Maintain a visual history trail so switching back and forth reinforces spatial memory.
