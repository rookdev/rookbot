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

class RDCFile extends Container {
  constructor(conOpts={}) {
    super(
      {
        headerFlagStr: "RETRODATACONTAINER"
      }
    )

    this.version = 0x01
  }

  async read(buffer, cb=null) {
    let spriteClassName = Object.getPrototypeOf(this)?.constructor?.name ?? "???"
    console.log(`    >${spriteClassName}`)

    // Read RDC into memory
    const data = new Uint8ClampedArray(buffer)

    let offset = 0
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
      "rdc.1.json"
    )

    // Read Header
    for (let [chunkLabel, chunkData] of Object.entries(manifest.header)) {
      readRes = await this.readBytes(
        chunkLabel,
        data,
        offset,
        chunkData.byteLen,
        chunkData?.le
      )
      offset = readRes[1]
      readRes = readRes[0]
      responses[chunkLabel] = readRes
    }

    responses["RDC Length"] = data.length

    // Check header, should be RETRODATACONTAINER
    // 4 bytes
    if (responses["RDC Header"] != String.fromCharCode(...this.headerFlag)) {
      throw new Error(`Not a valid RDC header: [${responses['RDC Header']}]`)
    }

    if (!("blocks" in responses)) {
      responses.blocks = []
    }

    // Read Directory
    for (let i = 0; i < responses["Number of RDC Blocks"]; i++) {
      responses.blocks[i] = {}
      let label = `[${i}] Type`
      readRes = await this.readBytes(
        label,
        data,
        offset,
        4,
        true
      )
      offset = readRes[1]
      readRes = readRes[0]
      responses.blocks[i].type = manifest.blockTypes[readRes+""]

      label = `[${i}] '${responses.blocks[i].type}' Location`
      readRes = await this.readBytes(
        label,
        data,
        offset,
        4,
        true
      )
      offset = readRes[1]
      readRes = readRes[0]
      responses.blocks[i].location = readRes
    }

    // Author Name
    for (let [chunkLabel, chunkData] of Object.entries(manifest.metadata)) {
      readRes = await this.readString(
        chunkLabel,
        data,
        offset,
        chunkData.byteLen,
        chunkData?.le
      )
      offset = readRes[1]
      readRes = readRes[0]
      responses[chunkLabel] = readRes

      this.metadata["author.name-short"] = readRes
    }

    // Read Block Datas
    for (let i = 0; i < responses["Number of RDC Blocks"]; i++) {
      let blockInfo = responses.blocks[i]
      let nextBlockInfo = responses.blocks[i+1]
      readRes = await this.readVBytes(
        `[${i}]: '${blockInfo.type}' Data`,
        data,
        blockInfo.location,
        nextBlockInfo?.location ? (nextBlockInfo.location - blockInfo.location) : responses["RDC Length"]
      )
      offset = readRes[1]
      readRes = readRes[0]
      responses.blocks[i].data = readRes
      responses.blocks[i].length = readRes.length

      if (responses.blocks[i].type == "MetaBlock") {
        let blockData = responses.blocks[i].data
        let metadata = String.fromCharCode(...blockData)
        metadata = metadata.substring(metadata.indexOf('{'))
        metadata = JSON.parse(metadata)
        this.metadata["sprite.name"] = metadata.title
        this.metadata["author.name"] = metadata.author
      }
      
      // Z3Link
      if (responses.blocks[i].type == "Z3Link") {
        this.consoleID = "snes"
        this.gameID = "zelda3"
        this.spriteID = "link"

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

        await this.sprite.wrapUp()

        // Get stuff for layout & animations
        for (let key of [
          "SPRITE_RESOURCE_PATH"
        ]) {
          this[key] = this.sprite[key]
        }

        // Get layout
        console.log(`     Get Layout Data`)
        await this.sprite.getLayout()

        let blockData   = responses.blocks[i].data

        let pixelsTargets = [
          0x7000
        ]
        let paletteTargets = [
          0x78,
          0x7C,
          150,
          154
        ]
        
        // Get pixels
        console.log(`     Getting Pixel DataSheet`)
        const sprData   = blockData.slice(0,pixelsTargets[0])
        const sprBlocks = await this.sprTo8x8Blocks(sprData)
        const sprPixels = await this.flattenBlocks(sprBlocks)
        if (!pixelsTargets.includes(sprPixels.lengths)) {}
        this.sprite.pixels = sprPixels
        
        // Get palettes
        const palData  = blockData.slice(pixelsTargets[0])
        const palCount = parseInt((palData.length - 4) / 30)
        console.log(`     Getting Palette Data [${palCount} full ones found]`)
        if (!paletteTargets.includes(palData.length)) {}
        this.sprite.palettes = await this.sprite.buildPalettesFromBinary(palData, palCount)

        // Get animations
        console.log(`     Getting Animations Data`)
        await this.sprite.getAnimations()

        // Get binary sheet
        console.log(`     Getting Binary Sheet`)
        if (this.sprite?.input?.png) {
          this.sprite.baseSheet = makeCanvas(...this.sprite.input.png)
          let reducedPixels = JSON.parse(JSON.stringify(this.sprite.pixels)).reduce((acc, cur) => {
            // FIXME: Z3Link-specific
            acc.push(...this.sprite.palettes.green[cur])
            return acc
          }, [])
          this.sprite.baseSheet = setCanvasImageData(this.sprite.baseSheet, reducedPixels)
        }

        // Copy over layoutData & animationsData
        for (let key of [
          "layoutData",
          "animationsData"
        ]) {
          this[key] = this.sprite[key]
        }
      }
    }

    console.log(`    <${spriteClassName}`)

    if (cb) { cb() }
    return this
  }

  async build(sprite, metadata) {
    let sprPixels = null
    let sprPalettes = null

    if (
      `${sprite.consoleID}/${sprite.gameID}/${sprite.spriteID}` == "snes/zelda3/link"
    ) {
      sprPixels = await sprite.getBinaryPixels()
      sprPalettes = await sprite.getBinaryPalettes()
    }

    let pixelsTargets = [
      0x7000
    ]
    let paletteTargets = [
      0x78,
      0x7C,
      150,
      154
    ]

    let pixelMsg    = `Pixels:   ${sprPixels.length} [${pixelsTargets.join(', ')}]    ` + ((pixelsTargets.includes(sprPixels.length)) ? "Y" : "N")
    let paletteMsg  = `Palettes:   ${(sprPalettes.length+"").padStart(3)} [${paletteTargets.join(', ')}] ` + ((paletteTargets.includes(sprPalettes.length)) ? "Y" : "N")
    // console.log(pixelMsg)
    // console.log(paletteMsg)

    let metaData = JSON.stringify(
      {
        "title": metadata["sprite.name"],
        "author": metadata["author.name"]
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

    const authorShortLength = metadata["author.name-short"].length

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

    let rdcSprite = {}
    if (Object.getPrototypeOf(this).constructor.name != "RDCSpriteData") {
      rdcSprite.headerFlagStr = "RETRODATACONTAINER"
      rdcSprite.version       = 0x01
    } else {
      // Use loaded .rdc
      rdcSprite.headerFlagStr = this.headerFlagStr
      rdcSprite.version       = this.version
    }

    // Header: RETRODATACONTAINER
    // 18 bytes
    offset = await this.writeString(
      "RDC Header",
      rdcSprite.headerFlagStr,
      offset,
      rdcView
    )

    let manifest = {}
    manifest = {
      "RDC Version Number":   { value: rdcSprite.version, byteLen: 1 },
      "Number of RDC Blocks": { value: blocks.length,     byteLen: 4, le: true }
    }

    for (let [chunkLabel, chunkData] of Object.entries(manifest)) {
      offset = await this.writeBytes(
        chunkLabel,
        chunkData.value,
        offset,
        rdcView,
        chunkData.byteLen,
        chunkData?.le
      )
    }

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
        for (let [_, piece] of Object.entries(block.data)) {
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
      manifest = {
        "Type":     { value: block.type,      byteLen: 4, le: true },
        "Location": { value: block.location,  byteLen: 4, le: true }
      }

      for (let [chunkLabel, chunkData] of Object.entries(manifest)) {
        offset = await this.writeBytes(
          `[${i}] ${chunkLabel}: '${block.label}'`,
          chunkData.value,
          offset,
          rdcView,
          chunkData.byteLen,
          chunkData?.le
        )
      }
      i++
    }

    // Author Name
    offset = await this.writeString(
      "Author Name",
      metadata["author.name-short"],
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

    return rdcBuffer
  }

  async save(sprite, metadata) {
    let rdcBuffer = await this.build(sprite, metadata)

    let filename = sprite.file_slug
    if (sprite.spriteVersion) { filename += `.${sprite.spriteVersion}` }
    filename += ".rdc"

    fs.writeFileSync(
      path.join(
        sprite.SPRITE_RESOURCE_PATH.replace("app","user"),
        "sheets",
        "output",
        "binaries",
        filename
      ),
      Buffer.from(rdcBuffer)
    )
  }
}

exports.RDCFile = RDCFile
