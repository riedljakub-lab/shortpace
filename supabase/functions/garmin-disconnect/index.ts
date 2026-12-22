import { handleDisconnect } from '../_shared/handlers.ts'

Deno.serve((request) => handleDisconnect(request, { fetch, env: Deno.env }))
