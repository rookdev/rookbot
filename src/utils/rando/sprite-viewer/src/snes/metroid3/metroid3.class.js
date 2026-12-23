// My Classes
const { SpriteData } = require('../../classes/sprite/spritedata.class')

class Metroid3 extends SpriteData {
  constructor(loader=null) {
    super(loader)

    this.gameID = "metroid3"
  }
}

exports.Metroid3 = Metroid3
