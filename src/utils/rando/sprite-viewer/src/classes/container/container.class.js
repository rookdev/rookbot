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

class Container {
  constructor(contOpts={}) {
    this.headerFlagStr  = contOpts?.headerFlagStr ?? ""
    this.headerFlag     = this.headerFlagStr.split("").map(c => { return c.charCodeAt(0) })
    this.version        = contOpts?.version ?? 0x00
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

  async readString(label, data, offset, charLen) {
    let oldPtr = offset + 0
    let text = ""

    console.log(` Read ByteIndex: ${await this.showEquivs(oldPtr)} [${label}]`)
    for (; offset < data.length; offset+=charLen) {
      const num = new DataView(data.buffer)[`getUint${charLen*8}`](offset,true)
      if (num == 0) {
        offset += charLen
        console.log(`  ` + text)
        console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)
        return [text, offset]
      }
      text += String.fromCharCode(num)
    }
    console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)
  }
  async readBytes(label, data, offset, dataType, le) {
    let oldPtr = offset + 0
    let ret = null

    if (dataType) {
      offset += dataType
      console.log(` Read ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label}]`)
      let dataSlice = data.slice(oldPtr, offset)
      if (!label.contains("Header")) {
        let dataBuffer = dataSlice.buffer
        let dataView = new DataView(dataBuffer)
        let intData = dataView[`getUint${dataType*8}`](0, le)
        ret = intData
      } else {
        ret = String.fromCharCode(...dataSlice)
      }
      if ((ret.length < 18) || true) {
        if (parseInt(ret)) {
          console.log(`  ` + (await this.showEquivs(ret, null, le)))
        } else {
          console.log(`  ` + ret)
        }
      }
    }
    console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)

    return [ret, offset]
  }
  async readVBytes(label, data, offset, length, le) {
    let oldPtr = offset + 0
    offset += length
    console.log(` Read ByteIndex: ${await this.showEquivs(oldPtr,offset-1)} [${label}]`)
    console.log(`  >ByteLength:   ${await this.showEquivs(offset - oldPtr)}`)

    return [data.slice(oldPtr, offset), offset]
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
      destination[`setUint${dataType*8}`](offset, data, LE)
      offset += dataType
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

  async sprTo8x8Blocks(sprData) {
    const ret = []
    let   b   = -1
    let   g   = 0
    for (let i = 0; i < SPRITESIZE; ++i) {
      g = i % 32
      if (g === 0) { b++ }
      const r = BPPI[g][0]
      const p = BPPI[g][1]
      const q = sprData[i]
      if (!ret[b]) { ret[b] = [] }
      if (!ret[b][r]) { ret[b][r] = [] }
      for (let c = 0; c < 8; ++c) {
        if (!ret[b][r][c]) { ret[b][r][c] = 0 }
        const bitOn = (q & (1 << (7 - c))) !== 0
        if (bitOn) { ret[b][r][c] |= 1 << p }
      }
    }
    return ret
  }

  async flattenBlocks(blocks) {
    const ret = []
    for (let i = 0; i < blocks.length; i++) {
      for (let x = 0; x < 8; ++x) {
        for (let y= 0; y < 8; ++y) {
          ret[Math.floor(i / 16) * 1024 + (i % 16) * 8 + y + x * 128] =
            blocks[i][x][y]
        }
      }
    }

    return ret
  }
}

exports.Container = Container
