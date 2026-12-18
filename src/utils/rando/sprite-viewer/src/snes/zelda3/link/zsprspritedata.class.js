// Classes
const { SPRSpriteData } = require('./sprspritedata.class')

// Helpers
const {
  makeCanvas,
  setCanvasImageData
} = require('../../../utils/canvas')

module.exports = class ZSPRSpriteData extends SPRSpriteData {
  constructor(loader=null) {
    super(loader)

    this.headerFlagStr = "ZSPR"
    // [ 0x5a, 0x53, 0x50, 0x52 ] // ZSPR
    this.headerFlag = this.headerFlagStr.split("").map(c => { return c.charCodeAt(0) })
    this.version    = null
    this.spriteType = null
    this.checksum   = null
  }

  async getPalettes(data, count) {
    if (count < 4) {
      throw new Error(`Not enough palettes found ['${count}']!`)
    }

    const len     = 30
    const slices  = []

    for (let i = 0; i < count; i++) {
      slices.push(
        await this.convertPalData(data.slice(i * len, (i + 1) * len), true)
      )
    }
    slices.push(
      await this.convertPalData(data.slice(count * len, count * len + 4), false)
    )
    const palettes = {
      green:  slices[0],
      blue:   slices[1],
      red:    slices[2],
      gloves: slices[count]
    }
    if (count === 4) {
      palettes.bunny = slices[3]
    } else if (count === 5) {
      palettes.yellow = slices[3]
      palettes.bunny  = slices[4]
    }

    return palettes
  }

  async readFile(buffer, cb=null) {
    // Get a chunk of binary data
    let byteIndex = 0
    const sliceNextBytes = (data, len) => {
      byteIndex += len
      return data.slice(byteIndex - len, byteIndex)
    }

    let spriteClassName = Object.getPrototypeOf(this)?.constructor?.name ?? "???"
    console.log(`    >${spriteClassName}`)

    // Read ZSPR into memory
    const data = new Uint8ClampedArray(buffer)

    // Check header, should be ZSPR
    // 4 bytes, hex2ascii
    let thisHeader = sliceNextBytes(data, 4)
    let thisHeaderStr = thisHeader.toString()
    if (thisHeaderStr !== this.headerFlag.toString()) {
      throw new Error(`Not a valid ZSPR header: [${thisHeader}][${thisHeaderStr}]`)
    }

    // ZSPR Version number
    // 1 byte, 8bit
    this.version = new DataView(
      sliceNextBytes(data, 1).buffer
    ).getUint8(0, true)

    // Checksum
    this.checksum = sliceNextBytes(data, 4)

    // Sprite Data location
    // 4 bytes, 32bit
    const sprDataOffset = new DataView(
      sliceNextBytes(data, 4).buffer
    ).getUint32(0, true)

    // Sprite Data length
    // 2 bytes, 16bit
    const sprDataLength = new DataView(
      sliceNextBytes(data, 2).buffer
    ).getUint16(0, true)

    // Palette Data location
    // 4 bytes, 32bit
    const palDataOffset = new DataView(
      sliceNextBytes(data, 4).buffer
    ).getUint32(0, true)

    // Palette Data length
    // 2 bytes, 16bit
    const palDataLength = new DataView(
      sliceNextBytes(data, 2).buffer
    ).getUint16(0, true)

    // Sprite Type ID
    // 2 bytes, 16bit
    /**
     * 0x01: Player Sprite
     */
    this.spriteType = new DataView(
      sliceNextBytes(data, 2).buffer
    ).getUint16(0, true)

    if (this.spriteType !== 0x01) {
      throw new Error("Not a Player Sprite")
    }

    // Reserved
    // 6 bytes
    sliceNextBytes(data, 6)

    // Get a chunk of binary data as text
    const sliceNextText = (data, charLen) => {
      let text = ""
      for (; byteIndex < data.length; byteIndex += charLen) {
        const num = new DataView(data.buffer)["getUint" + 8 * charLen](
          byteIndex,
          true
        )
        if (num === 0) {
          byteIndex += charLen
          return text
        }
        text += String.fromCharCode(num)
      }
    }

    // Sprite Name
    // 2 bytes
    this.metadata["sprite.name"] = sliceNextText(data, 2)
    // Sprite Author Name
    // 2 bytes
    this.metadata["author.name"] = sliceNextText(data, 2)
    // Sprite Author Name Short
    // 1 byte
    this.metadata["author.name-short"] = sliceNextText(data, 1)

    // Slice pixel data
    const sprData   = data.slice(sprDataOffset, sprDataOffset + sprDataLength)
    // Slice palette data
    const palData   = data.slice(palDataOffset, palDataOffset + palDataLength)
    // Number of Palettes
    const palCount  = (palDataLength - 4) / 30
    // Slice into 8x8 cells
    const sprBlocks = await this.sprTo8x8Blocks(sprData)

    // Get layout
    console.log(`     Get Layout Data`)
    await this.getLayout()

    // Get palettes
    console.log(`     Getting Palette Data`)
    this.palettes = await this.getPalettes(palData, palCount)  // Save palette data

    // Get animations
    console.log(`     Getting Animations Data`)
    await this.getAnimations()

    // Get binary sheet
    console.log(`    Getting Binary Sheet`)
    this.pixels             = await this.flattenBlocks(sprBlocks) // Save pixel data
    this.supportsYellowMail = palCount === 5                      // Has Yellow Palette
    this.baseSheet = makeCanvas(...this.input.png)
    let reducedPixels = JSON.parse(JSON.stringify(this.pixels)).reduce((acc, cur) => {
      acc.push(...this.palettes.green[cur])
      return acc
    }, [])
    this.baseSheet = setCanvasImageData(this.baseSheet, reducedPixels)

    console.log(`    <${spriteClassName}`)

    if (cb) { cb() }
    return this
  }
}
