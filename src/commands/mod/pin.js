// @ts-nocheck

// Formatters: inlineCode
const { codeBlock, inlineCode, hyperlink, userMention, ApplicationCommandOptionType } = require('discord.js')
// ModCommand
const { ModCommand } = require('../../classes/command/modcommand.class')
// Rook-branded Embed
const { RookEmbed } = require('../../classes/embed/rembed.class')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const timeFormat = require('../../utils/formatters/timeFormat')

module.exports = class PinCommand extends ModCommand {
  constructor(client) {
    let comprops = {
      name: "pin",
      category: "mod",
      description: "Un/Pin a Message.",
      flags: {
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "mode",
          description: "Mode",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "Pin",    value: "pin" },
            { name: "Unpin",  value: "unpin" },
            { name: "Repin",  value: "repin" }
          ]
        },
        {
          name: "message-url",
          description: "Message URL",
          type: ApplicationCommandOptionType.String
        }
      ]
    }
    let props = {}

    super(
      client,
      {...comprops},
      {...props}
    )
  }


  async getMessage(client=null, messageURL="") {
    let message = null

    if (!client) {
      // this.messages.push("No client sent")
      return false
    }

    if (!messageURL || (messageURL == "")) {
      // this.messages.push("No message URL sent")
      return false
    }

    let matches = messageURL.match(/^(?:[\D]+)([\d]+)(?:[/])([\d]+)(?:[/])([\d]+)(?:[/]?)$/)
    // Couldn't identify message
    if (!matches || (matches.length < 4)) {
      this.error = true
      this.props.description = `Couldn't identify message: '${messageURL}'`
      return false
    }

    // Try to locate message
    let [ _, guildID, channelID, messageID ] = matches

    const guild = await this.getCache(client, client, "guilds", guildID)
    // Guild not found
    if (!guild) {
      this.error = true
      this.props.description = `Couldn't load Guild ID '${guildID}'`
      return false
    }

    const channel = await this.getCache(client, guild, "channels", channelID)
    // Channel not found
    if (!channel) {
      this.error = true
      this.props.description = `Couldn't load Channel ID '${channelID}'`
      return false
    }

    message = await this.getCache(client, channel, "messages", messageID)
    // Message not found
    if (!message) {
      this.error = true
      this.props.description = `Couldn't load Message ID '${messageID}'`
      return false
    }

    return message
  }

  async buildFields(client, specs, targetData) {
    // client
    // specs
    // targetId
    // targetMember
    // targetMention
    // targetType
    let targetId      = targetData.id
    let targetMember  = targetData.member
    let targetMention = targetData.mention
    let targetType    = targetData.type

    let fieldTypes = []

    /**
     * Type
     * Name, ID
     */
    fieldTypes.push([ "type" ])
    fieldTypes.push([ "name", "id" ])
    if (targetType == "message") {
      /**
       * Author
       * Guild, Channel
       */
      fieldTypes.push([ "author" ])
      fieldTypes.push([ "guild", "channel" ])
      fieldTypes.push([ "message" ])
    }
    /**
     * Creation Time
     * Mention, Code
     */
    fieldTypes.push([ "creationTime" ])
    fieldTypes.push([ "mention", "code" ])
    fieldTypes.push([ "extra" ])

    let fieldNames = {
      memberCount:  "Member Count",
      id:           "ID",
      animated:     "Animated?",
      clanTag:      "Clan Guild Tag",
      clanId:       "Clan Guild ID",
      memberFlags:  "Member Flags",
      userFlags:    "User Flags",
      parentName:   "Parent Name",
      parentId:     "Parent ID",
      displayName:  "Display Name",
      globalName:   "Global Name",
      highestRole:  "Highest Role",
      colorRole:    "Color Role",
      iconRole:     "Icon Role",
      synced:       "Synced?",
      hoisted:      "Hoisted?",
      creationTime: "Creation Time",
      joinedTime:   "Joined Time",
      seenStr:      "Last Seen Active",
      seenChan:     "Last Seen In",
      seenMsg:      "Last Seen Saying",
      botUser:      "Bot User?",
      botEdit:      "Can Bot Edit?",
      botMod:       "Can Bot Mod?"
    }

    let buildFieldRows = []
    for (let fieldRow of fieldTypes) {
      let buildFieldRow = []
      for (let fieldId of fieldRow) {
        let fieldName = fieldId in fieldNames ? fieldNames[fieldId] : fieldId.ucfirst()
        let fieldValue = null
        if (fieldId == "type") {
          fieldValue = codeBlock(targetType)
        } else if (fieldId == "name") {
          if (specs?.url) {
            fieldValue = `[${inlineCode(specs?.name)}](${specs?.url})`
          } else {
            fieldValue = codeBlock(specs[fieldId])
          }
        } else if (fieldId == "id") {
          fieldValue = codeBlock(targetId)
        } else if ([ "memberCount", "rank", "topic", "subtype", "position" ].contains(fieldId)) {
          if (!specs[fieldId]) { continue }
          fieldValue = codeBlock(specs[fieldId])
        } else if (fieldId == "clanTag") {
          fieldValue = specs?.clan?.tag ? codeBlock(specs.clan.tag) : ""
        } else if (fieldId == "clanId") {
          fieldValue = specs?.clan?.identityGuildId ? codeBlock(specs.clan.identityGuildId) : ""
        } else if (fieldId == "parentName") {
          fieldValue = specs?.parent?.name ?? ""
        } else if (fieldId == "parentId") {
          fieldValue = specs?.parent?.id ? codeBlock(specs.parent.id) : ""
        } else if ([ "highestRole", "colorRole", "iconRole" ].contains(fieldId)) {
          if (specs[fieldId] && specs[fieldId]?.id) {
            fieldValue  = mentionFuncs.roleMention(specs[fieldId].id) + "\n"
            fieldValue += inlineCode('[' + specs[fieldId].id + ']') + "\n"
            if (specs[fieldId]?.iconURL()) {
              fieldValue += hyperlink("Link", specs[fieldId].iconURL({ size: 128 }))
            } else if (specs[fieldId]?.unicodeEmoji) {
              fieldValue += specs[fieldId].unicodeEmoji
            } else {
              fieldValue += "No Icon"
            }
          }
        } else if (fieldId == "roles") {
          if (globalFuncs.empty(specs[fieldId])) { continue }
          fieldName += ' [' + specs.roles.length + specs?.highest + ']'
          fieldValue = codeBlock(specs.roles.join(", "))
        } else if ([ "memberFlags", "userFlags" ].contains(fieldId)) {
          if (globalFuncs.empty(specs[fieldId])) { continue }
          let flagDescs = await fileFuncs.getAFile(
            [
              "src",
              "dbs",
              fieldId + ".json"
            ]
          )
          let flags = []
          for (let flag of specs[fieldId]) {
            flags.push(
              (
                (flag in flagDescs) ? flagDescs[flag] : flag
              )
            )
          }
          if (!globalFuncs.empty(flags)) {
            fieldValue = codeBlock(flags.join(", "))
          }
        } else if (fieldId == "banner") {
          if (specs?.banner?.url) {
            fieldValue = hyperlink("Link", specs.banner.url)
          }
        } else if ([ "synced", "hoisted" ].contains(fieldId)) {
          let show = true
          if ((fieldId == "synced") && !(specs?.parent)) {
            show = false
          }
          if (show) {
            fieldValue = await client.getCheck(specs[fieldId])
          }
        } else if (fieldId == "message") {
          fieldValue = mentionFuncs.messageMention(targetMention, { showID: true })
        } else if (fieldId == "creationTime") {
          fieldValue = specs?.creationStr
        } else if (fieldId == "joinedTime") {
          fieldValue = specs?.joinedStr
        } else if (fieldId == "botUser") {
          fieldValue = await client.getCheck(
            targetMember?.user?.bot,
            ['types','bot'],
            ['blocks','red']
          )
        } else if (fieldId == "botEdit") {
          fieldValue = await client.getCheck(
            await this.botCanEdit(client, targetMember, true),
            ['types','admin'],
            ['blocks','red']
          )
        } else if (fieldId == "botMod") {
          fieldValue = await client.getCheck(
            await this.botCanMod(client, targetMember, true),
            ['types','mod'],
            ['blocks','red']
          )
        } else if (fieldId == "mention") {
          fieldValue = targetMention
        } else if (fieldId == "code") {
          fieldValue = codeBlock(targetMention)
        }

        if (!fieldValue) {
          if (fieldId in specs) {
            if (specs[fieldId]) {
              fieldValue = specs[fieldId]
            }
          }
        }
        if (fieldValue) {
          buildFieldRow.push(
            {
              name:  fieldName,
              value: fieldValue
            }
          )
        }
      }
      if (!globalFuncs.empty(buildFieldRow)) {
        buildFieldRows.push(buildFieldRow)
      }
    }

    // this.messages.push(JSON.stringify(fieldTypes))
    // this.messages.push(JSON.stringify(buildFieldRows))

    return buildFieldRows
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions) {
    this.messages.push(`/${this.name}: Pin Action`)

    let mode        = coptions?.mode ?? "pin"
    let messageURL  = coptions["message-url"] ?? null

    let targetType    = coptions["target-type"] ?? null
    let targetMember  = null
    let targetMention = ""

    this.props.title = {
      text: "Pin Management",
      emoji: await client.getEmoji("action.pin")
    }

    this.props.playerTypes = {
      user: "bot",
      target: "guild"
    }
    this.props.entities = {}
    this.props.description = []

    let specs = {}

    // Get Guild
    let guild = await this.getGuild(client, interaction)

    let targetId = null
    targetId = messageURL
    let message = await this.getMessage(client, messageURL)

    if (message) {
      if (message?.system) {
        this.error = true
        this.props.description = []
        this.props.description.push(`Can't pin a system message.`)
        return !this.error
      }

      targetType = "message"
      targetMention = mentionFuncs.messageMention(message.url)
      targetId = guild.id + '/' + message.channel.id + '/' + message.id
      specs.name = "Message"

      if (message?.createdTimestamp) {
        specs.creationStr = timeFormat(message?.createdTimestamp, { with: "relative" })
      }

      if (mode == "pin") {
        await message.pin()
      } else if (mode == "unpin") {
        await message.unpin()
      } else if (mode == "repin") {
        await message.unpin()
        await message.pin()
      }

      specs.author  = mentionFuncs.userMention(message.author.id, { showID: true })
      specs.guild   = mentionFuncs.guildMention(guild.name, guild.id, { showID: true })
      specs.channel = mentionFuncs.channelMention(message.channel.id, { showID: true })

      this.props.playerTypes = {
        user: "target",
        target: "target"
      }

      this.props.entities = {
        // FIXME: Standardize ChannelType icons
        target: {
          name: specs.name,
          avatar: "https://em-content.zobj.net/source/twitter/408/keycap-number-sign_23-fe0f-20e3.png"
        }
      }
    }

    if (!this.error) {
      this.props.fields = await this.buildFields(
        client,
        specs,
        {
          id:       targetId,
          member:   targetMember,
          mention:  targetMention,
          type:     targetType
        }
      )
    }

    return !this.error
  }
}
