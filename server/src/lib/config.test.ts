import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.js'

describe('loadConfig', () => {
  it('fills in the default port', () => {
    expect(loadConfig({ DATABASE_URL: 'postgresql://example' }).API_PORT).toBe(3011)
  })

  it('names a missing setting', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL')
  })

  it('never repeats a bad value', () => {
    expect(() => loadConfig({ DATABASE_URL: 'x', API_PORT: 'hunter2' })).toThrow(/^(?!.*hunter2).*API_PORT/)
  })

  const base = { DATABASE_URL: 'postgresql://example' }
  const access = {
    ACCESS_TEAM_DOMAIN: 'https://example.cloudflareaccess.com',
    ACCESS_AUD: 'tag',
    OWNER_EMAIL: 'Sam@Example.com',
  }

  it('runs without sign-in when its settings are missing or blank', () => {
    const blank = { ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '', OWNER_EMAIL: '' }
    expect(loadConfig({ ...base, ...blank })).toMatchObject({ API_HOST: '127.0.0.1' })
  })

  it('stops when sign-in is only half set up', () => {
    expect(() => loadConfig({ ...base, ...access, ACCESS_AUD: '' })).toThrow('ACCESS_AUD')
  })

  it('only listens beyond this computer when sign-in is on', () => {
    expect(() => loadConfig({ ...base, API_HOST: '0.0.0.0' })).toThrow('ACCESS_TEAM_DOMAIN')
    expect(loadConfig({ ...base, ...access, API_HOST: '0.0.0.0' })).toMatchObject({
      API_HOST: '0.0.0.0',
      OWNER_EMAIL: 'sam@example.com',
    })
  })

  it("needs both of Claude's settings, on top of sign-in", () => {
    const claude = { CLAUDE_URL: 'https://claude.example.com/mcp', CLAUDE_ACCESS_AUD: 'other' }
    expect(loadConfig({ ...base, ...access, ...claude })).toMatchObject(claude)
    expect(() => loadConfig({ ...base, ...access, ...claude, CLAUDE_ACCESS_AUD: '' })).toThrow('CLAUDE_ACCESS_AUD')
    expect(() => loadConfig({ ...base, ...claude })).toThrow('ACCESS_TEAM_DOMAIN')
    expect(() => loadConfig({ ...base, ...access, ...claude, CLAUDE_URL: 'http://claude.example.com/mcp' })).toThrow('CLAUDE_URL')
  })

  it("won't share one Access application between the app and Claude", () => {
    const same = { CLAUDE_URL: 'https://claude.example.com/mcp', CLAUDE_ACCESS_AUD: access.ACCESS_AUD }
    expect(() => loadConfig({ ...base, ...access, ...same })).toThrow('CLAUDE_ACCESS_AUD')
  })

  it('only takes an address of its own for sitters', () => {
    const sitter = { SITTER_URL: 'https://sitter.example.com' }
    expect(loadConfig({ ...base, ...access, ...sitter })).toMatchObject(sitter)
    expect(() => loadConfig({ ...base, ...access, SITTER_URL: 'http://sitter.example.com' })).toThrow('SITTER_URL')
    expect(() => loadConfig({ ...base, ...access, SITTER_URL: 'https://sitter.example.com/sit' })).toThrow('SITTER_URL')
    const claude = { CLAUDE_URL: 'https://sitter.example.com/mcp', CLAUDE_ACCESS_AUD: 'other' }
    expect(() => loadConfig({ ...base, ...access, ...claude, ...sitter })).toThrow('SITTER_URL')
  })

  it('needs an address and a token for Home Assistant, but no list', () => {
    const all = {
      HOME_ASSISTANT_URL: 'http://homeassistant.local:8123',
      HOME_ASSISTANT_TOKEN: 'hunter2',
      HOME_ASSISTANT_LIST: 'todo.potluck',
    }
    expect(loadConfig({ ...base, ...all })).toMatchObject(all)
    expect(loadConfig({ ...base, ...all, HOME_ASSISTANT_LIST: '' }).HOME_ASSISTANT_LIST).toBeUndefined()
    const blank = { HOME_ASSISTANT_URL: '', HOME_ASSISTANT_TOKEN: '', HOME_ASSISTANT_LIST: '' }
    expect(loadConfig({ ...base, ...blank }).HOME_ASSISTANT_URL).toBeUndefined()
    expect(() => loadConfig({ ...base, ...all, HOME_ASSISTANT_TOKEN: '' })).toThrow(/^(?!.*hunter2).*HOME_ASSISTANT_TOKEN/)
    expect(() => loadConfig({ ...base, ...all, HOME_ASSISTANT_LIST: 'light.hall' })).toThrow('HOME_ASSISTANT_LIST')
  })
})
