// @ts-nocheck

const { AuditLogEvent, GuildMember, inlineCode, hyperlink } = require('discord.js')
const { EventScript } = require('../../classes/event/eventscript.class')
const { RookClient } = require('../../classes/objects/rclient.class')
const mentionFuncs = require('../../utils/formatters/mentions')
const inviteFuncs = require('../../utils/guild/invites')
const timeFormat = require('../../utils/formatters/timeFormat')
const moment = require('moment')

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * @class
 * @this {LogMemberJoinEvent}
 * @public
 */
module.exports = class LogMemberJoinEvent extends EventScript {
  constructor(client) {
    let evtprops = {
      name: "logMemberJoin",
      event: "guildMemberAdd",
      label: "Member Joined",
      description: "Log to a channel and to disk when a member joins"
    }
    super(
      client,
      {...evtprops}
    )
  }

  /**
   * 
   * @param {RookClient} client 
   * @param {GuildMember} newMember 
   * @returns 
   */
  async action(client, newMember) {
    // this.messages.push(`/${this.name}: Event Action`)

    let joinedDateTime  = moment.utc(newMember.joinedTimestamp)
    let createdDateTime = moment.utc(newMember.user.createdTimestamp)
    let guild           = await this.getProp(client, newMember, "guild")

    await wait(1 * 1000)
    let findInviteRes = await inviteFuncs.findUsedInvite(client, newMember)
    let usedInvite = findInviteRes[0]
    this.messages = [...this.messages, ...findInviteRes[1]]

    let logProps = {
      color: client.profile.colors.good,
      title: {
        text: "[Log] Member Joined",
        emoji: await client.getEmoji(['actions','join'])
      },
      entities: {
        guild: {
          name: guild.name,
          avatar: await guild.iconURL({ size: 128 })
        },
        target: {
          name: newMember.user.displayName,
          avatar: await newMember.user.displayAvatarURL( { size: 128 } )
        }
      },
      playerTypes: {
        user: "guild",
        target: "target"
      },
      fields: [
        [
          {
            name: "Joined At",
            value: joinedDateTime
              ? timeFormat(
                  joinedDateTime.format("x"),
                  { with: "relative" }
                )
              : 'Unknown'
          }
        ],
        [
          {
            name: "Created At",
            value: createdDateTime
              ? timeFormat(
                  createdDateTime.format("x"),
                  { with: "relative" }
                )
              : 'Unknown'
          }
        ],
        [
          {
            name: "Member Joined",
            value: hyperlink(
              newMember.user.tag,
              `https://discord.com/users/${newMember.user.id}`
            )
          }
        ],
        [
          {
            name: "Member Mention",
            value: mentionFuncs.userMention(
              newMember.user.id,
              { showID: true }
            )
          }
        ],
        [
          {
            name: "Guild",
            value: mentionFuncs.guildMention(
              guild.name,
              guild.id,
              { showID: true }
            )
          }
        ]
      ]
    }

    if (usedInvite) {
      let inviteUses = ""
      if (usedInvite?.uses) {
        inviteUses += usedInvite.uses
      }
      if (usedInvite?.maxUses) {
        inviteUses += '/' + usedInvite.maxUses
      }
      logProps.fields.push(
        [
          {
            name: "Invite Used",
            value: usedInvite?.code ? hyperlink(inlineCode(usedInvite.code), `http://discord.gg/${usedInvite.code}`) : ""
          },
          {
            name: "Invite Uses",
            value: inviteUses
          },
          {
            name: "Inviter",
            value: ((usedInvite?.inviterId && (usedInvite.inviterId != "")) ? mentionFuncs.userMention(usedInvite.inviterId, { showID: true }) : "")
          }
        ]
      )
    }

    // client
    // guild
    // logging-<this> guildchannel key
    // embed props
    await this.logPost(
      client,
      guild,
      "members",
      logProps
    )

    let logLines = [
      `User:  ${newMember.user.tag} (ID: ${newMember.user.id})`,
      `Guild: ${guild.name} (ID: ${guild.id})`
    ]
    // client
    // data
    // <region><this>.log
    await this.logFile(
      client,
      logLines,
      "memberChanges"
    )

    let inviter = null
    if (usedInvite?.inviterId) {
      inviter = await this.getCache(client, guild, "members", usedInvite.inviterId)
    }
    // appended messages for debugging
    await this.logMessages(
      (await client.getEmoji(['actions','join'])),
      {
        guild: guild.name,
        member: newMember.user.tag,
        invite: usedInvite?.code,
        inviter: inviter?.user?.tag,
        action: "join"
      }
    )
  }
}
