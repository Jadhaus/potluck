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
})
