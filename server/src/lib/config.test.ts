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
})
