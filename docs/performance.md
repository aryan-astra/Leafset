# Rendering and idle checks

The welcome sky starts in motion. After eight seconds without pointer movement or a click or tap, it stops spawning novas. Existing plumes finish before the last frame stays on screen. Moving the pointer, clicking or tapping resumes the scene. A hidden tab pauses drawing immediately. Reduced motion uses a single still frame and disables new bursts.

The foreground star canvas uses up to two pixels per CSS pixel on each axis, with a total budget of roughly two million pixels. Its companion dust layer keeps the existing 980,000-pixel budget. The worker trims the transparent edge beyond the dust lane and leaves one column for sampling. Modules that only use the seeded generator skip creating the 256 KiB cloud noise table.

At 1440 × 900 and 2× display scaling, the foreground pixel data falls from 19.78 MiB to about 7.63 MiB. At 390 × 844 and 2× scaling it stays at 5.02 MiB. These estimates use four bytes per pixel. They exclude extra GPU copies, temporary textures, JavaScript objects and browser overhead.

Hanami petals unfold, fold once and settle open. The two welcome branches sway out and back, and drifting petals finish their pass. Blooms continue to respond to the pointer. Closing Settings replays the blooms on the underlying screen. Reduced motion keeps them still.

## Reproduce locally

Start the development server with `npm run dev -- --port 5187 --strictPort`. Run the checks one at a time with Chrome installed. Set `LEAFSET_DEV_PORT` to use another local port.

- `node --test test/galaxy.test.mjs` checks texture edges, displacement and the canvas budget.
- `node test/sky.mjs` exercises mouse and touch input, gas displacement and reduced motion.
- `node test/themes.mjs` checks blooms, theme switching and layouts.
- `node test/performance-idle.mjs` profiles synthetic welcome, projects and editor pages in fresh Chrome contexts at desktop and emulated phone widths. It blocks external requests and stubs local API calls.

The profile reports elapsed time until a visible screen marker, the two visible sky surfaces, sampled JavaScript heap usage and renderer CPU milliseconds per second during three seconds of inactivity. The renderer metric comes from [Chromium's cumulative process CPU counter](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/core/inspector/inspector_performance_agent.cc). Vite transformations, machine load and garbage collection can change these measurements. The checks enforce drawing and animation behavior independently of timing and CPU results. Measure battery life separately on real hardware.
