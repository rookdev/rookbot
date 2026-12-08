const { client, Events } = require('stoatbot.js')
const clientMethods = require('../../utils/client/methods')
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
    return await clientMethods.getProfileData(section, subsection, this.profile)
  }
  async getEmoji(sector=null, name=null) {
    return await clientMethods.getEmoji(sector, name, await this.getProfileData("emojis"))
  }
  async getEmojis(emojis) {
    return await clientMethods.getEmojis(emojis, await this.getProfileData("emojis"))
  }
  async getTernary(test=false, yes=null, no=null) {
    return await clientMethods.getTernary(test, yes, no)
  }
  async getCheck(test=false, yes=null, no=null) {
    return await clientMethods.getCheck(test, yes, no)
  }
}

exports.RookSClient = RookSClient
