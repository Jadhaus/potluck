import type { Supply, SupplyInput, SupplyPatch } from '@potluck/shared'
import { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'

const select = { id: true, name: true, kind: true, level: true, notes: true } as const
const taken = () => new RequestError(409, 'This is already in your supplies.', 'name')

export const listSupplies = (database: Database): Promise<Supply[]> =>
  database.supply.findMany({ orderBy: { name: 'asc' }, select })

const byName = (tx: Prisma.TransactionClient, name: string) =>
  tx.supply.findFirst({ where: { name: { equals: name, mode: 'insensitive' } }, select })

/** Two people can add the same thing at once, so the database has the last word. */
async function named<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') throw taken()
      if (err.code === 'P2025') throw new RequestError(404, "That isn't in your supplies any more. Reload the page.")
    }
    throw err
  }
}

export const addSupply = (database: Database, input: SupplyInput) =>
  named(() =>
    database.$transaction(async (tx) => {
      if (await byName(tx, input.name)) throw taken()
      return tx.supply.create({ data: { id: shortId(), ...input }, select })
    }),
  )

export const editSupply = (database: Database, id: string, patch: SupplyPatch) =>
  named(() =>
    database.$transaction(async (tx) => {
      const same = patch.name && (await byName(tx, patch.name))
      if (same && same.id !== id) throw taken()
      return tx.supply.update({ where: { id }, data: patch, select })
    }),
  )

export const removeSupply = (database: Database, id: string) =>
  named(() => database.supply.delete({ where: { id }, select: { id: true } }))

/** By name, for someone who says what there is without looking first. */
export async function setSupply(database: Database, { name, ...rest }: Omit<SupplyInput, 'notes'> & SupplyPatch) {
  const before = name && (await byName(database, name))
  if (before) return editSupply(database, before.id, rest)
  return addSupply(database, { notes: null, ...rest, name })
}
