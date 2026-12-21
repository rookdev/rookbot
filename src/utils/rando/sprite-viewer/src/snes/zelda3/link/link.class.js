// Classes
const { makeCanvas, saveCanvas, setCanvasImageData } = require('../../../utils/canvas')
const { Zelda3 } = require('../zelda3.class')

// Helpers
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')

// Modules
const { createImageData } = require('canvas')
const path = require('path')
const fs = require('fs')

class Z3Link extends Zelda3 {
  constructor(loader=null) {
    super(loader)

    this.spriteID = "link"

    this.paletteNames = [
      "green",
      "blue",
      "red",
      "bunny",
      "yellow"
    ]
    this.wrapUp()
  }

  async getBinaryPixels() {
    // Sprite Data
    let sprPixels = this.pixels
    // console.log(sprPixels)
    let sprBlocks = await this.unflattenBlocks(sprPixels)
    let sprData = await this.blocksToSpr(sprBlocks)
    sprPixels = Buffer.from(sprData)

    return sprPixels
  }
  async getBinaryPalettes() {
    // Palette Data
    let palettes = []
    for (let [paletteID, palette] of Object.entries(this.palettes)) {
      if (paletteID == "gloves") { continue }
      palette = palette.slice(1)
      palettes.push(...palette)
    }
    palettes.push(...this.palettes.gloves)
    let bgrs = []
    for (let pixel of palettes) {
      bgrs.push(...(await this.convertRGBAArrayToBGR(pixel)))
    }
    palettes = Buffer.from(bgrs)

    return palettes
  }
  async renderPaletteBlock() {
    let pixels = []
    for (let [paletteID, palette] of Object.entries(this.palettes)) {
      if ([
        "gloves", // Gloves are handled special
        "yellow"  // Yellow's gonna be placed at the beginning
      ].includes(paletteID)) { continue }
      palette = JSON.parse(JSON.stringify(palette))
      if (this.palettes.gloves) {
        for (let [paletteCheck, glovePixelID] of Object.entries({"blue": 0,"red": 1})) {
          if (paletteCheck == paletteID) {
            palette[0]  = this.palettes.gloves[glovePixelID]
            palette[13] = this.palettes.green[13]
          }
        }
      }
      // console.log(paletteID,palette)
      pixels.push(...palette)
    }

    if (this.supportsYellowMail) {
      pixels.unshift(...this.palettes.yellow.flat())
    } else {
      pixels.unshift(...Array(16).fill().map(pixel => [255,160,0,0]).flat())
    }

    let paletteBlockCanvas = makeCanvas(8,10)
    let paletteBlockCanvasCTX = paletteBlockCanvas.getContext("2d")
    let imageData = paletteBlockCanvasCTX.createImageData(paletteBlockCanvas.width, paletteBlockCanvas.height)
    imageData.data.set(pixels.flat())
    paletteBlockCanvasCTX.putImageData(imageData,0,0)

    return paletteBlockCanvas
  }

  async exportAsZSPR() {
    let checksum    = null
    let complement  = null
    let offset      = 0

    let sprPixels   = await this.getBinaryPixels()
    let sprPalettes = await this.getBinaryPalettes()

    let pixelMsg    = `Pixels:   ${sprPixels.length} [${0x7000}]    ` + ((sprPixels.length == 0x7000) ? "Y" : "N")
    let paletteMsg  = `Palettes:   ${(sprPalettes.length+"").padStart(3)} [${0x78}, ${0x7C}] ` + (((sprPalettes.length == 0x78) || (sprPalettes.length == 0x7C)) ? "Y" : "N")
    // console.log(pixelMsg)
    // console.log(paletteMsg)

    let metadata = []
    let metaLength = 0
    for (let metaKey of ["sprite.name","author.name","author.name-short"]) {
      let metaBuffer = Buffer.from(this.metadata[metaKey] + "\0", "utf" + (metaKey.contains("short") ? "8" : "16le"))
      metadata.push(metaBuffer)
      metaLength += metaBuffer.length
      // console.log(`${(metaKey+':').padEnd(20)}${this.metadata[metaKey]}`)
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

    // ZSPR Version Number
    // 1 byte, 8bit
    offset = await this.writeBytes(
      "ZSPR Version Number",
      zsprSprite.version,
      offset,
      zsprView,
      "8"
    )

    // Checksum
    // 4 bytes, 32bit
    offset = await this.writeBytes(
      "Checksum",
      0x00000000,
      offset,
      zsprView,
      "32",
      true
    )

    // Sprite Data Location
    // 4 bytes, 32bit
    offset = await this.writeBytes(
      "Sprite Data Location",
      pixelLocation,
      offset,
      zsprView,
      "32",
      true
    )

    // Sprite Data Length
    // 2 bytes, 16bit
    offset = await this.writeBytes(
      "Sprite Data Length",
      sprPixels.length,
      offset,
      zsprView,
      "16",
      true
    )

    // Palette Data Location
    // 4 bytes, 32bit
    offset = await this.writeBytes(
      "Palette Data Location",
      paletteLocation,
      offset,
      zsprView,
      "32",
      true
    )

    // Palette Data Length
    // 2 bytes, 16bit
    offset = await this.writeBytes(
      "Palette Data Length",
      sprPalettes.length,
      offset,
      zsprView,
      "16",
      true
    )

    // Sprite Type
    // 2 bytes, 16bit
    /**
     * 0x01: Player Sprite
     */
    offset = await this.writeBytes(
      "Sprite Type ID",
      zsprSprite.spriteType,
      offset,
      zsprView,
      "16",
      true
    )

    // Reserved1
    // 4 bytes
    offset = await this.writeBytes(
      "RESERVED1",
      0x00000000,
      offset,
      zsprView,
      "32",
      true
    )
    // Reserved2
    // 2 bytes
    offset = await this.writeBytes(
      "RESERVED2",
      0x0000,
      offset,
      zsprView,
      "16",
      true
    )

    // Sprite Name
    offset = await this.writeString(
      "Sprite Name",
      this.metadata["sprite.name"],
      offset,
      zsprView,
      { wide: true, nullTerm: true }
    )
    // Author Name
    offset = await this.writeString(
      "Author Name",
      this.metadata["author.name"],
      offset,
      zsprView,
      { wide: true, nullTerm: true }
    )
    // Author Name: Short
    offset = await this.writeString(
      "Author Name Short",
      this.metadata["author.name-short"],
      offset,
      zsprView,
      { nullTerm: true }
    )

    const uint8View = new Uint8Array(zsprBuffer)

    // Sprite Data
    offset = await this.writeVBytes("Sprite Data",sprPixels,offset,uint8View)

    // Palette Data
    offset = await this.writeVBytes("Palette Data",sprPalettes,offset,uint8View)

    console.log(` End ByteIndex:  ${await this.showEquivs(offset)}`)

    console.log(pixelMsg)
    console.log(paletteMsg)

    checksum     = Uint8Array.from(uint8View).reduce((total, byte) => total + byte, 0)
    checksum    += 0xFF + 0xFF
    checksum     = checksum % 0x10000
    complement   = 0xFFFF - checksum
    zsprView.setUint16(0x05, checksum, true)
    zsprView.setUint16(0x07, complement, true)

    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".zspr"
    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(zsprBuffer)
    )
  }

  async exportAs(filext) {
    if (filext.startsWith('.')) {
      filext = filext.substring(1)
    }
    console.log(`Export as ${filext.toUpperCase()}`)
    if (filext == "rdc") {
      await this.exportAsRDC()
    }
    if (filext == "zspr") {
      await this.exportAsZSPR()
    }
  }

  async getLayout() {
    let layoutData = await fileFuncs.getSpriteSomethingResource(
      `${this.consoleID}/${this.gameID}/${this.spriteID}/manifests/layout.json`
    )

    let i = 0
    let y = 0
    let rowDatas = []
    console.log(`      Calculating Row Data`)
    for (let layoutRow of layoutData.layout) {
      let x = 0
      let j = 0
      let imageDims = null
      for (let imageID of layoutRow) {
        if (imageID.length <= 53) {
          let imageData = layoutData.images[imageID]
          imageDims = imageData.dimensions
          if (!imageDims) {
            if (imageData?.parent) {
              let parentID = imageData.parent
              let parent = layoutData.images[parentID]
              while (parent?.parent) {
                parentID = parent.parent
                parent = layoutData.images[parentID]
              }
              imageDims = parent.dimensions
            }
          }
          let shift = [0,0]
          if (imageData.shift) {
            shift = imageData.shift
          }
          layoutData.images[imageID].coords = {
            upLt: [x+shift[0],y+shift[1]],
            dnRt: [x+imageDims[2]+shift[0],y+imageDims[3]+shift[1]],
            w: imageDims[2],
            h: imageDims[3]
          }
        }
        x += imageDims[2]
        j++
      }
      y += imageDims[3]
      rowDatas[i] = {
        widest: 16,
        origin: [0, i*16]
      }
      i++
    }

    this.layoutData = layoutData
  }

  async getAnimations() {
    let animationsData = await fileFuncs.getSpriteSomethingResource(
      `${this.consoleID}/${this.gameID}/${this.spriteID}/manifests/animations.json`
    )

    for (let [animationID, animation] of Object.entries(animationsData)) {
      if (animationID != "$schema") {
        // console.log(animationID, animation)
      }
    }

    this.animationsData = animationsData
  }

  async postLoadProcessing() {
    for (let imageID of Object.keys(this.layoutData.images)) {
      let bunny = false
      if (["Z5", "Z7"].contains(imageID)) { bunny = true }
      if (imageID.contains("AA") && (imageID.split("").at(-1) < 7)) { bunny = true }
      if (bunny) {
        this.layoutData.images[imageID].palette = "bunny"
      }
    }
  }
}

exports.Z3Link = Z3Link
