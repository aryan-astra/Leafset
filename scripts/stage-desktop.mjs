import { copyFile, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { assetNames } from '../desktop/updates.mjs'

const platform = process.platform + '-' + process.arch
if (platform !== process.env.LEAFSET_TARGET) throw Error('Unexpected runner architecture')
const names = assetNames(process.env.LEAFSET_VERSION)
const shipment = '.cache/shipment'
await mkdir(shipment, { recursive: true })
for (const file of [
  names[platform],
  platform + '.runtime',
  ...(platform === 'linux-x64' ? [names.web, names['linux-x64-deb']] : []),
]) {
  const path = join('.cache/packages', file)
  if (
    (file === names[platform] || file === names['linux-x64-deb']) &&
    (await stat(path)).size < 150_000_000
  )
    throw Error('Installer too small to contain the offline runtime')
  await copyFile(path, join(shipment, file))
}
