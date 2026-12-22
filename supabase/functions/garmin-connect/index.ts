import { handleConnect } from '../_shared/handlers.ts'

Deno.serve((request) => handleConnect(request, { fetch, env: Deno.env }))
