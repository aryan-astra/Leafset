# Leafset launch films

Open **Leafset60** for the 60-second walkthrough or **Sarvam15** for the 15-second read-aloud spot. Both compositions are 1920 × 1080 at 60 fps. The captions are part of the picture.

## Preview and edit

The local `Leafset-Shorts-Source.zip` contains both short compositions, the screen captures they use, the typography and the two finished stereo mixes. Extract the archive, open its folder and use Node 24 with npm.

```sh
npm ci --ignore-scripts
npm run check
npm run studio
```

- Edit the sequence order and caption timings in `src/Walkthrough.tsx` and `src/Sarvam.tsx`. Each shot's camera and pointer coordinates use a 1440 × 900 browser viewport. A local clock starts at zero for each sequence.
- `src/OrbitStory.tsx` draws the opening ellipse and the closing pixel planet. `src/Footage.tsx` controls caption size, the pointer and the animated wordmark.
- `public/showmix/` holds the stereo masters. The cue JSON files give click, typing and transition times in seconds from the start of each film. Moving a shot will also require moving the corresponding sound in a sound editor.
- The demonstration uses a sample paper, simulated model responses and simulated speech playback. No provider sign-in is needed. The Sarvam wordmark comes from [Sarvam's brand assets](https://assets.sarvam.ai/assets/brand/logos/sarvam-wordmark-white.svg). The Inter license is in `public/Inter-LICENSE.txt`.

## Export from the archive

For a quick export including the mix, run either command from the extracted folder.

```sh
npx --no-install remotion render Leafset60 tour.mp4 --concurrency=2 --jpeg-quality=96 --crf=14 --audio-bitrate=320k
npx --no-install remotion render Sarvam15 sarvam.mp4 --concurrency=2 --jpeg-quality=96 --crf=14 --audio-bitrate=320k
```

For a Git checkout, copy the archive's `public/` assets into `film/public/` first. The checkout also has the longer film and a separate mastering script. Only the original production workspace has the private audio recordings used by that script.
