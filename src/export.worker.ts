import { packProjects } from './archive'
import type { Project } from './project'

self.onmessage = ({ data }: MessageEvent<Pick<Project, 'name' | 'files'>[]>) => {
  try {
    const bytes = packProjects(data)
    self.postMessage({ bytes }, { transfer: [bytes.buffer] })
  } catch (error) {
    self.postMessage({ error: (error as Error).message })
  }
}
