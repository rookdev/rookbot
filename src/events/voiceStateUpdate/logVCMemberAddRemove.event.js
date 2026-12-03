// @ts-nocheck

const { GuildMember, VoiceState } = require('discord.js')
const { EventScript } = require('../../classes/event/eventscript.class')
const { RookClient } = require('../../classes/objects/rclient.class')
const mentionFuncs = require('../../utils/formatters/mentions')
const timeFormat = require('../../utils/formatters/timeFormat')
const dbFuncs = require('../../utils/db/dbFuncs')
const getters = require('../../utils/guild/getters')
const moment = require('moment')

/**
 * @class
 * @this {LogVCMemberAddRemoveEvent}
 * @public
 */
module.exports = class LogVCMemberAddRemoveEvent extends EventScript {
  constructor(client) {
    let evtprops = {
      name: "logVCMemberAddRemove",
      event: "voiceStateUpdate",
      label: "Member Joins/Leaves Voice Channel",
      description: "Log to a channel and to disk when a member joins or leaves a voice channel"
    }
    super(
      client,
      {...evtprops}
    )
  }

  /**
   * 
   * @param {RookClient} client 
   * @param {VoiceState} oldState 
   * @param {VoiceState} newState 
   * @returns 
   */
  async action(client, oldState, newState) {
    // this.messages.push(`/${this.name}: Event Action`)
    let logProps = {}
    logProps.color = client.profile.colors.info
    logProps.title = { text: "[Log] Member Joined/Left VC", emoji: await client.getEmoji(['channels','GuildVoice']) }

    let guild = null
    let state = null
    let status = ""
    let channel = null
    if (oldState) {
      // Old State
      let oldGuild = await getters.getGuild(client, oldState)
      guild = oldGuild
      if (oldState.channelId) {
        // Old State had a Channel
        // We've been connected
        let oldChannel = await getters.getCachedChannel(client, oldGuild, oldState.channelId)
        channel = oldChannel
      } else {
        // Old state didn't have a channel
        // We just now connected
        state = oldState
        status = "connected"
        logProps.color = client.profile.colors.good
        logProps.title.text = "[Log] Member Joined VC"
        logProps.title.emoji = ((await client.getEmoji(['actions','join'])) + (await client.getEmoji(['channels','GuildVoice'])))
      }
    }
    if (newState) {
      // New State
      let newGuild = await getters.getGuild(client, newState)
      guild = newGuild
      if (newState.channelId) {
        // New State had a channel
        // We've been connected
        let newChannel = await getters.getCachedChannel(client, newGuild, newState.channelId)
        channel = newChannel
      } else {
        // New State doesn't have a channel
        // We just now disconnected
        state = newState
        status = "disconnected"
        logProps.color = client.profile.colors.bad
        logProps.title.text = "[Log] Member Left VC"
        logProps.title.emoji = ((await client.getEmoji(['actions','leave'])) + (await client.getEmoji(['channels','GuildVoice'])))
      }
    }

    if (!guild)   { return false } // No guild
    if (!state)   { return false } // No state
    if (!channel) { return false } // No channel

    // OVERRIDE: Bots
    // Skip logging join/leaves from specific accounts
    if (
      [
        "1470151477610938509",  // Green-bot Classic
        "783708073390112830",   // Green-bot
        "1222739006350032966"   // Suno Bot
      ].includes(state.id)
    ) {
      return false
    }

    let dbRes = await dbFuncs.getDB(guild.id, "autoresponders", "", "fs", true)
    let responses = dbRes[0]
    this.messages.push(...dbRes[1])

    if (!responses["keys"]) { return false }
    if (responses["keys"].indexOf("vclogs") == -1) { return false }

    logProps.playerTypes = {
      user: "guild",
      target: "target"
    }
    logProps.entities = {
      guild: {
        name: guild.name,
        avatar: await guild.iconURL({ size: 128 })
      },
      target: {
        name: state.member.displayName,
        avatar: await state.member.displayAvatarURL({ size: 128 })
      }
    }

    logProps.fields = []
    logProps.fields.push(
      [
        {
          name: (status == "connected" ? "Joined" : "Left") + " At",
          value: timeFormat(
            moment.utc().format("x"),
            { with: "relative" }
          )
        }
      ]
    )
    logProps.fields.push(
      [
        {
          name: "Member",
          value: mentionFuncs.userMention(state.id)
        }
      ]
    )
    logProps.fields.push(
      [
        {
          name: "Channel",
          value: mentionFuncs.channelMention(channel.id)
        }
      ]
    )
    logProps.fields.push(
      [
        {
          name: "Guild",
          value: mentionFuncs.guildMention(guild.name, guild.id)
        }
      ]
    )
    // FIXME: Decide if I want to extrapolate these
    logProps.fields.push(
      [
        {
          name: "Self Deaf",
          value: state.selfDeaf ? "🚫👂" : "👂"
        },
        {
          name: "Self Mute",
          value: state.selfMute ? "🔇" : "🔊"
        },
        {
          name: "Self Video",
          value: state.selfVideo ? "🚫📹" : "📹"
        }
      ],
      [
        {
          name: "Server Deaf",
          value: state.serverDeaf ? "🚫👂" : "👂"
        },
        {
          name: "Server Mute",
          value: state.serverMute ? "🔇" : "🔊"
        }
      ]
    )

    let memberCount = 0
    let memberMentions = []
    logProps.description = []
    for (let [memberID, member] of await channel.members) {
      let connectionEmoji = ((memberID == state.id) && (status == "connected")) ? "🟢" : "⚫"
      let memberMention = connectionEmoji + mentionFuncs.userMention(memberID)
      memberMentions.push(memberMention)
      memberCount++
    }
    if (status == "disconnected") {
      let memberID = state.id
      let memberMention = mentionFuncs.userMention(memberID)
      memberMention = (await client.getCheck(false)) + memberMention
      memberMentions.push(memberMention)
    }
    logProps.description.push(`**Members (${memberCount})**`)
    logProps.description.push(...memberMentions)

    // client
    // guild
    // logging-<this> guildchannel key
    // embed props
    await this.logPost(
      client,
      guild,
      "vclogs",
      logProps
    )

    let logLines = [
      `Member:  ${state.member.user.tag} (ID: ${state.id})`,
      `Guild:   ${guild.name} (ID: ${guild.id})`,
      `Channel: #${channel.name} (ID: ${channel.id})`,
      `Action:  ` + status.ucfirst()
    ]

    // client
    // data
    // <region><this>.log
    await this.logFile(
      client,
      logLines,
      "vclogs"
    )

    // appended messages for debugging
    await this.logMessages(
      logProps.title.emoji,
      {
        guild: guild.name,
        member: state.member.user.tag,
        channel: channel.name,
        action: status
      }
    )
  }
}
