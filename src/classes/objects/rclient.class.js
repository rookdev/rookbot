// @ts-nocheck

const { Client, Collection, Events } = require('discord.js')             // Get Discord Client
const stringFuncs = require('../../utils/primitives/stringFuncs')
const getProfile = require('../../utils/client/getProfile')  // Get loaded Profile
const fileFuncs = require('../../utils/fs/fileFuncs')
const getters = require('../../utils/guild/getters')

/**
 * @class
 * @classdesc Create a Rook-branded Client
 * @this {RookClient}
 * @public
 */
class RookClient extends Client {
  constructor(
    args={},
    profileName="default",
    options={}
  ) {
    super(args) // Create Discord Client object

    this.platform     = "discord"
    // Client Events
    this.eventNames   = Object.values(Events)
    // Commands
    this.commands     = {}
    // Guild Object
    this.guild        = null
    // Guild ID
    this.guildID      = process.env?.GUILD_ID ?? "1303864272832565268"
    // Loaded Profile Name
    this.profileName  = profileName
    // Loaded Profile
    this.profile      = getProfile(this.profileName)
    // Global Colors
    this.profile.colors = fileFuncs.getAFile(["src","dbs"], "colors.json")
    // Global Emojis
    this.profile.emojis = fileFuncs.getAFile(["src","dbs"], "emojis.json")
    // Delete Commands?
    this.profile.deleteCommands = options?.deleteCommands
    // Purge Commands?
    this.profile.purgeCommands = options?.purgeCommands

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
  async getEmojis(emojis) {
    let ret = []

    for (let emoji of emojis) {
      ret.push(await this.getEmoji(emoji))
    }

    return ret.join(" ")
  }
  async getEmoji(sector=null, name=null) {
    let emoji = null

    if (!sector)  { return emoji }
    if (!name)    {
      if ((typeof sector == "string") && sector.contains('.')) {
        name    = sector.split('.')[1]
        sector  = sector.split('.')[0]
      }
      if (
        (typeof sector == "object") &&
        (Object.keys(sector).length == 2)
      ) {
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
    if (!yes) { yes = "checks.check" }
    if (!no)  { no  = "checks.nocheck" }

    return await this.getEmoji(await this.getTernary(test, yes, no))
  }
}

exports.RookClient = RookClient
