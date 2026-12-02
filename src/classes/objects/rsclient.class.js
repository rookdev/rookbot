const { client, Events } = require('stoatbot.js')
const stringFuncs = require('../../utils/primitives/stringFuncs')
const getProfile = require('../../utils/client/getProfile')  // Get loaded Profile
const fileFuncs = require('../../utils/fs/fileFuncs')

/**
 * @class
 * @classdesc Create a Rook-branded Stoat Client
 * @this {RookSClient}
 * @public
 */
class RookSClient extends client {
  constructor(
    args={},
    profileName="default",
    options={}
  ) {
    super()

    // Platform
    this.platform     = "stoat"
    // Client Events
    this.eventNames   = Object.values(Events)
    // Commands
    this.commands     = {}
    // Guild Object
    this.guild        = null
    // Guild ID
    this.guildID      = process.env?.GUILD_ID ?? "01KHHXDY8KQ3XAMX3BS6SPKFZB"
    // Loaded Profile Name
    this.profileName  = profileName
    // Loaded Profile
    this.profile      = getProfile(this.profileName)
    // Global Colors
    this.profile.colors = fileFuncs.getAFile(["src","dbs"], "colors.json")
    // Global Emojis
    this.profile.emojis = fileFuncs.getAFile(["src","dbs"], "emojis.json")

    this.on(
      "error", async (client, ...args) => {
        console.log(...args)
        console.log(`${this.profile.emojis.emojis.platforms[this.platform]} ${this.platform.ucfirst()} Error:`)
      }
    )
  }

  async getProfileData(section=null, subsection=null) {
    let ret = null

    if (!section) { return ret }

    let profileSection = this.profile[section]
    if (!profileSection) { return ret }

    ret = profileSection

    if (!subsection) { return ret }
    let profileSubsection = profileSection[subsection]

    if (!profileSubsection) { return ret }
    ret = profileSubsection

    return ret
  }
  async getEmoji(sector=null, name=null) {
    let emoji = null

    if (!sector)  { return emoji }
    if (!name)    {
      if (Object.keys(sector).length == 2) {
        name    = sector[1]
        sector  = sector[0]
      }
      if (!sector) {
        return emoji
      }
      if (!name) {
        return emoji
      }
    }

    let emojis = await this.getProfileData("emojis", null)
    // FIXME: Promote when moving emojis within db file
    emojis = emojis.emojis

    let emojiSet = emojis[sector]

    if (!emojiSet) { return emoji }
    emoji = emojiSet[name]

    return emoji
  }
  async getTernary(test=false, yes=null, no=null) {
    return (test ? yes : no)
  }
  async getCheck(test=false, yes=null, no=null) {
    if (!yes) { yes = ["checks", "check"] }
    if (!no)  { no  = ["checks", "nocheck"] }

    return await this.getEmoji(await this.getTernary(test, yes, no))
  }
}

exports.RookSClient = RookSClient
