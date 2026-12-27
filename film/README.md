# Leafset films

## The golden angle

The 22-second launch film follows one edit from a LaTeX equation to a one-page PDF. The opening sunflower and the diagram share the same 610 positions in `src/Sunflower.ts`. The silent film uses on-screen text and runs at 1920 × 1080 and 30 fps.

Use the repository’s [local setup](../docs/local-setup.md) to prepare the compiler. Start Leafset on loopback with `npm start` from the repository root. In another terminal, run these commands inside `film/` with the project’s Node.js version and Chrome installed.

```sh
npm ci --ignore-scripts
npm run capture:golden
npm run check
npm run golden
```

The capture opens a fresh profile, permits only the local app, imports synthetic files, builds the document, adds the angle, checks for stale output and rebuilds. It verifies the PDF text, source ZIP and 390-pixel layout. Set `LEAFSET_PORT` if the local app uses a port other than 4173. The capture prints the editor, button and page coordinates used in `src/GoldenAngle.tsx`. Check those crops in Studio after UI changes.

The MP4, PDF and importable source ZIP go in `out/`. Captures and the local Inter font go in `public/sunflower/`. These directories stay out of Git.

## Introducing Leafset

For the one-minute tour and the 15-second Sarvam spot, see [Leafset launch films](SHORTS.md).

The film follows one question in *The geometry of orbits* from the first draft to the exported PDF. Its 12 chapters run for 3 minutes 57.5 seconds at 1920 × 1080, 24 fps.

### Rebuild the film

Use the extracted `Leafset-Source.zip` to edit the film. The private archive includes the screen captures, the Inter font and license, and the stereo mix in `public/`. Git tracks the production code and timing files. If you work from a Git checkout, copy the archive's `public/` directory into `film/` first.

With Node 24, npm and FFmpeg on your path, run these commands inside `film/`.

```sh
npm ci --ignore-scripts
npm run check
npm run studio
```

Choose **Leafset** in Studio to preview the film. To export it, run the following commands from the same directory.

```sh
npm run picture
npm run finish
```

The first command renders a silent `picture.mp4`. The second adds the stereo mix, selectable English captions and chapter markers to `Leafset.mp4`. To keep an earlier export, choose a different output name with `npm run finish -- picture.mp4 revision.mp4`.

### Edit the timing

- `src/Composition.tsx` contains the scene order, orbit, camera moves, pointer and end card. Each scene uses its own clock in seconds.
- `src/Ink.ts` holds the paths for the animated Leafset wordmark.
- `Leafset.en.srt` and `chapters.ffmeta` use the full film timeline. Update both if you change scene lengths.
- `public/mix.wav` is the finished 48 kHz stereo track. Replace it to change the soundtrack. The separate mix script in Git documents the edit and requires the private recordings in `audio/`. The archive includes the finished mix only.

The screen captures use local workspaces and an original sample article. The AI edit demonstrates the prompt handoff and review flow. The connection screens illustrate setup. The collaboration sequence uses two browser sessions.
