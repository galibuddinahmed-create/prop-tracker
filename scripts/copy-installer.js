// Copies the freshly built installer up into the folder that contains "source code",
// replacing any older version, so that folder always holds exactly one installer.
const fs = require('fs')
const path = require('path')
const { version } = require('../package.json')

const name = `Prop-Tracker-Setup-${version}.exe`
const built = path.join(__dirname, '..', 'release', name)
const target = path.resolve(__dirname, '..', '..')

for (const f of fs.readdirSync(target)) {
  if (/^Prop-Tracker-Setup-.*\.exe$/.test(f) && f !== name) fs.rmSync(path.join(target, f))
}
fs.copyFileSync(built, path.join(target, name))
console.log(`Installer copied to ${path.join(target, name)}`)
