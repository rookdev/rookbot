
// Helpers
const {
  makeCanvas,
  copyCanvas,
  scaleCanvas,
  saveCanvas,
  swapCanvas,
  expandCanvas
} = require('../utils/canvas')
const fileFuncs = require('../utils/fs/fileFuncs')
const stringFuncs = require('../../../../primitives/stringFuncs')

class SpriteData {
  constructor(loader=null) {
    this.metadata = {}                // Sprite Name, Author Name
    this.file_slug = null             // Slug for filenames
    this.consoleID = null             // Console ID
    this.gameID = null                // Game ID
    this.spriteID = null              // Sprite ID
    this.paletteNames = []            // Palette Names
    this.data = []                    // ImageData buffer
    this.pixels = []                  // Binary Pixels
    this.palettes = {}                // Binary Palettes
    this.CONSOLE_RESOURCE_PATH = null // Console Path
    this.SPRITE_RESOURCE_PATH = null  // Sprite Path

    if (loader) {
      for (let key of Object.keys(loader)) {
        this[key] = loader[key]
      }
    }
  }

  async applyPalette(canvas, paletteID) {
    // Apply palette
    // FIXME: Get Gloves option (secondary palette modifier)
    // this.getPalette(string: paletteID | string[]: paletteIDs)
    // Default just gets this.palettes[paletteID]
    // Z3Link gets this.palettes[paletteID] and swaps in this.palettes.gloves[x] accordingly
    let basePalette = this.palettes[this.paletteNames[0]]
    let newPalette = this.palettes[paletteID]
    canvas = swapCanvas(canvas, basePalette, newPalette)

    return canvas
  }

  async wrapUp() {
    let gameManifest = await fileFuncs.getSpriteSomethingResource(
      `${this.consoleID}/${this.gameID}/manifests/manifest.json`
    )
    if (gameManifest) {
      for (let [_, spriteData] of Object.entries(gameManifest)) {
        if (spriteData["folder name"] == this.spriteID) {
          if (spriteData?.input?.png?.dims) {
            this.input = {
              png: spriteData.input.png.dims
            }
          }
        }
      }
    }

    this.SPRITE_RESOURCE_PATH = fileFuncs.getAPath(
      [
        this.CONSOLE_RESOURCE_PATH,
        this.gameID,
        this.spriteID
      ]
    )
  }

  async readFile() {
    throw Error(`SpriteFile:readFile() Must be overridden`)
  }

  async getOCR() {
    return {
      "sprite.name":        "Untitled",
      "author.name":        "Unknown",
      "author.name-short":  "Unknown"
    }
  }

  async getLayout() {
    throw Error(`SpriteFile:getLayout() Must be overridden`)
  }

  async getPalettes() {
    throw Error(`SpriteFile:getPalettes() Must be overridden`)
  }

  async getAnimations() {
    // throw Error(`SpriteFile:getAnimations() Must be overridden`)
  }

  async postLoadProcessing() {
    // do nothing
  }

  async exportAs(filext) {
    if (filext.startsWith('.')) {
      filext = filext.substring(1)
    }
    if (filext == "png") {
      console.warn(`  !Already exported as ${filext}`)
    } else {
      console.warn(`SpriteFile:exportAs() Must be overridden for ${filext}`)
    }
  }

  async renderFinals(canvas=null, finalOpts={}) {
    if (!canvas) { return null }

    let finalCanvas = copyCanvas(canvas)

    if (finalOpts?.scale) {
      finalCanvas = scaleCanvas(finalCanvas, finalOpts.scale)
    }
    if (finalOpts?.expand) {
      let w       = finalOpts?.expand?.size[0]
      let h       = finalOpts?.expand?.size[1]
      let center  = finalOpts?.expand?.center
      finalCanvas = expandCanvas(
        finalCanvas,
        {
          w,
          h,
          center
        }
      )
    }

    return finalCanvas
  }

  async renderFrame(frameOpts={}) {
    if (!frameOpts?.direction) {
      frameOpts.direction = Object.keys(this.animationsData[frameOpts.animationID])[0]
    }

    console.log(`   ${Object.getPrototypeOf(this)?.constructor?.name} Render Frame: ${frameOpts?.animationID}:${frameOpts?.direction}:${frameOpts?.frameID}, [${frameOpts?.palette}]`)

    let tiles = this.animationsData[frameOpts?.animationID][frameOpts?.direction][frameOpts?.frameID].tiles

    let frameCanvas = makeCanvas(16,22)

    for (let tile of tiles) {
      let tileCanvas = await this.renderImage({imageID: tile.image})
      if (tileCanvas) {
        frameCanvas
          .getContext("2d")
          .drawImage(
            tileCanvas,
            ...[0,0,tileCanvas.width,tileCanvas.height],
            ...[...tile.pos,tileCanvas.width,tileCanvas.height]
          )
      }
    }

    let forcedPalettes = [
      { "contains": "Bunny", "palette": "bunny" },
      { "contains": "file_select", "palette": "fileSelect" }
    ]

    if (frameOpts?.animationID.contains("Bunny")) {
      frameOpts.paletteID = "bunny"
    }

    if (frameOpts?.palette) {
      frameCanvas = await this.applyPalette(frameCanvas, frameOpts?.palette)
    }

    return frameCanvas
  }

  async saveFrame(frameOpts={}, extra=null) {
    let frameCanvas = await this.renderFrame(frameOpts, extra)

    frameCanvas = await this.renderFinals(frameCanvas, frameOpts)

    let imageFilename = [this.file_slug]
    imageFilename.push(frameOpts?.animationID)
    imageFilename.push(frameOpts?.direction)
    imageFilename.push(frameOpts?.frameID)
    imageFilename.push(frameOpts?.palette)

    if (extra) {
      if (extra == "SPOILER_") {
        imageFilename.unshift(extra)
      } else {
        imageFilename.push(extra)
      }
    }

    imageFilename = imageFilename.filter(ele => ele)
    imageFilename = imageFilename.join('-') + ".png"

    saveCanvas(
      frameCanvas,
      fileFuncs.getAPath(
        [
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output"
        ],
        imageFilename
      )
    )

    return imageFilename
  }

  async renderImage(imgOpts={}) {
    if (imgOpts?.imageID?.contains("file_select_head")) {
      imgOpts.palette = null
    }

    console.log(`   ${Object.getPrototypeOf(this)?.constructor?.name} Render Image: ${imgOpts?.imageID}, [${imgOpts?.palette}]`)

    const imageSpecs = this.layoutData.images[imgOpts?.imageID]

    if (!imageSpecs) {
      // console.log(`   PNGZ3Link Render Image: ${imgOpts?.imageID} not found!`)
      return
    }

    let renderCanvas = copyCanvas(
      this.baseSheet,
      {
        x: imageSpecs.coords.upLt[0],
        y: imageSpecs.coords.upLt[1],
        w: imageSpecs.coords.w,
        h: imageSpecs.coords.h
      }
    )

    if (imgOpts?.palette) {
      renderCanvas = await this.applyPalette(renderCanvas, imgOpts?.palette)
    }

    return renderCanvas
  }

  async saveImage(imgOpts={}, extra=null) {
    console.log(`  ${Object.getPrototypeOf(this)?.constructor?.name} Save Image:    ${imgOpts?.imageID}, [${imgOpts?.palette}], ${extra}`)
    let exportCanvas = await this.renderImage(imgOpts)

    if (!exportCanvas) {
      console.log(`  ${Object.getPrototypeOf(this)?.constructor?.name} Save Image:    ${imgOpts?.imageID} not rendered!`)
      return
    }

    exportCanvas = await this.renderFinals(exportCanvas, imgOpts)

    let imageFilename = [this.file_slug]
    imageFilename.push(imgOpts?.imageID)
    imageFilename.push(imgOpts?.paletteID)

    let filetype = "png"

    if (extra) {
      if (extra == "SPOILER_") {
        imageFilename.unshift(extra)
      } else {
        imageFilename.push(extra)
      }
    }

    imageFilename = imageFilename.filter(ele => ele)

    imageFilename = imageFilename.join('-') + "." + filetype

    saveCanvas(
      exportCanvas,
      fileFuncs.getAPath(
        [
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output"
        ],
        imageFilename
      )
    ) 

    return imageFilename
  }

  async saveSet(setOpts={}, extra=null) {
    let consoleMessage = `  ${Object.getPrototypeOf(this)?.constructor?.name} Save Set: `
    if (setOpts?.animationID) {
      consoleMessage += setOpts.animationID
      consoleMessage += ":" + setOpts?.direction
      consoleMessage += ", "
    } else if (setOpts?.imageID) {
      consoleMessage += setOpts.imageID + ", "
    }
    consoleMessage += `[${setOpts.palettes}], `
    consoleMessage += `${extra}`
    console.log(consoleMessage)

    let w = 0
    let h = 0

    let imageIDs = setOpts?.imageID ?? setOpts?.animationID ?? []
    if (typeof imageIDs == "string") {
      imageIDs = [imageIDs, imageIDs, imageIDs]
    }

    if (setOpts?.animationID) {
      let className = Object.getPrototypeOf(this)?.constructor?.name
      switch(className) {
        case "SPRSpriteData":
        case "ZSPRSpriteData":
        case "PNGZ3Link":
          w = 16 * setOpts?.palettes?.length
          h = 22
          break
        case "PNGM3Samus":
          w = 34 * setOpts?.palettes?.length
          h = 58
          break
      }
    } else if (setOpts?.imageID) {
      w = this.layoutData.images[setOpts.imageID[0]].coords.w * setOpts.palettes.length
      h = this.layoutData.images[setOpts.imageID[0]].coords.h
    }

    let setCanvas = makeCanvas(w, h)
    let x = 0
    let i = 0
    for (let paletteID of setOpts?.palettes) {
      let anime = null
      let animeOpts = JSON.parse(JSON.stringify(setOpts))
      delete animeOpts.palettes
      animeOpts.palette = paletteID
      delete animeOpts.scale
      animeOpts.imageID = imageIDs[i]

      if (animeOpts?.animationID) {
        anime = await this.renderFrame(animeOpts)
      } else if (animeOpts?.imageID) {
        anime = await this.renderImage(animeOpts)
      }
      if (anime) {
        setCanvas
          .getContext("2d")
          .drawImage(
            anime,
            ...[0, 0, anime.width, anime.height],
            ...[x, 0, anime.width, anime.height]
          )
        x += anime.width
      }
      i++
    }

    setCanvas = await this.renderFinals(setCanvas, setOpts)

    let imageFilename = [this.file_slug]
    imageFilename.push(setOpts?.animationID)
    imageFilename.push(setOpts?.direction)
    imageFilename.push(setOpts?.frameID)
    imageFilename.push(setOpts?.imageID)
    imageFilename.push("set")

    if (extra) {
      if (extra == "SPOILER_") {
        // Mark as Spoiler
        // FIXME: Expand to 4:3
        imageFilename.unshift(extra)
      } else {
        imageFilename.push(extra)
      }
    }

    imageFilename = imageFilename.filter(ele => ele)

    imageFilename = imageFilename.join('-') + ".png"

    saveCanvas(
      setCanvas,
      fileFuncs.getAPath(
        [
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output"
        ],
        imageFilename
      )
    )

    return imageFilename
  }
}

exports.SpriteData = SpriteData
