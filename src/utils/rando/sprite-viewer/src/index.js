// Classes
const { Loader } = require('./meta/gui/loader.class')

// Helpers
const { saveCanvas, copyCanvas, makeCanvas } = require('./utils/canvas')
const fileFuncs = require('./utils/fs/fileFuncs')

// Modules
const { ZipArchive } = require('@archiver/archiver')
const path = require('path')
const fs = require('fs')

let loader = null
async function main(
  filename=null,
  metadata=null,
  mode=null
) {
  let fileparts = []

  let consoleID = "snes"

  let SPRITEROOT = fileFuncs.getAPath(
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
  loader = new Loader()
  loader.consoleID = consoleID
  console.log(`  >Loader().readFile()`)
  loader = await loader.readFile(fileparts)

  if (!loader) {
    console.log(`  Failed to Load In Sprite Data`)
    return
  }

  let OUTPUT_PATH = fileFuncs.getAPath(
    [
      loader.sprite.SPRITE_RESOURCE_PATH.replace("app","user"),
      "sheets",
      "output"
    ]
  )
  let BINARIES_PATH = path.join(OUTPUT_PATH, "binaries")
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
        loader.sprite.SPRITE_RESOURCE_PATH,
        "manifests"
      ],
      "exports.json"
    )

    if (exportList) {
      for (let exportItem of exportList) {
        saveRes = null
        // Palette Block
        if (exportItem?.type == "palette_block") {
          let imageFilename = [loader.sprite.file_slug]
          imageFilename.push("palette_block")
          imageFilename = imageFilename.filter(ele => ele)
          imageFilename = imageFilename.join('-')
          if (loader.sprite.spriteVersion) { imageFilename += `.${loader.sprite.spriteVersion}` }
          imageFilename += ".png"

          let savePath = path.join(BINARIES_PATH, imageFilename)

          let paletteBlockCanvas = await loader.sprite.renderPaletteBlock()
          saveCanvas(
            paletteBlockCanvas,
            savePath
          )
        }
        // Sheet
        if (exportItem?.type == "sheet") {
          let imageFilename = [loader.sprite.file_slug]
          imageFilename.push("sheet")
          imageFilename = imageFilename.filter(ele => ele)
          imageFilename = imageFilename.join('-')
          if (loader.sprite.spriteVersion) { imageFilename += `.${loader.sprite.spriteVersion}` }
          imageFilename += ".png"

          let baseSheetCopyCanvas = copyCanvas(loader.sprite.baseSheet)
          let paletteBlockCanvas  = await loader.sprite.renderPaletteBlock()
          if (paletteBlockCanvas) {
            baseSheetCopyCanvas
              .getContext("2d")
              .drawImage(
                await loader.sprite.renderPaletteBlock(),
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

          await loader.sprite.exportAs(".png")
          savePath = path.join(BINARIES_PATH, imageFilename).replace("-sheet.png",".png")
          saveCanvas(
            baseSheetCopyCanvas,
            savePath
          )

          produced.push(imageFilename)
        }
        // Set
        if (exportItem?.palettes) {
          saveRes = await loader.sprite.saveSet(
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
            saveRes = await loader.sprite.saveFrame(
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
            saveRes = await loader.sprite.saveAnimation(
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
          saveRes = await loader.sprite.saveImage(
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
    ].contains(`${loader.sprite.consoleID}/${loader.sprite.gameID}/${loader.sprite.spriteID}`)) {
      // JSON Metadata
      let filename = loader.sprite.file_slug
      if (loader.sprite.spriteVersion) { filename += `.${loader.sprite.spriteVersion}` }
      fs.writeFileSync(
        path.join(BINARIES_PATH, `${filename}.json`),
        JSON.stringify(loader.sprite.metadata,null,2)
      )
      // RDC
      await loader.sprite.exportAs(".rdc")
      // ZSPR
      await loader.sprite.exportAs(".zspr")

      // Zip up BINARIES_PATH
      filename = loader.sprite.file_slug
      filename += "-binaries"
      if (loader.sprite.spriteVersion) { filename += `.${loader.sprite.spriteVersion}` }
      filename += ".zip"
      let ZIP_PATH = path.join(BINARIES_PATH,"..",filename)
      const output = fs.createWriteStream(ZIP_PATH)
      const archive = new ZipArchive("zip", { zlib: { level: 9 } })
      archive.pipe(output)
      archive.directory(path.join(BINARIES_PATH),false)
      await archive.finalize()

      produced.push(filename)
    }

    let printSprite = {}
    for (let key of Object.keys(loader.sprite)) {
      if (key != "baseSheet") {
        printSprite[key] = JSON.parse(JSON.stringify(loader.sprite[key]))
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

  let ret = {
    metadata: loader.sprite.metadata,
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

    let test = "link.png"
    // test = "swatchy.zspr"
    test = "swatchy.png"
    // test = "output\\binaries\\fourswordslink.zspr"
    // test = "fourswordslink.zspr"
    // test = "samus.png"
    // test = "megamanx.png"

    // Link (PNG)
    if ([
      "swatchy.png",
      "link.png"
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

      producedFilenames = await main(
        `zelda3\\link\\sheets\\${testfile}`,
        meta,
        "discord"
      )
    }

    // Link (ZSPR)
    if ([
      "swatchy.zspr",
      "fourswordslink.zspr"
    ].contains(test)) {
      let testfile = "swatchy.2.zspr"
      if (test == "fourswordslink.zspr") {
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

    console.log(producedFilenames)
  })();
}

module.exports = {
  main
}
