// Gets everything `npm run dev` needs ready. Safe to run again and again.
import { copyFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const run = (command, hint) => {
  const { status } = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true })
  if (status !== 0) {
    console.error(`\nSetup stopped at: ${command}${hint ? `\n${hint}` : ''}`)
    process.exit(status ?? 1)
  }
}

const env = `${root}/server/.env`
if (!existsSync(env)) {
  copyFileSync(`${root}/server/.env.example`, env)
  console.log('Created server/.env from the example.')
}

run('npm run db:up', 'Is Docker running?')
run('npm run build:shared')
run('npm run db:generate')
run('npm run db:deploy -w server')
