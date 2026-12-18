import fs from 'node:fs'
import path from 'node:path'
import { createStore } from '../lib/state.js'

// Deterministic interleaving for the stale-lock reclaim race. Both children
// inject the same delay points so the pre-fix "check, then unlink" sequence
// always lets the second contender delete the first contender's new lock.
const { dir, name, stateFile } = JSON.parse(process.env.WARM_LOCK_RACE_CONFIG)
const lockPath = stateFile + '.lock'
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const waitFile = (target, limitMs) => {
  const until = Date.now() + limitMs
  while (!fs.existsSync(target)) {
    if (Date.now() > until) return false
    sleep(5)
  }
  return true
}
const touch = (target) => fs.writeFileSync(path.join(dir, target), '1')

let unlinkHooked = false
let writeHookArmed = name === 'A'
const tmpPrefix = stateFile + '.' + process.pid + '.'
const fsImpl = {
  ...fs,
  unlinkSync(target) {
    if (target === lockPath && !unlinkHooked) {
      unlinkHooked = true
      touch('arrived-' + name)
      const metOther = waitFile(path.join(dir, 'arrived-' + (name === 'A' ? 'B' : 'A')), 500)
      if (name === 'B' && metOther) {
        // Only the actual two-contender interleaving needs to wait for the
        // other writer to recreate the lock. If B holds the reclaim claim
        // alone, waiting here would block longer than the 2 s lock timeout
        // and make this test flaky on B-first scheduling.
        const until = Date.now() + 2000
        for (;;) {
          let content = ''
          try { content = fs.readFileSync(lockPath, 'utf8') } catch {}
          if (content && content !== '999999') break
          if (Date.now() > until) break
          sleep(2)
        }
      }
    }
    return fs.unlinkSync(target)
  },
  writeFileSync(target, ...rest) {
    if (writeHookArmed && typeof target === 'string' && target.startsWith(tmpPrefix) && target.endsWith('.tmp')) {
      writeHookArmed = false
      touch('A-in-critical')
      waitFile(path.join(dir, 'B-done'), 500)
    }
    return fs.writeFileSync(target, ...rest)
  },
}

await createStore({ filePath: stateFile, fsImpl, defaultOn: true }).setEnabled(name, false)
if (name === 'B') touch('B-done')
touch(name + '-finished')
