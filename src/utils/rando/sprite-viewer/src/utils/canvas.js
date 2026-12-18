const { createCanvas, createImageData, Image } = require('canvas')

const globalFuncs = require('../../../../primitives/globalFuncs')
const fs = require('fs')

// Make a blank canvas
function makeCanvas(w=128, h=128) {
  let thisCanvas = new createCanvas(w, h)
  thisCanvas.getContext("2d")
    .clearRect(
      0,
      0,
      thisCanvas.width,
      thisCanvas.height
    )

  return thisCanvas
}
// Get Palette
function getCanvasImageData(canvas=null) {
  if (!canvas) { return null }

  let imageData = null

  if (canvas) {
    let ctx = canvas.getContext("2d")
    if (ctx) {
      imageData = ctx.getImageData(0,0,canvas.width,canvas.height)
    }
  }

  return imageData
}
// Set Palette
function setCanvasImageData(canvas=null, imageData=null) {
  if (!canvas) { return null }
  if (!imageData) { return canvas }

  let className = Object.getPrototypeOf(imageData).constructor.name
  // console.log(`${className}: ${imageData?.data?.length ?? imageData?.length}`)

  if (className == "Array") {
    // 57344  sprite.pixels
    // 229376 sprite.pixels.reduce(...)
    if (imageData.length == 57344) {
      imageData = JSON.parse(JSON.stringify(imageData)).reduce((acc, cur) => {
        acc.push(...this.palettes.green[cur])
        return acc
      }, [])
      className = Object.getPrototypeOf(imageData).constructor.name
    }
    if (imageData.length == 229376) {
      imageData = Uint8ClampedArray.from(imageData)
      className = Object.getPrototypeOf(imageData).constructor.name
    }
  }
  if (className == "Uint8ClampedArray") {
    // 229376 Uint8ClampedArray.from(sprite.pixels.reduce(...))
    imageData = createImageData(imageData, canvas.width, canvas.height)
  }

  className = Object.getPrototypeOf(imageData).constructor.name
  if (className == "ImageData") {
    canvas.getContext("2d").putImageData(imageData, 0, 0)
  } else {
    console.log("ERROR")
  }

  return canvas
}
// Apply Palette
function swapCanvas(canvas=null, oldPalette=null, newPalette=null) {
  if (!canvas) { return null }
  if (!oldPalette) { return canvas }
  if (!newPalette) { return canvas }
  if (oldPalette.length != newPalette.length) { return canvas }

  // Apply palette
  let imageData = getCanvasImageData(canvas)
  let pixels = imageData.data
  let transPalette = {}
  for (let i = 0; i < oldPalette.length; i++) {
    let r = oldPalette[i][0]
    let g = oldPalette[i][1]
    let b = oldPalette[i][2]
    if (!transPalette[r]) {
      transPalette[r] = {}
    }
    if (!transPalette[r][g]) {
      transPalette[r][g] = {}
    }
    transPalette[r][g][b] = newPalette[i]
  }
  for (let i = 0; i < pixels.length; i+= 4) {
    let r = pixels[i + 0]
    let g = pixels[i + 1]
    let b = pixels[i + 2]

    if (
      r in transPalette &&
      g in transPalette[r] &&
      b in transPalette[r][g]
    ) {
      let newColor = transPalette[r][g][b]
      pixels[i + 0] = newColor[0]
      pixels[i + 1] = newColor[1]
      pixels[i + 2] = newColor[2]
      pixels[i + 3] = newColor[3]
    }
  }
  imageData.data = pixels
  canvas = setCanvasImageData(canvas, imageData)

  return canvas
}
// Crop Canvas
function cropCanvas(canvas=null, props={}) {
  if (!canvas) { return null }
  let cX      = props?.x      ?? 0
  let cY      = props?.y      ?? 0
  let cW      = props?.w      ?? canvas.width   // Cropped Width
  let cH      = props?.h      ?? canvas.height  // Cropped Height
  let center  = props?.center && props.center   // Re-center?

  //                       X   Y   Width  Height
  let [sX, sY, sW, sH] = [ cX, cY, cW,    cH] // Source
  let [dX, dY, dW, dH] = [ 0, 0,   cW,    cH] // Destination

  if (center) {
    dX = (cW / 2) - (sW / 2)  // (Cropped Width  / 2) - (Source Width  / 2)
    dY = (cH / 2) - (sH / 2)  // (Cropped Height / 2) - (Source Height / 2)
  }

  let croppedCanvas = makeCanvas(cW, cH)
  let ctx           = croppedCanvas.getContext("2d")
  ctx.imageSmoothingEnabled = false
  ctx
    .drawImage(
      canvas,
      ...[sX, sY, sW, sH],
      ...[dX, dY, dW, dH]
    )

  return croppedCanvas
}
// Copy Canvas
function copyCanvas(canvas, props={}) {
  let thisCanvas = makeCanvas(canvas.width, canvas.height)
  thisCanvas.getContext("2d")
    .drawImage(
      canvas,
      0,
      0
    )

  if (!globalFuncs.empty(props)) {
    thisCanvas = cropCanvas(thisCanvas, props)
  }
  return thisCanvas
}
// Expand Canvas
function expandCanvas(canvas, props={}) {
  if (!canvas) { return null }

  let eW      = props?.w      ?? canvas.width   // Expanded Width
  let eH      = props?.h      ?? canvas.height  // Expanded Height
  let factor  = props?.factor ?? 1              // Scale Factor for expansion
  let center  = props?.center && props.center   // Re-center?

  // Expanded
  eW = eW * factor
  eH = eH * factor

  //                       X  Y  Width         Height
  let [sX, sY, sW, sH] = [ 0, 0, canvas.width, canvas.height] // Source
  let [dX, dY, dW, dH] = [ 0, 0, canvas.width, canvas.height] // Destination

  if (center) {
    dX = (eW / 2) - (sW / 2)  // (Expanded Width  / 2) - (Source Width  / 2)
    dY = (eH / 2) - (sH / 2)  // (Expanded Height / 2) - (Source Height / 2)
  }

  let expandedCanvas  = makeCanvas(eW, eH)
  let ctx             = expandedCanvas.getContext("2d")
  ctx.imageSmoothingEnabled = false
  ctx
    .drawImage(
      canvas,
      ...[sX, sY, sW, sH],
      ...[dX, dY, dW, dH]
    )

  return expandedCanvas
}
// Scale a context to a new size by scale factor
function scaleCanvas(canvas=null, factor) {
  if (!canvas) { return null }

  let scaledCanvas = makeCanvas(canvas.width * factor, canvas.height * factor)
  let ctx = scaledCanvas.getContext("2d")
  ctx.imageSmoothingEnabled = false
  ctx
    .drawImage(
      canvas,
      ...[0,0,canvas.width,canvas.height],
      ...[0,0,scaledCanvas.width,scaledCanvas.height]
    )

  return scaledCanvas
}
// Save Canvas
function saveCanvas(canvas=null, filename) {
  if (!canvas) { return null }
  if (!filename) { return false }

  const buffer = canvas.toBuffer(`image/${filename.split('.').at(-1)}`)
  fs.writeFileSync(
    filename,
    buffer
  )
}
// Blank out a canvas and return it
function wipeCanvas(canvas) {
  if (!canvas) { return null }

  canvas.getContext("2d")
    .clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    )

  return canvas
}

module.exports = {
  makeCanvas,         // Create new
  getCanvasImageData, // Get Palette
  setCanvasImageData, // Set Palette
  swapCanvas,         // Apply Palette
  cropCanvas,         // Crop and return
  copyCanvas,         // Copy and return
  expandCanvas,       // Expand
  scaleCanvas,        // Scale
  saveCanvas,         // Save
  wipeCanvas,         // Wipe
  Image
}
