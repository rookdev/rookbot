// Classes
const { Z3Link } = require('./link.class')

const SPRITESIZE = 896 * 32 // bytes
const BPPI = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
  [2, 0],
  [2, 1],
  [3, 0],
  [3, 1],
  [4, 0],
  [4, 1],
  [5, 0],
  [5, 1],
  [6, 0],
  [6, 1],
  [7, 0],
  [7, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 2],
  [2, 3],
  [3, 2],
  [3, 3],
  [4, 2],
  [4, 3],
  [5, 2],
  [5, 3],
  [6, 2],
  [6, 3],
  [7, 2],
  [7, 3],
]

class SPRSpriteData extends Z3Link {
  constructor(loader=null) {
    super(loader)
  }

  async sprTo8x8Blocks(sprData) {
    const ret = []
    let   b   = -1
    let   g   = 0
    for (let i = 0; i < SPRITESIZE; ++i) {
      g = i % 32
      if (g === 0) { b++ }
      const r = BPPI[g][0]
      const p = BPPI[g][1]
      const q = sprData[i]
      if (!ret[b]) { ret[b] = [] }
      if (!ret[b][r]) { ret[b][r] = [] }
      for (let c = 0; c < 8; ++c) {
        if (!ret[b][r][c]) { ret[b][r][c] = 0 }
        const bitOn = (q & (1 << (7 - c))) !== 0
        if (bitOn) { ret[b][r][c] |= 1 << p }
      }
    }
    return ret
  }

  async flattenBlocks(blocks) {
    const ret = []
    for (let i = 0; i < blocks.length; i++) {
      for (let x = 0; x < 8; ++x) {
        for (let y= 0; y < 8; ++y) {
          ret[Math.floor(i / 16) * 1024 + (i % 16) * 8 + y + x * 128] =
            blocks[i][x][y]
        }
      }
    }

    return ret
  }

  async convertBGRToRGBAArray(bgr) {
    const rgba = []
    rgba[0] = (bgr % 32) * 8                             // R
    rgba[1] = (Math.floor(bgr /   32) % 32) * 8          // G
    rgba[2] = (Math.floor(bgr / 1024) % 32) * 8          // B
    rgba[3] = bgr != 0 ? 255 : 0 // Black is Transparent // A

    return rgba
  }

  async convertPalData(data, addBlack=false) {
    const palette = []
    const dv      = new DataView(data.buffer)
    for (let i = 0; i < data.length / 2; i++) {
      palette[i] = await this.convertBGRToRGBAArray(dv.getUint16(i * 2, true))
    }
    if (addBlack) {
      palette.unshift(await this.convertBGRToRGBAArray(0))
    }

    return palette
  }
}

exports.SPRSpriteData = SPRSpriteData
