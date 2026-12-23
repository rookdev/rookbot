// My Classes
const { SpriteData } = require('../../classes/sprite/spritedata.class')

class Zelda3 extends SpriteData {
  constructor(loader=null) {
    super(loader)

    this.gameID = "zelda3"
  }
}

exports.Zelda3 = Zelda3
