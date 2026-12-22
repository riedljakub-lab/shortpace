import { handleFinish } from '../_shared/handlers.ts'

Deno.serve((request) => handleFinish(request, { fetch, env: Deno.env }))
