// My Helpers
const stringFuncs = require('../../../../../primitives/stringFuncs')
const fileFuncs = require('../../utils/fs/fileFuncs')
const {
  makeCanvas,
  copyCanvas,
  scaleCanvas,
  saveCanvas,
  swapCanvas,
  expandCanvas
} = require('../../utils/canvas')

// Native Modules
const path = require('path')
const fs = require('fs')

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

class SpriteData {
  constructor(loader=null) {
    // All Sprites; from Loader
    this.file_slug              = null
    this.spriteVersion          = null
    this.consoleID              = null
    this.gameID                 = null
    this.spriteID               = null
    this.CONSOLE_RESOURCE_PATH  = null

    // Later; from Sprite-specific class
    this.input                = null
    this.pixels               = null
    this.palettes             = null
    this.paletteNames         = null
    this.layoutData           = null
    this.animationsData       = null
    this.baseSheet            = null
    this.SPRITE_RESOURCE_PATH = null

    // Z3Link-specific
    this.supportsYellowMail = null

    if (loader) {
      for (let key of [
        "file_slug",
        "spriteVersion",
        "consoleID",
        "gameID",
        "spriteID",
        "CONSOLE_RESOURCE_PATH"
      ]) {
        this[key] = loader[key]
      }
    }
  }

  async applyPalette(canvas, paletteID) {
    // Apply palette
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

  async getAnimations() {
    // throw Error(`SpriteFile:getAnimations() Must be overridden`)
  }

  async renderPaletteBlock() {
    // throw Error(`SpriteFile:renderPaletteBlock() Must be overridden`)
  }

  async postLoadProcessing() {
    // do nothing
  }

  // Blocks to SPR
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

  // Blocks to Pixels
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

  // RGBA -> BGR
  async convertRGBAArrayToBGR(c) {
    // RGBA -> BGR Dec
    // AI Disclosure: Duck.ai wrote this, seems legit
    let bgr =
      (Math.floor(c[0] / 8) & 31) |
      ((Math.floor(c[1] / 8) & 31) << 5) |
      ((Math.floor(c[2] / 8) & 31) << 10);

    // I wrote the rest
    // Dec -> Hex, pad to 4 places
    bgr = bgr.toString(16).padStart(4,'0')

    // Split into 2 single bytes
    bgr = bgr.match(/.{1,2}/g).map(h => parseInt(h,16))

    // Reverse
    bgr = bgr.reverse()

    return bgr
  }

  // BGR -> RGBA
  async convertBGRToRGBAArray(bgr) {
    const rgba = []
    rgba[0] = (bgr % 32) * 8                             // R
    rgba[1] = (Math.floor(bgr /   32) % 32) * 8          // G
    rgba[2] = (Math.floor(bgr / 1024) % 32) * 8          // B
    rgba[3] = bgr != 0 ? 255 : 0 // Black is Transparent // A

    return rgba
  }

  // Binary Palettes -> RGBA Palettes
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

  async exportAs(filext, metadata) {
    if (filext.startsWith('.')) {
      filext = filext.substring(1)
    }
    filext = filext.toLowerCase()

    if (filext == "png") {
      console.warn(`  !Already exported as ${filext}`)
    } else {
      let supportedTypes = Object.getOwnPropertyNames(
        Object.getPrototypeOf(this)
      )
      .filter(
        k =>
          k.startsWith("exportAs")
      )
      .map(
        e =>
          e.replace("exportAs","").toLowerCase()
      )
      if (supportedTypes.includes(filext)) {
        console.log(`  Exporting as ${filext.toUpperCase()}`)
        await this[`exportAs${filext.toUpperCase()}`](metadata)
      } else {
        console.log(`  ${Object.getPrototypeOf(this).constructor.name}:exportAs${filext.toUpperCase()}(): NYI`)
      }
    }
  }

  async exportPalette() {
    let palData = await this.getBinaryPalettes()

    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".palette"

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
  async exportTextPalette(mode="pdn", metadata) {
    let lines = []
    let line = ""
    if (mode == "aspr") {
      lines.push("---")
      for (let [paletteID, palette] of Object.entries(this.palettes)) {
        lines.push(`${paletteID}:`)
        let i = 0
        for (let pixel of palette) {
          line = `    col${i.toString(16).toUpperCase()}: (${pixel.slice(0,3).join(', ')})`
          lines.push(line)
          i++
        }
      }
    } else if (mode == "gimp") {
      let paletteID = this.paletteNames[0]
      let palette = this.palettes[paletteID]
      lines.push("GIMP Palette")
      let meta = [
        ["Base Sprite Name", this.spriteID],
        ["Base Palette Name", paletteID],
        ["Base Game Name", `${this.consoleID}/${this.gameID}`],
        ["Custom Sprite Name", metadata["sprite.name"]],
        ["Author", metadata["author.name"]],
        ["Columns", "0"]
      ]
      for (let [label, value] of meta) {
        lines.push((label+":").padEnd(20) + value)
      }
      lines.push("#")
      for (let pixel of palette) {
        lines.push(pixel.slice(0,3).map(e => (e+"").padStart(3)).join(' '))
      }
    } else if (mode == "jasc") {
      let paletteID = this.paletteNames[0]
      let palette = this.palettes[paletteID]
      lines.push("JASC-PAL")
      lines.push("0100")
      lines.push("16")
      for (let pixel of palette) {
        lines.push(pixel.slice(0,3).join(' '))
      }
    } else if (mode == "pdn") {
      let paletteID = this.paletteNames[0]
      let palette = this.palettes[paletteID]
      lines.push(
...`; paint.net Palette File
; Lines that start with a semicolon are comments
; Colors are written as 8-digit hexadecimal numbers: aarrggbb
; For example, this would specify green: FF00FF00
; The alpha ('aa') value specifies how transparent a color is. FF is fully opaque, 00 is fully transparent.
; A palette must consist of ninety six (96) colors. If there are less than this, the remaining color
; slots will be set to white (FFFFFFFF). If there are more, then the remaining colors will be ignored.
;`.split("\n")
      )
      let meta = [
        ["Base Sprite Name", this.spriteID],
        ["Base Palette Name", paletteID],
        ["Base Game Name", `${this.consoleID}/${this.gameID}`],
        ["Custom Sprite Name", metadata["sprite.name"]],
        ["Author", metadata["author.name"]]
      ]
      for (let [label, value] of meta) {
        lines.push(('; ' + label+":").padEnd(20+2) + value)
      }
      for (let pixel of palette) {
        lines.push("FF" + pixel.slice(0,3).map(e => e.toString(16).padStart(2,'0').toUpperCase()).join(''))
      }
      for (let i = 0; i < 96-16; i++) {
        lines.push("FF"+"FFFFFF")
      }
    }

    if (lines.length > 0) {
      lines.push("")
      let filename = this.file_slug
      if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
      filename += `.palette-${mode}`

      fs.writeFileSync(
        path.join(
          this.SPRITE_RESOURCE_PATH.replace("app","user"),
          "sheets",
          "output",
          "binaries",
          filename
        ),
        lines.join("\n")
      )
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

    // console.log(`   ${Object.getPrototypeOf(this)?.constructor?.name} Render Frame: ${frameOpts?.animationID}:${frameOpts?.direction}:${frameOpts?.frameID}, [${frameOpts?.palette}]`)

    let tiles = this.animationsData[frameOpts?.animationID][frameOpts?.direction][frameOpts?.frameID].tiles

    let frameCanvas = makeCanvas(16,22)

    for (let tile of tiles.toReversed()) {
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
    imageFilename = imageFilename.join('-')
    if (this.spriteVersion) { imageFilename += `.${this.spriteVersion}` }
    imageFilename += ".png"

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

    // console.log(`   ${Object.getPrototypeOf(this)?.constructor?.name} Render Image: ${imgOpts?.imageID}, [${imgOpts?.palette}]`)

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

    imageFilename = imageFilename.join('-')
    if (this.spriteVersion) { imageFilename += `.${this.spriteVersion}` }
    imageFilename += "." + filetype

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

    if (setOpts?.palettes) {
      // console.log("Got Selected Palettes!")
      if (setOpts.palettes.includes("yellow")) {
        // console.log("Includes Yellow!")
        if (!this.supportsYellowMail) {
          // console.log("We don't support Yellow, delete it!")
          delete setOpts.palettes[setOpts.palettes.indexOf("yellow")]
          // console.log(setOpts.palettes)
          setOpts.palettes = setOpts.palettes.filter(ele => ele)
          // console.log(setOpts.palettes)
        }
      }
    }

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
      if (
        `${this.consoleID}/${this.gameID}/${this.spriteID}` == "snes/zelda3/link"
      ) {
        className = "ZSPRSpriteData"
      }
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

    imageFilename = imageFilename.join('-')
    if (this.spriteVersion) { imageFilename += `.${this.spriteVersion}` }
    imageFilename += ".png"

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
