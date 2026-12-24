// My Classes
const { Loader } = require('./meta/gui/loader.class')

// My Helpers
const stringFuncs = require('../../../primitives/stringFuncs')
const fileFuncs = require('./utils/fs/fileFuncs')
const {
  makeCanvas,
  saveCanvas,
  copyCanvas
} = require('./utils/canvas')

// Installed Modules
const { ZipArchive } = require('@archiver/archiver')

// Native Modules
const path = require('path')
const fs = require('fs')

async function main(
  filename=null,
  metadata=null,
  mode=null
) {
  const fileparts = []

  const consoleID = "snes"

  const SPRITEROOT = fileFuncs.getAPath(
    [
      "resources",
      "user",
      consoleID
    ]
  )

  if (!filename) {
    fileparts.push(
      fileFuncs.getAPath(
        [
          SPRITEROOT,
          "metroid3",
          "samus",
          "sheets"
        ]
      )
    )
    fileparts.push("samus.png")
  } else {
    if (filename.startsWith("http")) {
      fileparts.push("")
    } else {
      fileparts.push(SPRITEROOT)
    }
    fileparts.push(filename)
  }

  fileparts.push(metadata)

  console.log(` >Loader()`)
  let loader = null
  loader = new Loader()
  loader.consoleID = consoleID
  console.log(`  >Loader().readFile()`)
  loader = await loader.readFile(fileparts)
  // console.log(loader.container.sprite)

  if (!loader) {
    console.log(`  Failed to Load In Sprite Data`)
    return
  }

  let OUTPUT_PATH = fileFuncs.getAPath(
    [
      loader.container.sprite.SPRITE_RESOURCE_PATH.replace("app","user"),
      "sheets",
      "output"
    ]
  )
  const BINARIES_PATH = path.join(OUTPUT_PATH, "binaries")
  fs.rmSync(OUTPUT_PATH, { recursive: true, force: true })
  fs.mkdirSync(OUTPUT_PATH, { recursive: true })
  fs.mkdirSync(BINARIES_PATH)

  let produced = []

  let saveRes = null

  // console.log(loader.sprite)

  if (mode == "discord") {
    loader.discord = true

    let exportList = fileFuncs.getAFile(
      [
        loader.container.sprite.SPRITE_RESOURCE_PATH,
        "manifests"
      ],
      "exports.json"
    )
    exportList = JSON.parse(JSON.stringify(exportList))

    if (exportList) {
      for (let exportItem of exportList) {
        saveRes = null
        // Palette Block
        if (exportItem?.type == "palette_block") {
          let imageFilename = [loader.container.sprite.file_slug]
          imageFilename.push("palette_block")
          imageFilename = imageFilename.filter(ele => ele)
          imageFilename = imageFilename.join('-')
          if (loader.container.sprite.spriteVersion) { imageFilename += `.${loader.container.sprite.spriteVersion}` }
          imageFilename += ".png"

          let savePath = path.join(BINARIES_PATH, imageFilename)

          let paletteBlockCanvas = await loader.container.sprite.renderPaletteBlock()
          saveCanvas(
            paletteBlockCanvas,
            savePath
          )

          if (`${loader.container.sprite.consoleID}/${loader.container.sprite.gameID}/${loader.container.sprite.spriteID}` == "snes/zelda3/link") {
            let doiPalettes = await loader.container.sprite.getBinaryPalettes("z3doi")
            let z3doiPaletteBlockCanvas = makeCanvas(5,16)
            let z3doiPaletteBlockCanvasCTX = z3doiPaletteBlockCanvas.getContext("2d")
            let imageData = z3doiPaletteBlockCanvasCTX.createImageData(z3doiPaletteBlockCanvas.width, z3doiPaletteBlockCanvas.height)
            imageData.data.set(doiPalettes.flat())
            z3doiPaletteBlockCanvasCTX.putImageData(imageData,0,0)
            saveCanvas(
              z3doiPaletteBlockCanvas,
              savePath.replace("palette_block","z3doi_palette_block")
            )
          }
        }
        // Sheet
        if (exportItem?.type == "sheet") {
          let imageFilename = [loader.container.sprite.file_slug]
          imageFilename.push("sheet")
          imageFilename = imageFilename.filter(ele => ele)
          imageFilename = imageFilename.join('-')
          if (loader.container.sprite.spriteVersion) { imageFilename += `.${loader.container.sprite.spriteVersion}` }
          imageFilename += ".png"

          let baseSheetCopyCanvas = copyCanvas(loader.container.sprite.baseSheet)
          let paletteBlockCanvas  = await loader.container.sprite.renderPaletteBlock()
          if (paletteBlockCanvas) {
            baseSheetCopyCanvas
              .getContext("2d")
              .drawImage(
                await loader.container.sprite.renderPaletteBlock(),
                ...[0,0],
                ...[
                  paletteBlockCanvas.width,
                  paletteBlockCanvas.height
                ],
                ...[
                  baseSheetCopyCanvas.width   - paletteBlockCanvas.width,
                  baseSheetCopyCanvas.height  - paletteBlockCanvas.height
                ],
                ...[
                  paletteBlockCanvas.width,
                  paletteBlockCanvas.height
                ]
              )
          }
          let savePath = path.join(OUTPUT_PATH, imageFilename)
          saveCanvas(
            baseSheetCopyCanvas,
            savePath
          )

          // await loader.container.sprite.exportAs(".png")
          savePath = path.join(BINARIES_PATH, imageFilename).replace("-sheet.png",".png")
          saveCanvas(
            baseSheetCopyCanvas,
            savePath
          )

          produced.push(imageFilename)
        }
        // Set
        if (exportItem?.palettes) {
          saveRes = await loader.container.sprite.saveSet(
            {
              imageID:      exportItem?.imageID,
              animationID:  exportItem?.animationID,
              direction:    exportItem?.direction,
              frameID:      exportItem?.frameID,
              palettes:     exportItem?.palettes,
              scale:        exportItem?.scale,
              expand:       exportItem?.expand
            }
          )
        } else if (exportItem?.animationID) {
          let frameID = null
          try {
            frameID = exportItem.frameID
          } catch (err) {
            // do nothing
          }
          if (frameID !== null) {
            // Frame
            saveRes = await loader.container.sprite.saveFrame(
              {
                animationID:  exportItem?.animationID,
                direction:    exportItem?.direction,
                frameID:      exportItem?.frameID,
                palette:      exportItem?.palette,
                scale:        exportItem?.scale,
                expand:       exportItem?.expand
              },
              exportItem?.extra
            )
          } else {
            // Animation
            saveRes = await loader.container.sprite.saveAnimation(
              {
                animationID:  exportItem?.animationID,
                direction:    exportItem?.direction,
                palette:      exportItem?.palette,
                scale:        exportItem?.scale,
                expand:       exportItem?.expand
              },
              exportItem?.extra
            )
          }
        } else if (exportItem?.imageID) {
          // Image
          saveRes = await loader.container.sprite.saveImage(
            {
              imageID:  exportItem?.imageID,
              palette:  exportItem?.palette,
              scale:    exportItem?.scale,
              expand:   exportItem?.expand
            },
            exportItem?.extra
          )
        }
        if (saveRes) {
          produced.push(saveRes)
        }
      }
    }

    if ([
      "snes/metroid3/samus",
      "snes/zelda3/link"
    ].contains(`${loader.container.sprite.consoleID}/${loader.container.sprite.gameID}/${loader.container.sprite.spriteID}`)) {
      // JSON Metadata
      let filename = loader.container.sprite.file_slug
      if (loader.container.spriteVersion) { filename += `.${loader.container.sprite.spriteVersion}` }
      fs.writeFileSync(
        path.join(BINARIES_PATH, `${filename}.json`),
        JSON.stringify(loader.container.metadata,null,2) + "\n"
      )
      // 4BPP
      await loader.container.sprite.exportAs(".4bpp", loader.container.metadata)
      // Binary Palette
      await loader.container.sprite.exportAs(".pal", loader.container.metadata)
      // RDC
      await loader.container.sprite.exportAs(".rdc", loader.container.metadata)
      // ZSPR
      await loader.container.sprite.exportAs(".zspr", loader.container.metadata)
      // ZHX
      await loader.container.sprite.exportAs(".zhx", loader.container.metadata)
      // ZPack
      await loader.container.sprite.exportAs(".zpack", loader.container.metadata)

      // TXT Palettes
      for (let fmt of ["aspr","gimp","jasc","pdn"]) {
        await loader.container.sprite.exportTextPalette(fmt, loader.container.metadata)
      }

      // Zip up BINARIES_PATH
      filename = loader.container.sprite.file_slug
      filename += "-binaries"
      if (loader.container.sprite.spriteVersion) { filename += `.${loader.container.sprite.spriteVersion}` }
      filename += ".zip"
      const ZIP_PATH = path.join(BINARIES_PATH,"..",filename)
      const output = fs.createWriteStream(ZIP_PATH)
      const archive = new ZipArchive("zip", { zlib: { level: 9 } })
      archive.pipe(output)
      archive.directory(path.join(BINARIES_PATH),false)
      await archive.finalize()

      produced.push(filename)
    }

    let printSprite = {}
    for (let key of Object.keys(loader.container.sprite)) {
      if (key != "baseSheet") {
        if (loader.container.sprite[key]) {
          printSprite[key] = JSON.parse(JSON.stringify(loader.container.sprite[key]))
        }
      }
    }
    // Make keys
    for (let key of ["palettes"]) {
      printSprite[key] = Object.keys(printSprite[key])
    }
    // Make bool
    for (let key of [
      "data",
      "pixels",
      "layoutData"
    ]) {
      printSprite[key] = printSprite[key] ? true : false
    }
    // console.log(Object.getPrototypeOf(loader.sprite)?.constructor?.name)
    // console.log(printSprite)
    // console.log(loader.sprite.palettes)
  }

  // Get filepaths
  let producedFilenames = produced.map(f => fileFuncs.getAPath(OUTPUT_PATH,f))

  const ret = {
    metadata: loader.container.metadata,
    filenames: producedFilenames
  }

  // Return metadata & filepaths
  return ret
}

// if "__name__" == __main__
if (require.main === module) {
  (async () => {
    console.log(`Loading from cmd`)

    console.log(`>Main`)

    let producedFilenames = []

    // Z3Link: PNG
    let test = "link.png"
    // test = "swatchy.png"

    // Z3Link: ZSPR
    // test = "swatchy.zspr"
    // test = "output\\binaries\\fourswordslink.zspr"
    // test = "fourswordslink.zspr"

    // Z3Link: ZSPR (+Yellow)
    test = "swatchy.3.zspr"

    // Z3Link: RDC
    // test = "link.rdc"

    // Z3Link: SPR
    // test = "pika.spr"

    // M3Samus: PNG
    // test = "samus.png"
    // test = "megamanx.png"

    // test = ["link.rdc","fourswordslink.3.zspr","swatchy.3.zspr","swatchy.2.zspr"]

    // Link (PNG)
    if ([
      "swatchy.png",
      "link.png",
      "pika.spr"
    ].contains(test)) {
      let testfile = "link.png"
      let meta = {
        "sprite.name":        "Link",
        "author.name":        "Nintendo",
        "author.name-short":  "Nintendo"
      }
      if (test == "swatchy.png") {
        testfile = "swatchy.3.png"
        meta = {
          "sprite.name":        "Swatchy",
          "author.name":        "Minnie Trethewey",
          "author.name-short":  "MinnieTrethewey"
        }
      }
      if (test == "pika.spr") {
        testfile = "pika.2.spr"
        meta = {
          "sprite.name":        "Pikachu",
          "author.name":        "Touchan",
          "author.name-short":  "Touchan"
        }
      }

      producedFilenames = await main(
        `zelda3\\link\\sheets\\${testfile}`,
        meta,
        "discord"
      )
    }

    // Link (ZSPR)
    if ([
      "swatchy.zspr",
      "swatchy.3.zspr",
      "fourswordslink.zspr"
    ].contains(test)) {
      let testfile = "swatchy.2.zspr"
      if (test == "swatchy.3.zspr") {
        testfile = test
      } else if (test == "fourswordslink.zspr") {
        testfile = "fourswordslink.3.zspr"
      }
      producedFilenames = await main(
        `zelda3\\link\\sheets\\${testfile}`,
        null,
        "discord"
      )
    }
    if (test.contains("binaries") && test.contains("fourswords")) {
      producedFilenames = await main(
        `zelda3\\link\\sheets\\${test}`,
        null,
        "discord"
      )
    }

    // Link (RDC)
    if (test == "link.rdc") {
      producedFilenames = await main(
        `zelda3\\link\\sheets\\${test}`,
        // {
        //   "sprite.name":        "Link",
        //   "author.name":        "Nintendo",
        //   "author.name-short":  "Nintendo"
        // },
        null,
        "discord"
      )
    }

    // Samus
    if (test == "samus.png") {
      producedFilenames = await main(
        "metroid3\\samus\\sheets\\samus.png",
        // {
        //   "sprite.name":        "Samus",
        //   "author.name":        "Nintendo",
        //   "author.name-short":  "Nintendo"
        // },
        null,
        "discord"
      )
    }

    // Megaman X
    if (test == "megamanx.png") {
      producedFilenames = await main(
        "metroid3\\samus\\sheets\\megamanx.1.png",
        // {
        //   "sprite.name":        "Mega Man X",
        //   "author.name":        "Artheau",
        //   "author.name-short":  "Artheau"
        // },
        null,
        "discord"
      )
    }

    if (Object.getPrototypeOf(test).constructor.name == "Array") {
      for (let filename of test) {
        producedFilenames = await main(
          `zelda3\\link\\sheets\\${filename}`,
          null,
          "discord"
        )
        console.log(producedFilenames)

        const readline = require('node:readline/promises')
        const rl = readline.createInterface(
          {
            input: process.stdin,
            output: process.stdout
          }
        )
        await rl.question("Press Enter to continue...")
        rl.close()
      }
    }

    console.log(producedFilenames)
  })();
}

module.exports = {
  main
}
