// My Classes
const { ZSPRFile } = require('../../../classes/container/zspr.class')
const { RDCFile } = require('../../../classes/container/rdc.class')
const { Zelda3 } = require('../zelda3.class')

// My Helpers
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')
const {
  makeCanvas,
  cropCanvas,
  swapCanvas,
  saveCanvas
} = require('../../../utils/canvas')

// Installed Modules
const { create, convert } = require('xmlbuilder2')
const yaml = require('js-yaml')

// Native Modules
const path = require('path')
const fs = require('fs')

module.exports = class Z3Link extends Zelda3 {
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

    this.supportsYellowMail = false

    this.wrapUp()
  }

  async checkForYellow(yellowPalette) {
    if (!yellowPalette) { return }
    if (this.supportsYellowMail) { return }

    let blackPixel = [0,0,0,0]
    let notBlack = false
    for (let pixel of yellowPalette) {
      // console.log(` Checking: ${pixel}`)
      if (
        (pixel[0] == blackPixel[0]) &&
        (pixel[1] == blackPixel[1]) &&
        (pixel[2] == blackPixel[2]) &&
        (pixel[3] == blackPixel[3])
      ) {
        // console.log(` This matches!`)
      } else {
        notBlack = true
      }
    }
    if (notBlack) {
      this.supportsYellowMail = true
    }
  }

  async buildPalettesFromCanvas(canvas) {
    let palettes = {}
    const extractPaletteData = async (paletteI, palCanvas, palData) => {
      let ret   = []
      let start = paletteI * (palCanvas.width * 2)
      let end   = start + (palCanvas.width * 2)
      for (let i = start; i < end; ++i) {
        let pixel = [
          palData[i * 4 + 0],
          palData[i * 4 + 1],
          palData[i * 4 + 2],
          palData[i * 4 + 3]
        ]
        if ((i == 0) || (i % 16 == 0)) {
          if (
            [
              0,  // Green
              3   // Bunny
            ].contains(paletteI)
          ) {
            pixel[3] = 0
          }
        }
        ret.push(pixel)
      }

      return ret
    }

    let imageID = "palette_block"
    let imageCoords = this.layoutData.images[imageID].coords

    let paletteBlockCanvas = await cropCanvas(
      canvas,
      {
        x: imageCoords.upLt[0],
        y: imageCoords.upLt[1],
        w: imageCoords.w,
        h: imageCoords.h
      }
    )

    let OUTPUT_PATH = fileFuncs.getAPath(
      [
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output"
      ]
    )
    fs.rmSync(OUTPUT_PATH, { recursive: true, force: true })
    fs.mkdirSync(OUTPUT_PATH, { recursive: true })

    let filename = this.file_slug
    filename += `-${imageID}`
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".png"
    saveCanvas(
      paletteBlockCanvas,
      path.join(
        OUTPUT_PATH,
        filename
      )
    )

    const paletteData = paletteBlockCanvas
      .getContext("2d")
      .getImageData(
        0,
        0,
        paletteBlockCanvas.width,
        paletteBlockCanvas.height
      )
      .data

    let paletteNames = JSON.parse(JSON.stringify(this.paletteNames))
    let i = 0
    for (let paletteID of paletteNames) {
      palettes[paletteID] = []
    }
    palettes["gloves"] = []
    for (let paletteID of paletteNames) {
      if (paletteID == "yellow") { continue }
      console.log(`      Extracting Palette: ${paletteID}`)
      palettes[paletteID] = await extractPaletteData(i++, paletteBlockCanvas, paletteData)
    }

    let yellowPalCanvas = await cropCanvas(
      canvas,
      {
        x: imageCoords.upLt[0],
        y: imageCoords.upLt[1]-2,
        w: imageCoords.w,
        h: 2
      }
    )
    const yellowPalData = yellowPalCanvas
      .getContext("2d")
      .getImageData(
        0,
        0,
        yellowPalCanvas.width,
        2
      )
      .data

    let paletteID = "yellow"
    console.log(`      Extracting Palette: ${paletteID}`)
    palettes[paletteID] = await extractPaletteData(0, yellowPalCanvas, yellowPalData)
    await this.checkForYellow(palettes.yellow)

    console.log(`      Building Palette:   gloves`)
    for (let [i,paletteID] of ["blue","red","yellow"].entries()) {
      if ((paletteID == "yellow") && (!this.supportsYellowMail)) { continue }
      if (paletteID == "yellow" && (palettes[paletteID].filter(ele => ele))) { continue }
      if (palettes[paletteID] && palettes[paletteID][0]) {
        palettes.gloves[i]       = palettes[paletteID][0]
        palettes[paletteID][0]   = palettes.green[0]
        palettes[paletteID][13]  = palettes.green[13]
      }
    }

    return palettes
  }

  async buildPalettesFromBinary(data, count) {
    if (count < 4) {
      throw new Error(`Not enough palettes found ['${count}']!`)
    }

    const len     = 30
    const slices  = []

    for (let i = 0; i < count; i++) {
      slices.push(
        await this.convertPalData(data.slice(i * len, (i + 1) * len), true)
      )
      let paletteIDs = [
        "green",
        "blue",
        "red"
      ]
      if (i < 3) {
        console.log(`      Extracting Palette: ${paletteIDs[i]}`)
      }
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
      console.log(`      Extracting Palette: bunny`)
      palettes.bunny = slices[3]
    } else if (count === 5) {
      console.log(`      Extracting Palette: yellow`)
      palettes.yellow = slices[3]
      console.log(`      Extracting Palette: bunny`)
      palettes.bunny  = slices[4]
    }

    return palettes
  }
  async getBinaryPixels() {
    // Sprite Data
    let sprPixels = this.pixels
    // console.log(await this.showEquivs(sprPixels.length))
    let sprBlocks = await this.unflattenBlocks(sprPixels)
    let sprData = await this.blocksToSpr(sprBlocks)
    // console.log(
    //   {
    //     pixels: await this.showEquivs(sprPixels.length),
    //     blocks: await this.showEquivs(sprBlocks.length),
    //     sprData: await this.showEquivs(sprData.length)
    //   }
    // )
    sprPixels = Buffer.from(sprData)
    // console.log(
    //   {
    //     sprPixels: await this.showEquivs(sprPixels.length)
    //   }
    // )

    return sprPixels
  }
  async getBinaryPalettes(mode="modern") {
    // Palette Data
    let palettes = []
    if ([
      "modern",
      "ancient",
      null
    ].includes(mode)) {
      for (let [paletteID, palette] of Object.entries(this.palettes)) {
        if (paletteID == "yellow") { continue }
        if (paletteID == "gloves") { continue }
        if (mode == "modern") {
          palette = palette.slice(1)
        }
        palettes.push(...palette)
        if (paletteID == "red") {
          if (this.supportsYellowMail) {
            palette = this.palettes.yellow
            if (mode == "modern") {
              palette = palette.slice(1)
            }
            palettes.push(...palette)
          }
        }
      }
      if (mode == "modern") {
        palettes.push(...this.palettes.gloves)
      }
      // console.log("Palette Keys", Object.keys(this.palettes))
      // console.log("All Palettes", this.palettes)
      // console.log("Gathered Palettes", palettes)
      let bgrs = []
      for (let pixel of palettes) {
        bgrs.push(...(await this.convertRGBAArrayToBGR(pixel)))
      }
      palettes = Buffer.from(bgrs)
    } else if (mode == "z3doi") {
      let paletteKeys = [ "green", "blue", "red", "yellow", "bunny" ]
      if (!this.supportsYellowMail) {
        paletteKeys[paletteKeys.indexOf("yellow")] = "green"
      }
      for (let i = 0; i < this.palettes.green.length; i++) {
        for (let paletteID of paletteKeys) {
          let pixel = this.palettes[paletteID][i]
          if (i == 0) {
            if (["blue","red","yellow"].includes(paletteID)) {
              let glovesI =["blue","red","yellow"].indexOf(paletteID)
              if (this.palettes.gloves[glovesI]) {
                pixel = this.palettes.gloves[glovesI]
              }
            }
          }
          palettes.push(pixel)
        }
      }
    }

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
      if (this.palettes.gloves && (this.palettes.gloves.length > 0)) {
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
  async applyPalette(canvas, paletteID) {
    // Apply palette
    // Default just gets this.palettes[paletteID]
    // Z3Link gets this.palettes[paletteID] and swaps in this.palettes.gloves[x] accordingly
    let basePalette = this.palettes[this.paletteNames[0]]
    let newPalette = null

    if (Object.getPrototypeOf(paletteID).constructor.name == "Array") {
      newPalette = this.palettes[paletteID[0]]
      if (this.palettes?.gloves && (this.palettes.gloves.length > 0)) {
        let glovesID = ["power","titan"].indexOf(paletteID[1])
        if (glovesID > -1) {
          newPalette[13] = this.palettes.gloves[glovesID]
        } 
      }
    } else {
      newPalette = this.palettes[paletteID]
    }

    canvas = swapCanvas(canvas, basePalette, newPalette)

    return canvas
  }

  async exportAs4BPP() {
    let FOURbpp = await this.getBinaryPixels()

    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".4bpp"

    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(FOURbpp)
    )
  }
  async exportAsPAL() {
    let palData = await this.getBinaryPalettes("ancient")

    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".pal"

    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(palData)
    )
  }
  async exportAsRDC(metadata) {
    await new RDCFile().save(this, metadata)
  }
  async exportAsZSPR(metadata) {
    await new ZSPRFile().save(this, metadata)
  }
  async exportAsZHX(metadata) {
    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }

    let zhx = {
      meta: {
        game: `${this.consoleID}/${this.gameID}`,
        package: {
          name: metadata["sprite.name"],
          author: metadata["author.name"],
          name_rom: metadata["sprite.name"].replace(/[^a-z0-9]/gi, ''),
          author_rom: metadata["author.name"].replace(/[^a-z0-9]/gi, '')
        }
      },
      included: [
        [
          {
            file: `${filename}.4bpp`,
            read: "raw",
            type: "PlayerGraphics"
          },
          {
            file: `${filename}.pal`,
            read: "raw",
            type: "PlayerPalette"
          },
          {
            file: `${filename}.png`,
            type: "PlayerPreview"
          }
        ]
      ]
    }

    let lines = [
      "---"
    ]
    lines.push(...yaml.dump(zhx).split("\n"))

    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename + ".zhx.yml"
      ),
      lines.join("\n")
    )
  }
  async exportAsZPACK(metadata) {
    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }

    const obj = {
      zpack: {
        "@version": "1.0",
        "@xmlns": "https://alttpr.com/zpack",
        meta: {
          name: metadata["sprite.name"],
          author: metadata["author.name"],
          version: this.spriteVersion,
          game: `${this.consoleID}/${this.gameID}`
        },
        contents: {
          file: [
            {
              "@target": "z3r.gfx.player",
              "@author": metadata["author.name"],
              "@name": "Player Sprite",
              "@compressed": true,
              "#": `${filename}.4bpp`
            },
            {
              "@target": "z3r.palette.player",
              "@author": metadata["author.name"],
              "@name": "Player Palette",
              "#": `${filename}.pal`
            }
          ]
        }
      }
    }

    const doc = create({ version: "1.0", encoding: "UTF-8" }, obj)
    const xml = doc.end({ prettyPrint: true }) + "\n"

    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename + ".zpack.xml"
      ),
      xml
    )
  }

  async getLayout() {
    let layoutData = await fileFuncs.getSpriteSomethingResource(
      `${this.consoleID}/${this.gameID}/${this.spriteID}/manifests/layout.json`
    )

    if (!layoutData) { console.log(`Layout Data not fetched!`); return }

    for (let key of [
      "$schema",
      "comment"
    ]) {
      delete layoutData[key]
    }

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

    if (!animationsData) { console.log(`Animations Data not fetched!`); return }

    for (let key of ["$schema"]) {
      delete animationsData[key]
    }

    for (let [animationID, animation] of Object.entries(animationsData)) {
      // console.log(animationID, animation)
    }

    this.animationsData = animationsData
  }

  async postLoadProcessing() {
    console.log(`Supports Yellow: ${this.supportsYellowMail}`)
    await this.checkForYellow(this.palettes.yellow)
    console.log(`Supports Yellow: ${this.supportsYellowMail}`)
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
