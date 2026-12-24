// My Classes
const { ZSPRFile } = require('../../classes/container/zspr.class')
const { PNGFile } = require('../../classes/container/png.class')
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

    let padLimit = "ZPACK Version: ".length

    let msgs = [
      // ["Filepath",path.join(fileparts[0],fileparts[1])],
      ["Filename",filename],
      ["Ext",ext],
      ["Detected",ext.toUpperCase()]
    ]

    // console.log(` Filepath: ${path.join(fileparts[0],fileparts[1])}`)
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
        this.container = new ZSPRFile()
        this.container.version = 0x00
        break
      case "zspr":
        // ZSPR
        this.container = new ZSPRFile()
        break
    }

    // msgs.push(
    //   [ext.toUpperCase() + " Version",this.container?.version]
    // )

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
    msgs.push(
      ["Slug",this.container.file_slug],
      ["Version",this.container.spriteVersion]
    )

    if (globalFuncs.empty(this.container.metadata)) {
      this.container.metadata = {}
    }

    this.container.metadata.crc32 = Math.abs(CRC32.buf(data)).toString(16)
    msgs.push(
      ["CRC32",this.container.metadata.crc32]
    )

    console.log(msgs.map(ele => { return ("   " + (ele[0] + ":").padEnd(padLimit) + ele[1]) }).join("\n"))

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
