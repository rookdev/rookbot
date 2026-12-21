// Classes
const { Z3Link } = require('./link.class')

// Helpers
const {
  cropCanvas,
  saveCanvas
} = require('../../../utils/canvas')
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')

const path = require('path')
const fs = require('fs')

module.exports = class PNGZ3Link extends Z3Link {
  constructor(loader=null) {
    super(loader)
  }

  async getPalettes(canvas) {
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
      this.palettes[paletteID] = []
    }
    this.palettes["gloves"] = []
    for (let paletteID of paletteNames) {
      if (paletteID == "yellow") { continue }
      console.log(`      Extracting Palette: ${paletteID}`)
      this.palettes[paletteID] = await extractPaletteData(i++, paletteBlockCanvas, paletteData)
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
    this.palettes[paletteID] = await extractPaletteData(0, yellowPalCanvas, yellowPalData)

    for (let color of this.palettes.yellow) {
      if (
        (color[0] != 0) &&
        (color[1] != 0) &&
        (color[2] != 0)
      ) {
        this.supportsYellowMail = true
      }
    }

    console.log(`      Building Palette:   gloves`)
    for (let [i,paletteID] of ["blue","red","yellow"].entries()) {
      if (this.palettes[paletteID]) {
        this.palettes.gloves[i]       = this.palettes[paletteID][0]
        this.palettes[paletteID][0]   = this.palettes.green[0]
        this.palettes[paletteID][13]  = this.palettes.green[13]
      }
    }
  }
}
