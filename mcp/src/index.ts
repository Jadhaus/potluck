#!/usr/bin/env node
// stdout carries the MCP protocol, so anything logged must go to stderr.
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { createMcpServer } from './server.js'

const server = createMcpServer(process.env.POTLUCK_API_URL ?? 'http://localhost:3011')
await server.connect(new StdioServerTransport())
