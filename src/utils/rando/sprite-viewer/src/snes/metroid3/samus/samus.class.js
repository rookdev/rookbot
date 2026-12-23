// My Classes
const { Metroid3 } = require('../metroid3.class')

// My Helpers
const {
  makeCanvas,
  cropCanvas,
  scaleCanvas,
  saveCanvas
} = require('../../../utils/canvas')
const globalFuncs = require('../../../../../../primitives/globalFuncs')
const stringFuncs = require('../../../../../../primitives/stringFuncs')
const fileFuncs = require('../../../utils/fs/fileFuncs')

// Installed Modules
const { createWorker } = require('tesseract.js')

// Native Modules
const fs = require('fs')

module.exports = class M3Samus extends Metroid3 {
  constructor(loader=null) {
    super(loader)

    this.spriteID = "samus"

    this.paletteNames = [
      "power",
      "varia",
      "gravity",
      "gty"
    ]
    this.wrapUp()
  }

  async buildPalettesFromCanvas(canvas) {
    let palettes = {}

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
      palettes[paletteID] = await extractPaletteData(i++)
    }

    return palettes
  }

  async getLayout() {
    let layoutData = await fileFuncs.getSpriteSomethingResource(
      `${this.consoleID}/${this.gameID}/${this.spriteID}/manifests/layout.json`
    )

    for (let key of [
      "$schema",
      "comment",
      "dma_sequence"
    ]) {
      delete layoutData[key]
    }

    let i = 0
    let y = 1
    let moo = {}
    let rowDatas = []
    moo.midSheet = this.input.png[0] / 2
    let begRows = {
       '1': [332,  58],
       '7': [ 98, 142],
      '42': [ 98,2024]
    }
    console.log(`      Calculating Row Data`)
    for (let layoutRow of layoutData.layout) {
      let j = 0
      let widest = 0
      let tallest = 0
      let rowWidth = 0
      for (let imageID of layoutRow) {
        let imageData = layoutData.images[imageID]
        let imageDims = imageData?.dimensions
        if (!imageDims) {
          // console.log(`${imageID} has no Dims! Checking parent.`)
          if (imageData?.parent) {
            let parentID = imageData.parent
            // console.log(`Parent for  '${imageID}' is '${parentID}'`)
            let parent = layoutData.images[parentID]
            while (parent?.parent) {
              let ancestorID = parent.parent
              // console.log(`Parent for  '${parentID}' is '${ancestorID}'`)
              parentID = ancestorID
              parent = layoutData.images[parentID]
            }
            if (parent) {
              if (parent?.dimensions) {
                imageDims = parent.dimensions
                layoutData.images[imageID].dimensions = parent.dimensions
                // console.log(`Ancestor of '${imageID}' is '${parentID}'`)
              }
            }
          }
        }
        if (imageDims) {
          let [iX,iY,iW,iH] = imageDims
          let w = Math.abs(iX) + iW
          let h = Math.abs(iY) + iH

          if (imageID == "palette_block") {
            w *= 8
            h *= 8
          }

          rowWidth += w
  
          if (w > widest) {
            widest = w
          }
          if (h > tallest) {
            tallest = h
          }
  
          moo.widest = widest
          moo.tallest = tallest
        }
        j++
      }
      rowDatas[i] = {
        numImages: layoutRow.length,
        width: rowWidth,
        widest: widest,
        tallest: tallest,
        origin: [moo.midSheet - (rowWidth / 2), y]
      }
      if (begRows[i]) {
        rowDatas[i].origin = begRows[i]
      }
      i++
    }

    console.log(`      Updating Image Manifests`)
    i = 0
    for (let layoutRow of layoutData.layout) {
      let j = 0
      let rowData = rowDatas[i]
      for (let imageID of layoutRow) {
        let imageData = layoutData.images[imageID]
        if (imageData.dimensions) {
          let w = Math.abs(imageData.dimensions[0]) + imageData.dimensions[2]
          let h = Math.abs(imageData.dimensions[1]) + imageData.dimensions[3]
          if (imageData.scale) {
            w *= imageData.scale
            h *= imageData.scale
          }
          let upLt = [
            rowData.origin[0] + (j * (rowData.widest + (layoutData["border_size"] * 2)))+1,
            rowData.origin[1]+1
          ]
          if (imageID == "morphball_stand_right") {
            upLt[1] += 8
          }
          let dnRt = [
            upLt[0] + w + (layoutData["border_size"] * 2),
            upLt[1] + h + (layoutData["border_size"] * 2)
          ]
          let coords = {
            upLt: upLt,
            dnRt: dnRt,
            w: w,
            h: h
          }
          layoutData.images[imageID].coords = coords
          let rowReport = null
          // rowReport     =  0 // Palette Block
          // rowReport     =  1 // File Select
          // rowReport     =  7 // Elevator
          // rowReport     = 42 // Morph
          if (rowReport && (i == rowReport)) {
            // console.log(imageData)
            console.log(`     [${[i,j].map(e=>(e+"").padStart(3))}], (${coords.upLt.map(e=>(e+"").padStart(4))}), (${coords.dnRt.map(e=>(e+"").padStart(4))}), ${imageID}`)
            // console.log(rowDatas[i])
          }
        }
        j++
      }
      moo.rowWidth  = rowDatas[i].width   + (rowDatas[i].numImages * (layoutData["border_size"] * 2))
      moo.rowHeight = rowDatas[i].tallest + (layoutData["border_size"] * 2)
      i++
    }

    this.layoutData = layoutData
  }

  async renderPaletteBlock() {
    let pixels = []
    for (let [paletteID, palette] of Object.entries(this.palettes)) {
      palette = JSON.parse(JSON.stringify(palette))
      if ([
        "gty" // Gty doesn't have a home yet
      ].includes(paletteID)) { continue }
      pixels.push(...palette)
    }

    let paletteBlockCanvas = makeCanvas(15,7)
    let paletteBlockCanvasCTX = paletteBlockCanvas.getContext("2d")
    let imageData = paletteBlockCanvasCTX.createImageData(paletteBlockCanvas.width, paletteBlockCanvas.height)
    imageData.data.set(pixels.flat())
    paletteBlockCanvasCTX.putImageData(imageData,0,0)

    paletteBlockCanvas = scaleCanvas(paletteBlockCanvas, 8)

    return paletteBlockCanvas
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
  
  async exportAsRDC() {
    console.log(`M3Samus:exportAsRDC(): NYI`)
  }
  async exportAsZSPR() {
    console.log(`M3Samus:exportAsZSPR(): Not Applicable`)
  }

  async postLoadProcessing() {
    let paletteIntervals = {}
    let i = 0
    for (let [paletteID, palette] of Object.entries(this.palettes)) {
      paletteIntervals[paletteID] = [i * palette.length, (i+1) * palette.length]
      i++
    }
    for (let [imageID, imageData] of Object.entries(this.layoutData.images)) {
      if (imageData["import palette interval"]) {
        if (imageData["import palette interval"][0] > 0) {
          let thisInterval = imageData["import palette interval"]
          for (let [paletteID, interval] of Object.entries(paletteIntervals)) {
            if (
              (interval[0] == thisInterval[0]) &&
              (interval[1] == thisInterval[1])
            ) {
              this.layoutData.images[imageID].palette = paletteID
            }
          }
        }
      }
    }
  }
}
