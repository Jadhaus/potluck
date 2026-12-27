import { McpServer } from '@modelcontextprotocol/server'
import { healthSchema } from '@potluck/shared'

/** Potluck's MCP server. For now it can only say whether the app is running. */
export function createMcpServer(apiUrl: string) {
  const server = new McpServer({ name: 'potluck', version: '0.0.0' })

  server.registerTool(
    'get_status',
    {
      description: 'Check whether the Potluck app and its database are running.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const response = await fetch(new URL('/api/health', apiUrl), {
          signal: AbortSignal.timeout(10_000),
        })
        const health = healthSchema.parse(await response.json())
        return { content: [{ type: 'text', text: JSON.stringify(health) }] }
      } catch {
        return { isError: true, content: [{ type: 'text', text: `Can't reach Potluck at ${apiUrl}.` }] }
      }
    },
  )

  return server
}
