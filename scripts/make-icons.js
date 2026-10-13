// Renders build/icon.svg (and build/icon-small.svg for 16-24px) into build/icon.png and a
// multi-size build/icon.ico, using Electron's Chromium as the rasteriser.
// Run with: npm run icons
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

const BUILD = path.join(__dirname, '..', 'build')
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const SMALL_MAX = 24

/** Runs in the page: draws each SVG onto a canvas at every size and returns base64 PNGs. */
async function render(full, small, sizes, smallMax) {
  const load = (svg) =>
    new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    })
  const [fullImg, smallImg] = await Promise.all([load(full), load(small)])
  const out = {}
  for (const size of sizes) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(size <= smallMax ? smallImg : fullImg, 0, 0, size, size)
    const rgba = ctx.getImageData(0, 0, size, size).data
    let binary = ''
    for (let i = 0; i < rgba.length; i++) binary += String.fromCharCode(rgba[i])
    out[size] = { png: canvas.toDataURL('image/png').split(',')[1], rgba: btoa(binary) }
  }
  return out
}

/** 32-bit BGRA bitmap (DIB) icon image: bottom-up pixel rows followed by a 1-bit transparency mask. */
function dib(size, rgba) {
  const maskRow = Math.ceil(size / 32) * 4
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8) // colour rows + mask rows
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  header.writeUInt32LE(size * size * 4 + maskRow * size, 20)
  const pixels = Buffer.alloc(size * size * 4)
  const mask = Buffer.alloc(maskRow * size)
  for (let y = 0; y < size; y++) {
    const row = size - 1 - y
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4
      const dst = (row * size + x) * 4
      pixels[dst] = rgba[src + 2]
      pixels[dst + 1] = rgba[src + 1]
      pixels[dst + 2] = rgba[src]
      pixels[dst + 3] = rgba[src + 3]
      if (rgba[src + 3] === 0) mask[row * maskRow + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return Buffer.concat([header, pixels, mask])
}

/** ICO container: bitmaps below 256px (what Windows decodes everywhere), PNG at 256px. */
function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + 16 * images.length
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16)
    e.writeUInt8(size >= 256 ? 0 : size, 0)
    e.writeUInt8(size >= 256 ? 0 : size, 1)
    e.writeUInt16LE(1, 4) // colour planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += data.length
    return e
  })
  return Buffer.concat([header, ...entries, ...images.map((p) => p.data)])
}

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false })
    await win.loadURL('data:text/html,<!doctype html><title>icons</title>')
    const full = fs.readFileSync(path.join(BUILD, 'icon.svg'), 'utf8')
    const small = fs.readFileSync(path.join(BUILD, 'icon-small.svg'), 'utf8')
    const sizes = [...ICO_SIZES, 512]
    const rendered = await win.webContents.executeJavaScript(
      `(${render.toString()})(${JSON.stringify(full)}, ${JSON.stringify(small)}, ${JSON.stringify(sizes)}, ${SMALL_MAX})`
    )
    fs.writeFileSync(path.join(BUILD, 'icon.png'), Buffer.from(rendered[512].png, 'base64'))
    fs.writeFileSync(
      path.join(BUILD, 'icon.ico'),
      ico(
        ICO_SIZES.map((size) => ({
          size,
          data:
            size >= 256
              ? Buffer.from(rendered[size].png, 'base64')
              : dib(size, Buffer.from(rendered[size].rgba, 'base64'))
        }))
      )
    )
    console.log(`Wrote build/icon.png (512px) and build/icon.ico (${ICO_SIZES.join(', ')}px)`)
  } catch (e) {
    console.error(e)
    process.exitCode = 1
  }
  app.quit()
})
