import { rasterize, type Orbit } from './galaxy'

self.onmessage = ({ data }: MessageEvent<Orbit>) => {
  const result = rasterize(data)
  self.postMessage(result, { transfer: [result.image.data.buffer] })
}
