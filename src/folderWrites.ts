async function matches(file: File, bytes: Uint8Array, signal?: AbortSignal) {
  if (file.size !== bytes.byteLength) return false
  const reader = file.stream().getReader()
  let offset = 0
  try {
    while (true) {
      signal?.throwIfAborted()
      const { value, done } = await reader.read()
      if (done) return offset === bytes.length
      for (let i = 0; i < value.length; i++) if (value[i] !== bytes[offset + i]) return false
      offset += value.length
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

// Revisions and backups have immutable names. An empty file can be the
// placeholder left by an interrupted create. Never replace a different copy.
export async function writeFolderFile(
  folder: FileSystemDirectoryHandle,
  name: string,
  bytes: Uint8Array,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted()
  const handle = await folder.getFileHandle(name, { create: true })
  const existing = await handle.getFile()
  signal?.throwIfAborted()
  const collision = 'A different file already has this name. Move it aside and retry.'
  if (existing.size) {
    if (await matches(existing, bytes, signal)) return
    throw Error(collision)
  }
  const options = { keepExistingData: false, mode: 'exclusive' as const }
  const stream = await handle.createWritable(options)
  try {
    signal?.throwIfAborted()
    // The directory can change between the first read and acquiring the writer.
    if ((await handle.getFile()).size) throw Error(collision)
    signal?.throwIfAborted()
    await stream.write(
      bytes.buffer instanceof ArrayBuffer
        ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        : Uint8Array.from(bytes),
    )
    signal?.throwIfAborted()
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
  signal?.throwIfAborted()
  if (!(await matches(await handle.getFile(), bytes, signal)))
    throw Error('Could not verify the saved file. Keep the local project and check the folder.')
}
