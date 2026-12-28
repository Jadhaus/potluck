import { describe, expect, it } from 'vitest'
import { toCsv } from './csv.js'

const one = (value: string | number | boolean | null) => toCsv([value], { Value: (it) => it }).split('\r\n')[1]

describe('toCsv', () => {
  it('starts with the column names, and a mark so Excel reads accents', () => {
    expect(toCsv([{ a: 1, b: 'é' }], { A: ({ a }) => a, B: ({ b }) => b })).toBe('\uFEFFA,B\r\n1,é\r\n')
  })

  it.each([
    ['a comma', 'Fern, big', '"Fern, big"'],
    ['quotes', 'The "good" one', '"The ""good"" one"'],
    ['a formula', '=1+1', "'=1+1"],
    ['a negative number', -3, '-3'],
    ['a yes', true, 'Yes'],
    ['nothing', null, ''],
  ])('writes %s', (_, value, written) => {
    expect(one(value)).toBe(written)
  })

  it('keeps a note with several lines in one cell', () => {
    expect(toCsv(['a\nb'], { Notes: (it) => it })).toBe('\uFEFFNotes\r\n"a\nb"\r\n')
  })
})
