// My Classes
const { Container } = require('./container.class')

// My Helpers
const {
  makeCanvas,
  Image
} = require('../../utils/canvas')
const fileFuncs = require('../../utils/fs/fileFuncs')

// Installed Modules
const imgProbe = require('probe-image-size')

// Native Modules
const fs = require('fs')

class PNGFile extends Container {
  constructor(conOpts={}) {
    super(conOpts)
  }

  async read(buffer, cb=null) {
    console.log(`    Reading PNG`)
    if (!buffer) { console.log(`     No Image Source Data`); return false }
    this.data = buffer
    let imgDims = imgProbe.sync(buffer)
    if (!imgDims) { console.log(`     Couldn't get Image Dimensions`); return false }
    this.dims = imgDims

    let specifiedDims = {}
    for (let gameDir of fs.readdirSync(this.CONSOLE_RESOURCE_PATH)) {
      let gameManifest = await fileFuncs.getSpriteSomethingResource(
        `${this.consoleID}/${gameDir}/manifests/manifest.json`
      )
      if (!gameManifest) { continue }
      specifiedDims[gameDir] = {}
      for (let [key, spriteData] of Object.entries(gameManifest)) {
        if (key == "$schema") { continue }
        if (spriteData?.input?.png?.dims) {
          specifiedDims[gameDir][spriteData["folder name"]] = spriteData.input.png.dims
        }
      }
    }

    let foundGame = null
    let foundSprite = null
    for (let [gameID, sprites] of Object.entries(specifiedDims)) {
      for (let [spriteID, dims] of Object.entries(sprites)) {
        if (
          (imgDims.width  == dims[0]) &&
          (imgDims.height == dims[1])
        ) {
          foundGame   = gameID
          foundSprite = spriteID
        }
      }
    }

    let spriteClassPath = fileFuncs.getAPath(
      [
        "src",
        "snes",
        foundGame,
        foundSprite,
        `${foundSprite}.class`
      ]
    )
    const s = require(spriteClassPath)
    const sprite = new s(this)
    await sprite.wrapUp()

    let spriteClassName = Object.getPrototypeOf(sprite)?.constructor?.name ?? "???"

    const promiseArray = []
    promiseArray.push(new Promise(
      resolve => {
        const img = new Image()
        img.onload = async () => {
          // Get image in memory
          const canvas  = makeCanvas(imgDims.width, imgDims.height)
          const ctx     = canvas.getContext("2d")
          ctx.drawImage(img, 0, 0)
          this.baseSheet = canvas

          console.log(`    >${spriteClassName}`)
          // Save Base Sheet
          sprite.baseSheet = this.baseSheet
          // Get layout
          console.log(`     Get Layout Data`)
          await sprite.getLayout()
          // Get palettes
          console.log(`     Getting Palette Data`)
          sprite.palettes = await sprite.buildPalettesFromCanvas(canvas)
          // Get animations
          console.log(`     Getting Animations Data`)
          await sprite.getAnimations()

          for (let key of Object.keys(sprite)) {
            this[key] = sprite[key] ? sprite[key] : this[key]
          }
          console.log(`    <${spriteClassName}`)

          // Get binary sheet
          sprite.pixels = []
          console.log(`    Getting Binary Sheet`)
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data
          for (let i = 0; i < imgData.length / 4; i++) {
            sprite.pixels[i] = 0
            for (let [c, color] of sprite.palettes[sprite.paletteNames[0]].entries()) {
              // console.log(c,color)
              if (
                imgData[i * 4 + 0] === color[0] &&
                imgData[i * 4 + 1] === color[1] &&
                imgData[i * 4 + 2] === color[2]
              ) {
                sprite.pixels[i] = c
                break
              }
            }
          }

          console.log(`   <${Object.getPrototypeOf(this)?.constructor?.name}.readFile()`)

          if (cb) { cb() }
          resolve()
        }

        img.src = buffer
      }
    ))
    await Promise.all(promiseArray)

    this.sprite = sprite

    return this
  }
}

exports.PNGFile = PNGFile
