// Classes
const { M3Samus } = require('./samus.class')

// Helpers
const {
  cropCanvas,
  scaleCanvas,
  saveCanvas
} = require('../../../utils/canvas')
const globalFuncs = require('../../../../../../primitives/globalFuncs')
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')

// Modules
const { createWorker } = require('tesseract.js')
const fs = require('fs')

module.exports = class PNGM3Samus extends M3Samus {
  constructor(loader=null) {
    super(loader)
  }

  async getOCR() {
    const worker = await createWorker("eng")
    let lines = null

    try {
      let imageFilename = [this.file_slug]
      imageFilename.push("sheet")
      imageFilename = imageFilename.filter(ele => ele)
      imageFilename = imageFilename.join('-')
      if (this.spriteVersion) { imageFilename += `.${this.spriteVersion}` }
      imageFilename += ".png"

      let savePath = fileFuncs.getAPath(
        [
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output"
        ],
        imageFilename
      )

      // Stamp: (0,83),(332,142),[332,59]
      let stampCanvas = cropCanvas(
        this.baseSheet,
        {
          x:   0,
          y:  83,
          w: 332,
          h:  59
        }
      )
      saveCanvas(
        stampCanvas,
        savePath
      )

      const { data: { text } }  = await worker.recognize(savePath)

      lines = text.split("\n")
    } finally {
      await worker.terminate()
      if (!globalFuncs.empty(lines)) {
        const sanitize = (s) => {
          let trans = {
            "ARTHERU":  "ARTHEAU",
            "HEGA HAN": "MEGA MAN",
            "SAHUS":    "SAMUS"
          }
          for (let [search, replace] of Object.entries(trans)) {
            s = s.toUpperCase().replace(
              search.toUpperCase(),
              replace.toUpperCase()
            )
          }
          return s
        }
        lines = lines
          .filter(ele => ele)
          .map(ele => sanitize(ele))
          .map(ele =>
            ele
              .split(" ")
              .map(
                ele =>
                  ele.toLowerCase()
                  .ucfirst()
              )
              .join(" ")
          )
        return {
          "sprite.name":        lines[0],
          "author.name":        lines[1],
          "author.name-short":  lines[1],
          "ocr":                true
        }
      }
    }
  }

  async getPalettes(canvas) {
    const extractPaletteData = async (paletteI) => {
      let ret   = []
      let start = paletteI * paletteBlockCanvas.width
      let end   = start + paletteBlockCanvas.width
      for (let i = start; i < end; ++i) {
        ret.push(
          [
            palData[i * 4 + 0],
            palData[i * 4 + 1],
            palData[i * 4 + 2],
            palData[i * 4 + 3]
          ]
        )
      }

      return ret
    }

    let imageID = "palette_block"
    let imageCoords = this.layoutData.images[imageID].coords

    let paletteBlockCanvas = await cropCanvas(
      canvas,
      {
        x: imageCoords.upLt[0]+1,
        y: imageCoords.upLt[1]+1,
        w: imageCoords.dnRt[0] - imageCoords.upLt[0] - 2,
        h: imageCoords.dnRt[1] - imageCoords.upLt[1] - 2
      }
    )

    paletteBlockCanvas = scaleCanvas(paletteBlockCanvas, 1/8)

    let buffer = null
    let filetype = "png"
    buffer = paletteBlockCanvas.toBuffer(`image/${filetype}`)
    fs.writeFileSync(
      fileFuncs.getAPath(
        [
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output"
        ],
        `${this.file_slug}-${imageID}.${filetype}`
      ),
      buffer
    )

    const palData = paletteBlockCanvas
      .getContext("2d")
      .getImageData(
        0,
        0,
        paletteBlockCanvas.width,
        paletteBlockCanvas.height
      )
      .data

    let paletteNames = JSON.parse(JSON.stringify(this.paletteNames))
    paletteNames.pop()
    paletteNames.push("death","crystalFlash","fileSelect","auxiliary")
    let i = 0
    for (let paletteID of paletteNames) {
      console.log(`      Extracting Palette: ${paletteID}`)
      this.palettes[paletteID] = await extractPaletteData(i++)
    }
  }
}
