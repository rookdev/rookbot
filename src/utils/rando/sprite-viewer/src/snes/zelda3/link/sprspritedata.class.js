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

  // AI Disclosure: Duck.ai wrote this, seems legit
  async blocksToSpr(blocks) {
    const sprData = [];

    for (let i = 0; i < SPRITESIZE; i++) {
      const g = i % 32;
      const b = Math.floor(i / 32);
      const [r, p] = BPPI[g];

      let q = 0;

      for (let c = 0; c < 8; c++) {
        const bitOn = (blocks[b]?.[r]?.[c] & (1 << p)) !== 0;

        if (bitOn) {
          q |= 1 << (7 - c);
        }
      }

      sprData[i] = q;
    }

    return sprData;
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

  // AI Disclosure: Duck.ai wrote this, seems legit
  async unflattenBlocks(pixels, width=this.baseSheet.width, height=this.baseSheet.height) {
    if (width % 8 !== 0 || height % 8 !== 0) {
      throw new RangeError(`Width and Height must be multiples of 8 [${width},${height}]`);
    }

    const blocksAcross    = width / 8;
    const blocksDown      = height / 8;
    const expectedLength  = width * height;

    if (pixels.length !== expectedLength) {
      throw new RangeError(`Expected ${expectedLength} values in pixels [${pixels.length}]`);
    }

    const blocks = [];

    for (let i = 0; i < blocksAcross * blocksDown; i++) {
      const block = [];

      for (let x = 0; x < 8; x++) {
        block[x] = [];

        for (let y = 0; y < 8; y++) {
          const index =
            Math.floor(i / blocksAcross) * 8 * width +
            (i % blocksAcross) * 8 +
            y +
            x * width;

          block[x][y] = pixels[index];
        }
      }

      blocks[i] = block;
    }

    return blocks;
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

  async convertRGBAArrayToBGR(c) {
    // RGBA -> BGR Dec
    let bgr =
      (Math.floor(c[0] / 8) & 31) |
      ((Math.floor(c[1] / 8) & 31) << 5) |
      ((Math.floor(c[2] / 8) & 31) << 10);

    // Dec -> Hex, pad to 4 places
    bgr = bgr.toString(16).padStart(4,'0')

    // Split into 2 single bytes
    bgr = bgr.match(/.{1,2}/g).map(h => parseInt(h,16))

    // Reverse
    bgr = bgr.reverse()

    return bgr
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
