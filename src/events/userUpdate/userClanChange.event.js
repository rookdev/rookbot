const { User, codeBlock } = require('discord.js')
const { EventScript } = require('../../classes/event/eventscript.class')
const { RookClient } = require('../../classes/objects/rclient.class')

const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const getters = require('../../utils/guild/getters')

/**
 * @class
 * @this {UserClanChangeEvent}
 * @public
 */
module.exports = class UserClanChangeEvent extends EventScript {
  constructor(client) {
    let evtprops = {
      name: "userClanChange",
      event: "userUpdate",
      label: "User Changes Clan",
      description: "Log to a channel when a member updates their clan to one we know"
    }
    super(
      client,
      {...evtprops}
    )
  }
  /**
   * 
   * @param {RookClient}  client 
   * @param {User}        oldUser 
   * @param {User}        newUser 
   * @returns 
   */
  async action(client, oldUser, newUser) {
    // this.messages.push(`/${this.name}: Event Action`)

    if (!newUser) {
      this.messages.push(`No new user!`)
      return false
    }

    if (globalFuncs.isDiscord(client)) {
      // OVERRIDE: Guilds
      let repData = {
        "246204694396010497": {
          "name":   "Juritsu's Safe Haven",
          "roleID": "1570283522650804264"
        },
        "1300236759606497310": {
          "name":   "ECHOES",
          "roleID": "1570313689247260702"
        },
        "1450159772622913628": {
          "name":   "ZDoI Randomizer Community",
          "roleID": "1570271647909552229"
        }
      }

      // If primaryGuild not of a known guild, bail
      // If primaryGuild of a known guild, figure out if gained/lost
      // Based on gained/lost, flip role

      let oldClan       = oldUser?.primaryGuild?.identityGuildId
      let newClan       = newUser?.primaryGuild?.identityGuildId
      let gotClan       = (!oldClan &&  newClan)
      let lostClan      = ( oldClan && !newClan)
      let differentClan = (
        (oldClan && newClan) &&
        (oldClan != newClan)
      )
      let clanChange  = (
        gotClan ||
        lostClan ||
        differentClan
      )

      // If primaryGuild didn't change, bail
      if (!clanChange) { return false }

      // If primaryGuild not of a known guild, bail
      let guildIDs = Object.keys(repData)
      let oldKnown = oldClan && guildIDs.contains(oldClan)
      let newKnown = newClan && guildIDs.contains(newClan)
      if (!(oldKnown || newKnown)) {
        await this.logMessages(
          logProps.title.emoji,
          {
            member: newUser.tag,
            old: oldClan,
            new: newClan,
            gotClan,
            lostClan,
            differentClan,
            clanChange,
            oldKnown,
            newKnown
          }
        )
        return false
      }

      let logProps = {}
      logProps.title = { text: "[Log] Member Changed Clan", emoji: await client.getEmoji("types.guild") }
      if (gotClan) {
        logProps.title.emoji = await client.getEmojis(["blocks.green","types.guild"])
      } else if (lostClan) {
        logProps.title.emoji = await client.getEmojis(["blocks.red","types.guild"])
      }
      logProps.color = client.profile.colors.info
      logProps.fields = []
      logProps.fields.push(
        [
          {
            name: "Member Mention",
            value: mentionFuncs.userMention(newUser.id, { showID: true })
          }
        ]
      )

      let repGuild = null

      let logMessages = {}
      logMessages.member = newUser.tag

      // Cycle through sent guilds
      for (let [mode, repGuildID] of Object.entries
        (
          {
            remove: oldClan,
            add:    newClan
          }
        )
      ) {
        // Get canned guild data
        let rData = repData[repGuildID]
        // If we've got a role to manage
        if ("roleID" in rData) {
          let repRoleID = rData["roleID"]
          // Get the guild
          repGuild  = await getters.getCachedGuild(client, repGuildID)
          // If we have a guild object
          if (repGuild) {
            // Get the member
            let member = await getters.getCachedMember(client, repGuild, newUser.id)
            // If we have a member
            if (member) {
              // If we're adding, add the role
              if (mode == "add") {
                logMessages.newClan = {
                  name: repGuild.name,
                  tag:  newUser?.primaryGuild?.tag,
                  id:   repGuild.id,
                  mode: mode
                }
                if (newUser?.primaryGuild?.badge) {
                  logProps.playerTypes = {
                    user:   "guild",
                    target: "target"
                  }
                  logProps.entities = {
                    guild: {
                      name:   repGuild.name,
                      id:     repGuild.id,
                      avatar: await repGuild.iconURL({ size: 128 })
                    },
                    target: {
                      name:   newUser.tag,
                      id:     newUser.id,
                      avatar: await newUser.guildTagBadgeURL({ size: 128 }),
                      tag:    newUser.tag
                    }
                  }
                }
                logProps.fields.push(
                  [
                    {
                      name: "New Clan",
                      value: (await client.getEmoji("blocks.green")) + " " + mentionFuncs.guildMention(repGuild.name, repGuild.id, { showID: true })
                    },
                    {
                      name: "New Tag",
                      value: await client.getTernary(
                        newUser?.primaryGuild?.tag,
                        codeBlock(newUser.primaryGuild.tag),
                        ""
                      )
                    }
                  ]
                )
                await member.roles.add(repRoleID)
              } else if (mode == "remove") {
                // If we're removing, remove the role
                logMessages.oldClan = {
                  name: repGuild.name,
                  tag:  oldUser?.primaryGuild?.tag,
                  id:   repGuild.id,
                  mode: mode
                }
                logProps.fields.push(
                  [
                    {
                      name: "Old Clan",
                      value: (await client.getEmoji("blocks.red")) + " " + mentionFuncs.guildMention(repGuild.name, repGuild.id, { showID: true })
                    },
                    {
                      name: "Old Tag",
                      value: await client.getTernary(
                        oldUser?.primaryGuild?.tag,
                        codeBlock(oldUser.primaryGuild.tag),
                        ""
                      )
                    }
                  ]
                )
                await member.roles.remove(repRoleID)
              }
              // client
              // guild
              // logging-<this> guildchannel key
              // embed props
              if (oldClan == repGuild.id) {
                logProps.color = client.profile.colors.bad
              } else if (newClan == repGuild.id) {
                logProps.color = client.profile.colors.good
              }
              await this.logPost(
                client,
                repGuild,
                ["clans", "roles", "members"],
                logProps
              )
              logProps.color = client.profile.colors.info
            }
          }
        }
      }

      // If we got this far, we've likely succeeded
      // appended messages for debugging
      await this.logMessages(
        logProps.title.emoji,
        logMessages
      )
    }
  }
}
