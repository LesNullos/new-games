import type { ClubWin } from './club'

/** A square picture of a win, for the group chat. */
export function drawCard(win: ClubWin): Promise<File | undefined> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1080
  const c = canvas.getContext('2d')!
  c.fillStyle = '#ffe927'
  c.fillRect(0, 0, 1080, 1080)
  c.translate(540, 560)
  c.fillStyle = '#ffc233'
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(1100, -110)
    c.lineTo(1100, 110)
    c.fill()
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = '#000'
  const words = (text: string, y: number, size: number, color: string) => {
    c.font = `${size}px tusker-7600, Impact, sans-serif`
    size = Math.min(size, (size * 940) / c.measureText(text).width)
    c.font = `${size}px tusker-7600, Impact, sans-serif`
    c.lineWidth = size * 0.2
    c.strokeText(text, 0, y)
    c.fillStyle = color
    c.fillText(text, 0, y)
  }
  words(win.name.toUpperCase(), -380, 120, '#fff')
  words(win.text.toUpperCase(), -90, 330, '#ff9cdd')
  words(`+${win.won} COINS`, 190, 150, '#5fd0b4')
  words(win.game.toUpperCase(), 350, 90, '#fff')
  words('NULLOS.CA', 455, 50, '#fff')
  return new Promise((done) => canvas.toBlob((blob) => done(blob ? new File([blob], 'nullos-win.png', { type: 'image/png' }) : undefined)))
}

/** Must be called straight from a tap: iPhones refuse to share otherwise. So draw the card first. */
export async function shareCard(file: File) {
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
