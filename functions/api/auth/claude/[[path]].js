import { storageAuth } from '../../../../scripts/storage-auth.mjs'
export function onRequest({request,env}) {
  return storageAuth(request,env)
}
