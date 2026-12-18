// Classes
const { Zelda3 } = require('../zelda3.class')

// Helpers
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')

// Modules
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

  async exportAsZSPR() {
    // Sprite Data
    let pixels  = this.pixels
    let blocks  = await this.unflattenBlocks(pixels)
    let sprData = await this.blocksToSpr(blocks)
    pixels = Buffer.from(sprData)
    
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

    let pixelMsg    = `Pixels:   ${pixels.length} [${0x7000}]    ` + ((pixels.length == 0x7000) ? "Y" : "N")
    let paletteMsg  = `Palettes:   ${(palettes.length+"").padStart(3)} [${0x78}, ${0x7C}] ` + (((palettes.length == 0x78) || (palettes.length == 0x7C)) ? "Y" : "N")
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

    const pixelLocation = 29 + metaLength
    const paletteLocation = pixelLocation + pixels.length

    let binData = Buffer.alloc(29)
    let ptr     = 0

    const writeZBytes = function (label, data, dataType) {
      let oldPtr = ptr + 0

      if (dataType) {
        if (dataType == "ascii") {
          binData.write(data, ptr, "ascii")
          ptr += data.length
        } else {
          let funcCall = `writeUInt${dataType}`
          if (parseInt(dataType) > 8) {
            funcCall += "LE"
          }
          binData[funcCall](data, ptr)
          ptr += parseInt(dataType) / 8
        }
      } else {
        binData = Buffer.concat([binData, data])
        ptr += data.length
      }

      // console.log(` Wrte ByteIndex: ($${oldPtr}-$${ptr-1}) (0x${oldPtr.toString(16).padStart(4,'0').toUpperCase()}-0x${(ptr-1).toString(16).padStart(4,'0').toUpperCase()}) [${label}]`)
      if (data.length < 10) {
        // console.log(`  ` + data)
      }
      // console.log(`  >ByteLength:   ${ptr - oldPtr}`)
    }

    // Header: ZSPR
    // 4 bytes
    writeZBytes(
      "ZSPR Header",
      this.headerFlagStr,
      "ascii"
    )

    // ZSPR Version Number
    // 1 byte, 8bit
    writeZBytes(
      "ZSPR Version Number",
      [this.version],
      "8"
    )

    // Checksum
    // 4 bytes, 32bit
    writeZBytes(
      "Checksum",
      [0x00000000],
      "32"
    )

    // Sprite Data Location
    // 4 bytes, 32bit
    writeZBytes(
      "Sprite Data Location",
      [pixelLocation],
      "32"
    )

    // Sprite Data Length
    // 2 bytes, 16bit
    writeZBytes(
      "Sprite Data Length",
      [pixels.length],
      "16"
    )

    // Palette Data Location
    // 4 bytes, 32bit
    writeZBytes(
      "Palette Data Location",
      [paletteLocation],
      "32"
    )

    // Palette Data Length
    // 2 bytes, 16bit
    writeZBytes(
      "Palette Data Length",
      [palettes.length],
      "16"
    )

    // Sprite Type
    // 2 bytes, 16bit
    /**
     * 0x01: Player Sprite
     */
    writeZBytes(
      "Sprite Type ID",
      [this.spriteType],
      "16"
    )

    // Reserved1
    // 4 bytes
    writeZBytes(
      "RESERVED1",
      [0x00000000],
      "32"
    )
    // Reserved2
    // 2 bytes
    writeZBytes(
      "RESERVED2",
      [0x0000],
      "16"
    )

    for (let metaBlock of metadata) {
      writeZBytes("MetaBlock", metaBlock)
      // console.log('   "' + metaBlock.toString("ascii") + '"')
    }

    writeZBytes("Sprite Data", pixels)
    writeZBytes("Palette Data", palettes)

    let checksum = binData.reduce((total, byte) => total + byte, 0)
    checksum += 0xFF + 0xFF
    checksum = checksum % 0x10000
    let complement = 0xFFFF - checksum
    binData.writeUInt16LE(checksum, 0x05)
    binData.writeUInt16LE(complement, 0x07)

    console.log(` End ByteIndex:  ${ptr}`)

    console.log(pixelMsg)
    console.log(paletteMsg)

    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        `${this.file_slug}.zspr`
      ),
      binData
    )
  }

  async exportAs(filext) {
    if (filext.startsWith('.')) {
      filext = filext.substring(1)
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
