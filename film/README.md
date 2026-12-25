# Introducing Leafset

For the one-minute tour and the 15-second Sarvam spot, see [Leafset launch films](SHORTS.md).

The film follows one question in *The geometry of orbits* from the first draft to the exported PDF. Its 12 chapters run for 3 minutes 57.5 seconds at 1920 × 1080, 24 fps.

## Rebuild the film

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

## Edit the timing

- `src/Composition.tsx` contains the scene order, orbit, camera moves, pointer and end card. Each scene uses its own clock in seconds.
- `src/Ink.ts` holds the paths for the animated Leafset wordmark.
- `Leafset.en.srt` and `chapters.ffmeta` use the full film timeline. Update both if you change scene lengths.
- `public/mix.wav` is the finished 48 kHz stereo track. Replace it to change the soundtrack. The separate mix script in Git documents the edit and requires the private recordings in `audio/`. The archive includes the finished mix only.

The screen captures use local workspaces and an original sample article. The AI edit demonstrates the prompt handoff and review flow. The connection screens illustrate setup. The collaboration sequence uses two browser sessions.
