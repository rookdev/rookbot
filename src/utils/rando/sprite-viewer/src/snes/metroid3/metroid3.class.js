// Classes
const { SpriteData } = require('../../classes/spritedata.class')

class Metroid3 extends SpriteData {
  constructor(loader=null) {
    super(loader)

    this.gameID = "metroid3"
  }
}

exports.Metroid3 = Metroid3
