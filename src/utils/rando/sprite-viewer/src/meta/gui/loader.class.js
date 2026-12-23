// My Classes
const { ZSPRFile } = require('../../classes/container/zspr.class')
const { PNGFile } = require('../../classes/container/png.class')
const { SPRFile } = require('../../classes/container/spr.class')
const { RDCFile } = require('../../classes/container/rdc.class')

// My Helpers
const globalFuncs = require('../../../../../primitives/globalFuncs')
const fileFuncs = require('../../utils/fs/fileFuncs')

// Installed Modules
const CRC32 = require('crc-32')

// Native Modules
const path = require('path')

class Loader {
  constructor() {
    this.consoleID = null
    this.container = null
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
        this.container = new PNGFile()
        break
      case "rdc":
        // RDC
        this.container = new RDCFile()
        break
      case "spr":
        // SPR
        this.container = new SPRFile()
        break
      case "zspr":
        // ZSPR
        this.container = new ZSPRFile()
        break
    }

    this.container.metadata               = fileparts[2] ?? {}
    this.container.consoleID              = this.consoleID
    this.container.CONSOLE_RESOURCE_PATH  = this.CONSOLE_RESOURCE_PATH
    this.container.file_slug              = filename.split(path.sep).at(-1).split('.').at(0)
    let spriteVersionCheck                = filename.split(path.sep).at(-1).split('.').at(-2)
    if (
      parseInt(spriteVersionCheck) &&
      (
        spriteVersionCheck !=
        this.container.file_slug
      )
    ) {
      this.container.spriteVersion     = spriteVersionCheck
      this.container.metadata.version  = this.container.spriteVersion
    }
    console.log(`   Slug:     ${this.container.file_slug}`)
    console.log(`   Version:  ${this.container.spriteVersion}`)

    if (globalFuncs.empty(this.container.metadata)) {
      this.container.metadata = {}
    }

    this.container.metadata.crc32 = Math.abs(CRC32.buf(data)).toString(16)
    console.log(`   CRC32:    ${this.container.metadata.crc32}`)

    let inputFileClassName = Object.getPrototypeOf(this.container)?.constructor?.name ?? "???"
    console.log(`   >${inputFileClassName}.readFile()`)
    let readContainer = null
    // readSprite = await this.container.readFile(data)
    readContainer = await this.container.read(data)
    if (readContainer) {
      this.container = readContainer
      if (!this.container.metadata["sprite.name"]) {
        let recognized = await this.container.sprite.getOCR()
        this.container.metadata = {...this.container.metadata, ...recognized}
      }
      await this.container.sprite.postLoadProcessing()
      console.log(`   Metadata: ` + JSON.stringify(this.container.metadata))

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
