const { Client, Events } = require('@fluxerjs/core')
const { GatewayDispatchEvents } = require('@discordjs/core')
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

exports.RookFClient = RookFClient
