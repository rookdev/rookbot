// My Classes
const { Container } = require('./container.class')

// My Helpers
const {
  makeCanvas,
  setCanvasImageData
} = require('../../utils/canvas')
const fileFuncs = require('../../utils/fs/fileFuncs')

// Native Modules
const path = require('path')
const fs = require('fs')

class ZSPRFile extends Container {
  constructor() {
    super(
      {
        headerFlagStr:  "ZSPR",
        version:        0x01
      }
    )

    this.spriteType = null
    this.checksum   = null
    this.metadata   = {}
  }

  async read(buffer, cb=null) {
    let spriteClassName = Object.getPrototypeOf(this)?.constructor?.name ?? "???"
    console.log(`    >${spriteClassName}`)

    // Read ZSPR into memory
    this.data = new Uint8ClampedArray(buffer)

    let sprDataOffset = 0
    let sprDataLength = 0
    let palDataOffset = 0
    let palDataLength = 0

    if (this.version <= 0x00) {
      this.consoleID  = "snes"
      this.gameID     = "zelda3"
      this.spriteID   = "link"
      this.spriteType = 0x0001
      sprDataOffset   = 0x0000
      sprDataLength   = 0x7000
      palDataOffset   = 0x7000
      palDataLength   = 0x007C
    } else if (this.version > 0x00) {
      let offset  = 0
      let readRes = []

      let responses = {}
      let manifest = await fileFuncs.getAFile(
        [
          ".",
          "resources",
          "app",
          "meta",
          "specs"
        ],
        "zspr.1.json"
      )

      for (let [chunkLabel, chunkData] of Object.entries(manifest.header)) {
        readRes = await this.readBytes(
          chunkLabel,
          this.data,
          offset,
          chunkData.byteLen,
          chunkData?.le
        )
        offset = readRes[1]
        readRes = readRes[0]
        responses[chunkLabel] = readRes
      }

      // Check header, should be ZSPR
      // 4 bytes
      if (responses["ZSPR Header"] != String.fromCharCode(...this.headerFlag)) {
        throw new Error(`Not a valid ZSPR header: [${responses['ZSPR Header']}]`)
      }

      this.version    = responses["ZSPR Version"]
      this.checksum   = responses["Checksum"]
      sprDataOffset   = responses["Sprite Data Location"]
      sprDataLength   = responses["Sprite Data Length"]
      palDataOffset   = responses["Palette Data Location"]
      palDataLength   = responses["Palette Data Length"]
      this.spriteType = responses["Sprite Type ID"]

      if (this.spriteType !== 0x01) {
        throw new Error(`Not a Player Sprite: [${this.spriteType}]`)
      }

      for (let [chunkLabel,chunkData] of Object.entries(manifest.metadata)) {
        readRes = await this.readString(chunkLabel,this.data,offset,chunkData.byteLen)
        offset  = readRes[1]; readRes = readRes[0]
        this.metadata[chunkData.key] = readRes
      }
    }

    // Slice pixel data
    const sprData   = this.data.slice(sprDataOffset, sprDataOffset + sprDataLength)
    // Slice palette data
    const palData   = this.data.slice(palDataOffset, palDataOffset + palDataLength)
    // Number of Palettes
    const palCount  = parseInt((palDataLength - 4) / 30)
    // Slice into 8x8 cells
    const sprBlocks = await this.sprTo8x8Blocks(sprData)

    if (this.spriteType == 0x01) {
      this.consoleID  = "snes"
      this.gameID     = "zelda3"
      this.spriteID   = "link"
    }

    // Get Sprite-Specific class
    let spriteClassPath = fileFuncs.getAPath(
      [
        "src",
        this.consoleID,
        this.gameID,
        this.spriteID,
        `${this.spriteID}.class`
      ]
    )
    const s = require(spriteClassPath)
    this.sprite = new s(this)

    // Get layout
    console.log(`     Get Layout Data`)
    await this.sprite.getLayout()

    // Get palettes
    console.log(`     Getting Palette Data [${palCount} full ones found]`)
    this.sprite.palettes = await this.sprite.buildPalettesFromBinary(palData, palCount)  // Save palette data

    // Get animations
    console.log(`     Getting Animations Data`)
    await this.sprite.getAnimations()

    // Get binary sheet
    console.log(`     Getting Binary Sheet`)
    this.sprite.pixels    = await this.flattenBlocks(sprBlocks) // Save pixel data
    this.sprite.baseSheet = makeCanvas(...this.sprite.input.png)
    let reducedPixels     = JSON.parse(JSON.stringify(this.sprite.pixels)).reduce((acc, cur) => {
      acc.push(...this.sprite.palettes.green[cur])
      return acc
    }, [])
    this.sprite.baseSheet = setCanvasImageData(this.sprite.baseSheet, reducedPixels)

    console.log(`    <${spriteClassName}`)

    if (cb) { cb() }
    return this
  }

  async build(sprite, metadata) {
    let offset = 0

    let sprPixels = await sprite.getBinaryPixels()
    let sprPalettes = await sprite.getBinaryPalettes()

    let pixelMsg = null
    let paletteMsg = null
    if (false) {
      let pixelsTargets = [
        0x7000
      ]
      let paletteTargets = [
        0x78,
        0x7C,
        150,
        154
      ]
      pixelMsg    = `Pixels:   ${sprPixels.length} [${pixelsTargets.join(', ')}]    ` + ((pixelsTargets.includes(sprPixels.length)) ? "Y" : "N")
      paletteMsg  = `Palettes:   ${(sprPalettes.length+"").padStart(3)} [${paletteTargets.join(', ')}] ` + ((paletteTargets.includes(sprPalettes.length)) ? "Y" : "N")
      // console.log(pixelMsg)
      // console.log(paletteMsg)
    } else {
      pixelMsg    = `Pixels:   ${sprPixels.length}`
      paletteMsg  = `Palettes:   ${(sprPalettes.length+"").padStart(3)}`
    }

    let manifest = await fileFuncs.getAFile(
      [
        ".",
        "resources",
        "app",
        "meta",
        "specs"
      ],
      "zspr.1.json"
    )

    let metaKeys = Object.values(manifest.metadata).map(ele => ele.key)

    let metaBlocks = []
    let metaLength = 0
    for (let metaKey of metaKeys) {
      let metaBuffer = Buffer.from(metadata[metaKey] + "\0", "utf" + (metaKey.contains("short") ? "8" : "16le"))
      metaBlocks.push(metaBuffer)
      metaLength += metaBuffer.length
      // console.log(`${(metaKey+':').padEnd(20)}${metadata[metaKey]}`)
    }

    // Header:                4
    // Version:               1
    // Checksum:              4
    // Sprite Data Location:  4
    // Sprite Data Length:    2
    // Palette Data Location: 4
    // Palette Data Length:   2
    // Sprite Type ID:        2
    // RESERVED:              6
    const headerLength    = 29
    const pixelLocation   = headerLength + metaLength
    const paletteLocation = pixelLocation + sprPixels.length
    const projectedEnd    = paletteLocation + sprPalettes.length

    const zsprBuffer  = new ArrayBuffer(projectedEnd)
    const zsprView    = new DataView(zsprBuffer)

    let zsprSprite = {}
    if (Object.getPrototypeOf(this).constructor.name != "ZSPRSpriteData") {
      // Default to basics
      zsprSprite.headerFlagStr  = "ZSPR"
      zsprSprite.version        = 0x01
      zsprSprite.spriteType     = 0x01
    } else {
      // Use loaded .zspr
      zsprSprite.headerFlagStr  = this.headerFlagStr
      zsprSprite.version        = this.version
      zsprSprite.spriteType     = this.spriteType
    }

    // Header: ZSPR
    // 4 bytes
    offset = await this.writeString(
      "ZSPR Header",
      zsprSprite.headerFlagStr,
      offset,
      zsprView
    )

    let values = {
      "ZSPR Version":           zsprSprite.version,
      "Checksum":               0x00000000,
      "Sprite Data Location":   pixelLocation,
      "Sprite Data Length":     sprPixels.length,
      "Palette Data Location":  paletteLocation,
      "Palette Data Length":    sprPalettes.length,
      "Sprite Type ID":         zsprSprite.spriteType,
      "RESERVED1":              0x00000000,
      "RESERVED2":              0x0000
    }

    for (let [chunkLabel, chunkData] of Object.entries(manifest.header)) {
      if (chunkLabel in values) {
        offset = await this.writeBytes(
          chunkLabel,
          values[chunkLabel],
          offset,
          zsprView,
          chunkData.byteLen,
          chunkData?.le
        )
      }
    }

    for (let [chunkLabel, chunkData] of Object.entries(manifest.metadata)) {
      offset = await this.writeString(
        chunkLabel,
        metadata[chunkData.key],
        offset,
        zsprView,
        { wide: chunkData.byteLen == 2, nullTerm: true }
      )
    }

    const uint8View = new Uint8Array(zsprBuffer)

    // Sprite Data
    offset = await this.writeVBytes("Sprite Data",sprPixels,offset,uint8View)

    // Palette Data
    offset = await this.writeVBytes("Palette Data",sprPalettes,offset,uint8View)

    console.log(` End ByteIndex:  ${await this.showEquivs(offset)}`)

    console.log(pixelMsg)
    console.log(paletteMsg)

    let checksum = null
    let complement = null
    checksum     = Uint8Array.from(uint8View).reduce((total, byte) => total + byte, 0)
    checksum    += 0xFF + 0xFF
    checksum     = checksum % 0x10000
    complement   = 0xFFFF - checksum
    zsprView.setUint16(0x05, checksum, true)
    zsprView.setUint16(0x07, complement, true)

    return zsprBuffer
  }

  async save(sprite, metadata) {
    let zsprBuffer = await this.build(sprite, metadata)

    let filename = sprite.file_slug
    if (sprite.spriteVersion) { filename += `.${sprite.spriteVersion}` }
    filename += ".zspr"

    fs.writeFileSync(
      path.join(
        sprite.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(zsprBuffer)
    )
  }
}

exports.ZSPRFile = ZSPRFile
