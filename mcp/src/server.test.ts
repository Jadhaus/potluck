import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { afterEach, describe, expect, it } from 'vitest'

// Starts the real program and talks to it the way Claude does.
const packageDir = fileURLToPath(new URL('..', import.meta.url))
let api: Server | undefined
let client: Client | undefined

afterEach(async () => {
  await client?.close()
  api?.close()
  client = api = undefined
})

async function connect(apiUrl: string) {
  client = new Client({ name: 'test', version: '0.0.0' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/index.ts'],
      cwd: packageDir,
      env: { POTLUCK_API_URL: apiUrl },
    }),
  )
  return client
}

describe('get_status', () => {
  it("passes on the app's status", async () => {
    const health = { status: 'ok', database: 'connected' }
    api = createServer((_req, res) => res.end(JSON.stringify(health)))
    await new Promise<void>((resolve) => api!.listen(0, '127.0.0.1', resolve))
    const mcp = await connect(`http://127.0.0.1:${(api.address() as AddressInfo).port}`)

    expect((await mcp.listTools()).tools.map((tool) => tool.name)).toEqual(['get_status'])
    const result = await mcp.callTool({ name: 'get_status' })
    expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(health) }])
  })

  it('says so when the app is not running', async () => {
    const mcp = await connect('http://127.0.0.1:1')
    const result = await mcp.callTool({ name: 'get_status' })
    expect(result.isError).toBe(true)
  })
})
