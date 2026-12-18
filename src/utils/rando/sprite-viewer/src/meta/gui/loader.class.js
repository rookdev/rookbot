// Classes
const PNGSpriteData   = require("../../classes/sprite/png/pngspritedata.class")
const SPRSpriteData   = require('../../snes/zelda3/link/sprspritedata.class')
const ZSPRSpriteData  = require('../../snes/zelda3/link/zsprspritedata.class')

// Helpers
const globalFuncs = require('../../../../../primitives/globalFuncs')
const fileFuncs = require('../../utils/fs/fileFuncs')

// Modules
const CRC32 = require('crc-32')
const path = require('path')

class Loader {
  constructor() {
    this.CONSOLE_RESOURCE_PATH = fileFuncs.getAPath(
      [
        "resources",
        "app",
        "snes"
      ]
    )
  }

  async readFile(fileparts, cb) {
    let data = null
    let ext = null
    let filename = null

    // URL
    if (fileparts[0] == "") {
      console.log(`   URL: ${fileparts[1]}`)
      data      = await fileFuncs.getAURL(fileparts[1],"binary")
      filename  = new URL(fileparts[1]).pathname.split("/").at(-1)
      ext       = filename.split('.').at(-1)
    } else {
      data      = await fileFuncs.getAFile(fileparts[0],fileparts[1],"binary")
      filename  = fileparts[1]
      ext       = fileparts[1].split(/\.(\w+?)$/)[1]
    }

    if (!ext) { return }

    // console.log(` Filepath: ${path.join(fileparts[0],fileparts[1])}`)
    console.log(`   Filename: ${filename}`)
    console.log(`   Ext:      ${ext}`)

    console.log(`   Detected: ${ext.toUpperCase()}`)
    switch(ext.toLowerCase()) {
      case "png":
        // PNG
        this.sprite = new PNGSpriteData(this)
        break
      case "spr":
        // SPR
        this.sprite = new SPRSpriteData(this)
        break
      case "zspr":
        // ZSPR
        this.sprite = new ZSPRSpriteData(this)
        break
    }

    this.sprite.CONSOLE_RESOURCE_PATH = this.CONSOLE_RESOURCE_PATH
    this.sprite.file_slug             = filename.split(path.sep).at(-1).split('.')[0]
    this.sprite.metadata              = fileparts[2] ?? {}

    if (globalFuncs.empty(this.sprite.metadata)) {
      this.sprite.metadata = {}
    }

    this.sprite.metadata.crc32        = Math.abs(CRC32.buf(data)).toString(16)
    console.log(`   CRC32:    ${this.sprite.metadata.crc32}`)

    console.log(`   Metadata: ` + JSON.stringify(this.sprite.metadata))

    let inputFileClassName = Object.getPrototypeOf(this.sprite)?.constructor?.name ?? "???"
    console.log(`   >${inputFileClassName}.readFile()`)
    let readSprite = await this.sprite.readFile(data)
    if (readSprite) {
      this.sprite = readSprite
      if (!this.sprite.metadata["sprite.name"]) {
        let recognized = await this.sprite.getOCR()
        this.sprite.metadata = {...this.sprite.metadata, ...recognized}
        console.log(`   Metadata: ` + JSON.stringify(this.sprite.metadata))
      }
      await this.sprite.postLoadProcessing()

      console.log(`  <Loader.readFile()`)
      return this
    } else {
      console.log(`  Failed to Read In Sprite Data`)
      console.log(`  <Loader.readFile()`)
      return false
    }
  }
}

exports.Loader = Loader
