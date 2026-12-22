import { handleCallback } from '../_shared/handlers.ts'

Deno.serve((request) => handleCallback(request, { fetch, env: Deno.env }))
