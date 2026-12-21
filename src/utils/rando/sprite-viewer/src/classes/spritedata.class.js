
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

// Modules
const path = require('path')
const fs = require('fs')

class SpriteData {
  constructor(loader=null) {
    this.metadata = {}                // Sprite Name, Author Name
    this.file_slug = null             // Slug for filenames
    this.consoleID = null             // Console ID
    this.gameID = null                // Game ID
    this.spriteID = null              // Sprite ID
    this.spriteVersion = null         // Sprite Version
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

  async renderPaletteBlock() {
    // throw Error(`SpriteFile:renderPaletteBlock() Must be overridden`)
  }

  async postLoadProcessing() {
    // do nothing
  }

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

  async showEquivs(start=null, end=null, le=null) {
    let decStr = ""
    let hexStr = ""

    if (start || (start == 0)) {
      decStr += `$${start}`
      let hex = start.toString(16).toUpperCase().padStart(4,'0')
      if (le) {
        hex = (hex.match(/.{2}/g) || []).reverse().join("");
      }
      hexStr += `0x${hex}`
    }

    if (end) {
      decStr += `-$${end}`
      let hex = end.toString(16).toUpperCase().padStart(4,'0')
      if (le) {
        hex = (hex.match(/.{2}/g) || []).reverse().join("");
      }
      hexStr += `-0x${hex}`
    }

    if (!end) {
      decStr = `[${decStr}]`
      hexStr = `[${hexStr}]`
    } else {
      decStr = `(${decStr})`
      hexStr = `(${hexStr})`
    }

    return decStr + ' ' + hexStr
  }

  async writeString(label, str, offset, destination, opts=null) {
    let oldPtr = offset + 0

    let wide = opts?.wide && opts.wide
    let nullTerm = opts?.nullTerm && opts.nullTerm
    if (nullTerm) { str += "\0" }
    for (let i = 0; i < str.length; i++) {
      destination[`setUint${wide?16:8}`](offset,str.charCodeAt(i),true)
      offset += (wide ? 2 : 1)
    }
    // console.log(` Wrte ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label}]`)
    // console.log(`  "${str}"`)
    // console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)

    return offset
  }
  async writeBytes(label, data, offset, destination, dataType, le) {
    let oldPtr = offset + 0

    if (dataType) {
      let LE = le
      destination[`setUint${dataType}`](offset, data, LE)
      offset += dataType / 8
      // console.log(` Wrte ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label}]`)
      if ((data.length < 18) || true) {
        if (parseInt(data)) {
          // console.log(`  ` + (await this.showEquivs(data, null, le)))
        } else {
          // console.log(`  ` + data)
        }
      }
      // console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)
    }

    return offset
  }
  async writeVBytes(label, data, offset, destination) {
    let oldPtr = offset + 0
    if (Object.getPrototypeOf(data).constructor.name == "Object") {
      let i = 0
      for (let [pieceLabel, piece] of Object.entries(data)) {
        offset += piece.length
        // console.log(` Wrte ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label} (${pieceLabel}) [${i++}]]`)
        destination.set(piece, oldPtr)
        // console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)
        oldPtr = offset
      }
    } else {
      offset += data.length
      // console.log(` Wrte ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label}]`)
      destination.set(data, oldPtr)
      // console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)
    }

    return offset
  }

  async exportAsRDC() {
    let sprPixels = await this.getBinaryPixels()
    let sprPalettes = await this.getBinaryPalettes()

    let pixelMsg    = `Pixels:   ${sprPixels.length} [${0x7000}]    ` + ((sprPixels.length == 0x7000) ? "Y" : "N")
    let paletteMsg  = `Palettes:   ${(sprPalettes.length+"").padStart(3)} [${0x78}, ${0x7C}] ` + (((sprPalettes.length == 0x78) || (sprPalettes.length == 0x7C)) ? "Y" : "N")
    // console.log(pixelMsg)
    // console.log(paletteMsg)

    let metaData = JSON.stringify(
      {
        "title": this.metadata["sprite.name"],
        "author": this.metadata["author.name"]
      }
    )
    let metaBlock = Buffer.from([0])
    metaBlock = Buffer.concat([metaBlock,Buffer.from([0x38])])
    metaBlock = Buffer.concat([metaBlock,Buffer.from([0])])
    metaBlock = Buffer.concat([metaBlock,Buffer.from([0])])
    metaBlock = Buffer.concat([metaBlock,Buffer.from([0])])
    metaBlock = Buffer.concat([metaBlock,Buffer.from(metaData, "utf-8")])

    // Create Directory
    // Collect (type & data) and count blocks
    let blocks = [
      {
        label:    "Meta Block",
        type:     0x00,
        location: 0x00,
        data:     metaBlock
      },
      {
        label:    "Link Block",
        type:     0x01,
        location: 0x00,
        data:     { "Sprite Data": sprPixels, "Palette Data": sprPalettes }
      }
    ]

    // Header:            18
    // Version:            1
    // Number of Blocks:   4
    const headerLength = 18 + 1 + 4

    // Blocks
    //  Type:              4
    //  Location:          4
    const directoryLength = blocks.length * (4 + 4)

    const authorShortLength = this.metadata["author.name-short"].length

    // Blocks Length
    let blocksLength = 0
    for (let block of blocks) {
      if (Object.getPrototypeOf(block.data).constructor.name == "Object") {
        for (let [pieceLabel, piece] of Object.entries(block.data)) {
          // console.log(`${block.label}: ${pieceLabel}: Many Datas: ${headerLength+directoryLength+blocksLength}-${headerLength+directoryLength+blocksLength+piece.length-1}`)
          blocksLength += piece.length
        }
      } else {
        // console.log(`${block.label}: A Data: ${headerLength+directoryLength+blocksLength}-${headerLength+directoryLength+blocksLength+block.data.length-1}`)
        blocksLength += block.data.length
      }
    }

    const projectedEnd = headerLength + directoryLength + authorShortLength + blocksLength

    console.log(`RDC Length: ${await this.showEquivs(projectedEnd)}`)
    const rdcBuffer = new ArrayBuffer(projectedEnd)
    const rdcView = new DataView(rdcBuffer)
    let offset  = 0

    // Header: RETRODATACONTAINER
    // 18 bytes
    offset = await this.writeString(
      "RDC Header",
      "RETRODATACONTAINER",
      offset,
      rdcView
    )

    // RDC Version Number
    // 1 byte, 8bit
    offset = await this.writeBytes(
      "RDC Version Number",
      0x01,
      offset,
      rdcView,
      "8"
    )

    // Number of RDC Blocks
    // 4 bytes, 32bit
    offset = await this.writeBytes(
      "Number of RDC Blocks",
      blocks.length,
      offset,
      rdcView,
      "32",
      true
    )

    // Calculate Block Locations
    let i = 0
    let fakePtr = offset + authorShortLength
    //          Blocks Amount * (Type + Location)
    fakePtr += (blocks.length * (4 + 4))
    for (let block of blocks) {
      // RDC Block Location
      if (i == 0) { fakePtr++ } else { fakePtr-- }
      blocks[i].location = fakePtr
      if (Object.getPrototypeOf(block.data).constructor.name == "Object") {
        for (let [label, piece] of Object.entries(block.data)) {
          fakePtr += piece.length
        }
      } else {
        fakePtr += block.data.length
      }
      i++
    }

    // Output Block Types & Locations
    i = 0
    for (let block of blocks) {
      // RDC Block Type
      // 4 bytes, 32bit
      offset = await this.writeBytes(
        `[${i}] Type: '${block.label}'`,
        block.type,
        offset,
        rdcView,
        "32",
        true
      )
      // RDC Block Location
      // 4 bytes, 32bit
      offset = await this.writeBytes(
        `[${i}] Location: '${block.label}'`,
        block.location,
        offset,
        rdcView,
        "32",
        true
      )
      i++
    }

    // Author Name
    offset = await this.writeString(
      "Author Name",
      this.metadata["author.name-short"],
      offset,
      rdcView
    )

    const uint8View = new Uint8Array(rdcBuffer)

    // Output Block Datas
    i = 0
    for (let block of blocks) {
      // RDC Block Data
      offset = await this.writeVBytes(
        `[${i}] Data: '${block.label}'`,
        block.data,
        offset,
        uint8View
      )
      i++
    }

    console.log(` End ByteIndex:  ${await this.showEquivs(offset)}`)

    console.log(pixelMsg)
    console.log(paletteMsg)

    let filename = this.file_slug
    if (this.spriteVersion) { filename += `.${this.spriteVersion}` }
    filename += ".rdc"    
    fs.writeFileSync(
      path.join(
        this.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(rdcBuffer)
    )
  }

  async exportAs(filext) {
    if (filext.startsWith('.')) {
      filext = filext.substring(1)
    }
    switch(filext) {
      case "png":
        console.warn(`  !Already exported as ${filext}`)
        break
      default:
        await this[`exportAs${filext.toUpperCase()}`]()
        break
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
      if (setOpts.palettes.includes("yellow")) {
        if (!this.supportsYellowMail) {
          delete setOpts.palettes[setOpts.palettes.indexOf("yellow")]
          setOpts.palettes = setOpts.palettes.filter(ele => ele)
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
