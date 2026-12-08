const { Client, Events } = require('@fluxerjs/core')
const { GatewayDispatchEvents } = require('@discordjs/core')
const clientMethods = require('../../utils/client/methods')
const stringFuncs = require('../../utils/primitives/stringFuncs')
const getProfile = require('../../utils/client/getProfile')  // Get loaded Profile
const fileFuncs = require('../../utils/fs/fileFuncs')
const getters = require('../../utils/guild/getters')

/**
 * @class
 * @classdesc Create a Rook-branded Fluxer Client
 * @this {RookFClient}
 * @public
 */
class RookFClient extends Client {
  constructor(
    args={},
    profileName="default",
    options={}
  ) {
    super(args)

    // Platform
    this.platform     = "fluxer"
    // Client Events
    // this.eventNames   = Object.keys(GatewayDispatchEvents).map(k => k.lcfirst())
    this.eventNames   = Object.values(Events).toSorted()
    // Commands
    this.commands     = {}
    // Guild Object
    this.guild        = null
    // Guild ID
    // this.guildID      = process.env?.GUILD_ID ?? "1476765618626433235"
    this.guildID      = "1476765618626433235"
    // Loaded Profile Name
    this.profileName  = profileName
    // Loaded Profile
    this.profile      = getProfile(this.profileName)
    // Global Colors
    this.profile.colors = fileFuncs.getAFile(["src","dbs"], "colors.json")
    // Global Emojis
    this.profile.emojis = fileFuncs.getAFile(["src","dbs"], "emojis.json")

    for (let [optName, optVal] of Object.entries(options)) {
      this.profile[optName] = optVal
    }
  }

  async init() {
    // Set the Guild
    this.guild = await getters.getCachedGuild(this, this.guildID)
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

exports.RookFClient = RookFClient
