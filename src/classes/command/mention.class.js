const {
  DiscordjsTypeError,
  ChannelType,
  codeBlock,
  hyperlink,
  inlineCode,
  italic
} = require('discord.js')
const { RookCommand } = require('./rcommand.class')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const stringFuncs = require('../../utils/primitives/stringFuncs')
const timeFormat = require('../../utils/formatters/timeFormat')
const fileFuncs = require('../../utils/fs/fileFuncs')
const moment = require('moment')

// natSort
function natSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true });
}

class MentionCommand extends RookCommand {
  constructor(client, comprops, props) {
    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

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
    if (targetType == "channel") {
      /**
       * Parent Name, Parent ID
       * Topic
       * SubType, Synced?
       */
      fieldTypes.push([ "parentName", "parentId" ])
      fieldTypes.push([ "topic" ])
      fieldTypes.push([ "subtype", "synced" ])
      fieldTypes.push([ "pins" ])
    } else if (targetType == "emoji") {
      /**
       * Animated?
       */
      fieldTypes.push([ "animated" ])
    } else if (targetType == "message") {
      /**
       * Author
       * Guild, Channel
       */
      fieldTypes.push([ "author" ])
      fieldTypes.push([ "guild", "channel" ])
      fieldTypes.push([ "message" ])
    } else if (targetType == "user") {
      /**
       * Clan Tag, Clan ID
       * Nickname, Display Name, Global Name
       * Roles
       * Member Flags
       * User Flags
       * Profile Banner
       * Bot User? Can Bot Edit? Can Bot Moderate?
       * Joined Time
       */
      fieldTypes.push([ "clanTag", "clanId" ])
      fieldTypes.push([ "nickname", "displayName", "globalName" ])
      fieldTypes.push([ "roles" ])
      fieldTypes.push([ "highestRole", "colorRole", "iconRole" ])
      fieldTypes.push([ "memberFlags"])
      fieldTypes.push([ "userFlags"])
      fieldTypes.push([ "banner" ])
      // fieldTypes.push([ "seenStr", "seenChan", "seenMsg" ])
      fieldTypes.push([ "botUser", "botEdit", "botMod" ])
      fieldTypes.push([ "joinedTime" ])
    } else if (targetType == "role") {
      /**
       * Member Count, Rank
       * IconRole (hack to see unicode emoji)
       * Position, Color, Hoisted?
       */
      fieldTypes.push([ "memberCount", "rank" ])
      fieldTypes.push([ "iconRole" ])
      fieldTypes.push([ "position", "color", "hoisted" ])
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
            fieldValue = specs[fieldId] ?
              this.profile.emojis.check :
              this.profile.emojis.nocheck
          }
        } else if (fieldId == "message") {
          fieldValue = mentionFuncs.messageMention(targetMention, { showID: true })
        } else if (fieldId == "creationTime") {
          fieldValue = specs?.creationStr
        } else if (fieldId == "joinedTime") {
          fieldValue = specs?.joinedStr
        } else if (fieldId == "botUser") {
          fieldValue = targetMember.user.bot ? client.profile.emojis.bot : "🟥"
        } else if (fieldId == "botEdit") {
          fieldValue = await this.botCanEdit(client, targetMember, true) ? "🛠" : "🟥"
        } else if (fieldId == "botMod") {
          fieldValue = await this.botCanMod(client, targetMember, true) ? "🔨" : "🟥"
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

  async action(client, interaction, coptions) {
    // Get Target Input
    let targetInput   = ""
    // Get Target Type
    let targetType    = coptions["target-type"] ?? null
    let targetMember  = null
    let targetMention = ""
    let messageURL    = coptions["message-url"] ?? null

    for (let check of 
      [
        "mention",
        "channel",
        "emoji",
        "role",
        "user",
        "target"
      ]
    ) {
      if (check in coptions) {
        if (!["mention","target"].includes(check)) {
          targetType = check
        }
        targetInput = coptions[check]
      }
    }

    // Get Target ID
    let targetId = targetInput.replace(/[<#@&!>]/g, '')  // Remove <@>, <@!>, and >

    // this.messages.push(
    //   [
    //     `/mention: Input`,
    //     `Input:    ${targetInput}`,
    //     `ID:       ${targetId}`,
    //     `InType:   ${targetType}`
    //   ].join("\n")
    // )

    for(let [check, mentionType] of Object.entries
      (
        // Check for Mention Type
        {
          "\@\!": "user",
          "@":    "user",
          "\#\!": "channel",
          "#":    "channel",
          ":":    "emoji"
        }
      )
    ) {
      if(targetInput.includes(check)) {
        targetType = mentionType
      }
    }

    // console.log(
    //   "Input: " + JSON.stringify(
    //     {
    //       targetInput,
    //       targetId,
    //       targetType
    //     }
    //   )
    // )

    try {
      if ((!targetType) && (interaction?.options?.getSubcommand())) {
        targetType = interaction.options.getSubcommand()
      }
    } catch (error) {
      if (error instanceof DiscordjsTypeError) {
        // do nothing
      } else {
        this.error = true
        this.messages.push(error.stack)
      }
    }

    // console.log(
    //   "Subcommand Check: " + JSON.stringify(
    //     {
    //       targetInput,
    //       targetId,
    //       targetType
    //     }
    //   )
    // )

    if (targetType == "emoji") {
      targetId = targetId.substring(targetId.indexOf(':', 2) + 1)
    }

    if (messageURL) {
      targetType = "message"
    }

    if (!targetType) {
      targetType = "channel"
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

    switch(targetType) {
      // Channel
      case "channel":
        targetMention = mentionFuncs.channelMention(targetId)
        if (guild) {
          let channel = null
          try {
            channel = await this.getChannel(client, interaction, targetId)
          } catch (error) {
            this.error = true
            this.props.description = `Channel ${inlineCode(targetId)} not found in ${italic(guild.name)}`
            return false
          }
          if (channel) {
            specs = {
              name: channel?.name,
              topic: channel?.topic,
              subtype: ChannelType[channel.type],
              position: channel?.position,
              extra: channel?.flags?.toArray().join(", ")
            }
            if (specs.subtype == "GuildCategory") {
              this.props.description.push("Channels".boldUnderline())
              this.props.description.push("🏁" + " " + "📝" + " " + "🔄")
              let children = await channel?.children?.cache
              let channels = []
              for (let [cID, child] of children) {
                if (!channels[child.position]) {
                  channels[child.position] = []
                }
                channels[child.position][cID] = child
              }
              for (let position of Object.keys(channels).toSorted(natSort)) {
                for (let childId of Object.keys(channels[position]).toSorted(natSort)) {
                  let thisChannel = channels[position][childId]
                  let child = ""
                  child += inlineCode(thisChannel.position.toString().padStart(2)) + " "
                  child += inlineCode(thisChannel.rawPosition.toString().padStart(2)) + " "
                  child += thisChannel.permissionsLocked ? this.profile.emojis.check : this.profile.emojis.nocheck
                  switch (ChannelType[thisChannel.type]) {
                    // Voice
                    case "GuildVoice":
                      child += "🔊"
                      break
                    // Forum
                    case "GuildForum":
                      child += "🗪"
                      break
                    // Announcement
                    case "GuildAnnouncement":
                    case "GuildNews":
                      child += "📣"
                      break
                    // Stage
                    case "GuildStageVoice":
                      child += "🛜"
                      break
                    // Text
                    default:
                      child += "#️⃣"
                      break
                  }
                  child += inlineCode(thisChannel.name)
                  this.props.description.push(child)
                }
              }
            }
            if (channel?.parent?.name) {
              specs.parent = {
                name: channel.parent.name,
                id: channel.parent.id
              }
            }
            if (channel?.permissionsLocked) {
              specs.synced = true
            }
            if (specs.extra) {
              specs.extra = codeBlock(specs.extra)
            }
            if (channel?.createdTimestamp) {
              specs.creationStr = timeFormat(channel?.createdTimestamp, { with: "relative" })
            }
            if (channel?.messages) {
              let numPins = 0
              if (typeof channel?.messages?.fetchPins === "function") {
                let fetchedPins = await channel.messages.fetchPins()
                numPins += fetchedPins.items.length
                while(fetchedPins.hasMore) {
                  fetchedPins = await channel.messages.fetchPins(
                    {
                      before: fetchedPins.items.at(-1).pinnedAt
                    }
                  )
                }
              }
              if (numPins) {
                specs.numPins = codeBlock(numPins)
              }
            }

            // Set Target to Channel
            let avatar = ""
            switch (specs?.subtype) {
              case "GuildForum":    // Forum
                avatar = "https://em-content.zobj.net/source/lg/57/two-speech-bubbles_1f5ea.png"
                break
              case "GuildNews":     // Announcements
                avatar = "https://em-content.zobj.net/source/twitter/408/megaphone_1f4e3.png"
                break
              case "GuildVoice":    // Voice
                avatar = "https://em-content.zobj.net/source/twitter/408/speaker-high-volume_1f50a.png"
                break
              case "GuildCategory": // Category
                avatar = "https://em-content.zobj.net/source/twitter/408/file-folder_1f4c1.png"
                break
              default:
                avatar = "https://em-content.zobj.net/source/twitter/408/keycap-number-sign_23-fe0f-20e3.png"
                break
            }
            for (let [specialChannelType, specialChannelId] of Object.entries(
              {
                afk:            guild?.afkChannelId,
                publicUpdates:  guild?.publicUpdatesChannelId,
                rules:          guild?.rulesChannelId,
                safetyAlerts:   guild?.safetyAlertsChannelId,
                system:         guild?.systemChannelId,
                widget:         guild?.widgetChannelId
              }
            )) {
              if (specialChannelId && (specialChannelId == targetId)) {
                switch(specialChannelType) {
                  case "afk":
                    avatar = "https://em-content.zobj.net/source/twitter/408/sleeping-face_1f634.png"
                    specs.subtype += ", AFK"
                    break
                  case "publicUpdates":
                    avatar = "https://em-content.zobj.net/source/twitter/408/gear_2699-fe0f.png"
                    specs.subtype += ", Public Updates"
                    break
                  case "rules":
                    avatar = "https://em-content.zobj.net/source/twitter/408/memo_1f4dd.png"
                    specs.subtype += ", Rules"
                    break
                  case "safetyAlerts":
                    avatar = "https://em-content.zobj.net/source/twitter/408/safety-vest_1f9ba.png"
                    specs.subtype += ", Safety Alerts"
                    break
                  case "system":
                    avatar = "https://em-content.zobj.net/source/twitter/408/desktop-computer_1f5a5-fe0f.png"
                    specs.subtype += ", System"
                    break
                  case "widget":
                    avatar = "https://em-content.zobj.net/source/twitter/408/globe-with-meridians_1f310.png"
                    specs.subtype += ", Widget"
                    break
                }
              }
            }
            if (specs?.subtype) {
              if (specs.subtype.indexOf(", ") > -1) {
                specs.subtype = specs.subtype.split(", ").join("\n")
              }
            }
            this.props.playerTypes = {
              user: "target",
              target: "target"
            }

            this.props.entities = {
              target: {
                name: specs.name,
                avatar: avatar
              }
            }
          }
        }
        break
      // Emoji
      case "emoji":
        if (guild) {
          let emoji = null
          try {
            emoji = await this.getCache(client, guild, "emojis", targetId)
          } catch (error) {
            this.error = true
            this.props.description = `Emoji ${inlineCode(targetId)} not found in ${italic(guild.name)}`
            return false
          }
          if (emoji) {
            if (!emoji?.name) {
              break
            }
            specs = {
              name: emoji?.name,
              url: await emoji?.imageURL({ size: 128 }),
              animated: emoji?.animated ?
                (
                  emoji.animated ?
                  this.profile.emojis.check :
                  this.profile.emojis.nocheck
                )
                : this.profile.emojis.nocheck
            }
            targetMention = mentionFuncs.emojiMention(specs.name, targetId)
            if (emoji?.createdTimestamp) {
              specs.creationStr = timeFormat(emoji?.createdTimestamp, { with: "relative" })
            }

            if (specs?.url) {
              // Set Target to Emoji
              this.props.playerTypes = {
                user: "target",
                target: "target"
              }
              this.props.entities = {
                target: {
                  name: specs.name,
                  avatar: specs.url
                }
              }
            }
          }
        }
        break
      // Role
      case "role":
        targetMention = mentionFuncs.roleMention(targetId)
        if (guild) {
          let role = await this.getCache(client, guild, "roles", targetId)
          if (role) {
            if (!role?.name) {
              break
            }
            let numRoles = await guild.roles.fetch()
            let roleCounts = await guild.roles.fetchMemberCounts()
            numRoles = numRoles.size
            specs = {
              name: role?.name,
              url: await role?.iconURL({ size: 128 }),
              hoisted: role?.hoist ?
                (
                  role.hoist ?
                  this.profile.emojis.check :
                  this.profile.emojis.nocheck
                ) :
                this.profile.emojis.nocheck,
              position: role?.position,
              rank: numRoles - role?.position,
              memberCount: roleCounts.get(role.id)
            }
            if (role?.colors) {
              let colors = Object.values(role.colors)
                .filter(v => v)
                .map(v => ("#" + v.toString(16).toUpperCase()))
                .join("\n")
              if (colors) {
                specs.color = codeBlock(colors)
              }
            }

            this.props.color = role?.hexColor

            if (role?.createdTimestamp) {
              specs.creationStr = timeFormat(role?.createdTimestamp, { with: "relative" })
            }

            // Set Target to Role Icon
            this.props.playerTypes = {
              user: "target",
              target: "target"
            }

            this.props.entities = {
              target: {
                name: specs?.name
              }
            }

            let avatar = null
            if (specs?.url) {
              avatar = specs.url
            } else if (role?.unicodeEmoji) {
              specs.iconRole = role
            } else {
              avatar = "https://em-content.zobj.net/source/twitter/408/busts-in-silhouette_1f465.png"
            }

            if (avatar) {
              this.props.entities.target.avatar = avatar
            }
          }
        }
        break
      // User
      case "user":
        targetMention = mentionFuncs.userMention(targetId)

        // Get Guild Member
        try {
          targetMember = await this.getCache(client, guild, "members", targetId)
        } catch(err) {
          // this.messages.push(err)
        }
        if (!targetMember) {
          targetMember = await this.getCache(client, client, "users", targetId)
        }
        if (targetMember) {
          if (targetMember?.user) {
            await targetMember.user.fetch()
          } else {
            targetMember = {
              user: targetMember
            }
          }
          specs = {}
          specs.nickname      = targetMember?.nickname                ?? targetMember?.displayName
          specs.displayName   = targetMember?.displayName
          specs.globalName    = targetMember?.user?.globalName        ?? targetMember?.user?.tag      ?? "??"
          specs.username      = targetMember?.user?.tag               ?? targetMember?.user?.username ?? "??"
          specs.discriminator = targetMember?.user?.discriminator  ?? "0000"
          if (specs.username != "??") {
            specs.name = specs.username
          } else if (targetMember?.user?.username) {
            specs.name = `${targetMember.user.username}#${targetMember.user.discriminator}`
          }

          this.props.color = targetMember?.displayHexColor ?? ""

          if (targetMember?.roles) {
            const roles = await targetMember
              .roles
              .valueOf()
              .sort(
                (roleA, roleB) => roleB.position - roleA.position
              )
              .map(role=>role.name)
              .filter(roleName=>roleName != "@everyone")
            if (roles) {
              specs.roles = roles
            }
          }

          specs.memberFlags = targetMember?.flags       ? targetMember.flags.toArray()      : null
          specs.userFlags   = targetMember?.user?.flags ? targetMember.user.flags.toArray() : null

          let highestRole = await targetMember?.roles?.highest
          let colorRole   = await targetMember?.roles?.color
          let iconRole    = await targetMember?.roles?.icon

          if (highestRole) {
            specs.highest     = highestRole
            specs.highestRole = highestRole
          }
          if (colorRole) {
            specs.colorRole = colorRole
          }
          if (iconRole) {
            specs.iconRole = iconRole
          }

          specs.clan = targetMember?.user?.primaryGuild
          specs.banner = targetMember?.user?.banner ? { url: await targetMember.user.bannerURL({ size: 512, extension: "png" }) } : null

          if (specs?.highest) {
            let numRoles = await guild.roles.fetch()
            numRoles = numRoles.size
            let highName = specs.highest.name
            let highRank = numRoles - specs.highest.position
            if (await targetMember.guild.ownerId === targetId) {
              highName = "Server Owner"
              highRank = "0"
              specs.roles = ["Server Owner", ...specs.roles]
            }
            specs.highest = `; highest is ${highName} [#${highRank}]`
          }

          if (targetMember?.user?.createdTimestamp) {
            specs.creationStr = timeFormat(targetMember?.user?.createdTimestamp, { with: "relative" })
          }
          if (targetMember?.joinedTimestamp) {
            specs.joinedStr = timeFormat(targetMember?.joinedTimestamp, { with: "relative" })
          }

          if (targetMember?.presence?.status) {
            specs.status = targetMember.presence.status != "offline"
          }

          if (guild) {
            let pretty_name = "Message_Stamp".split("_").map(x=>x.ucfirst()).join(" ")
            let logFilePath = fileFuncs.getAPath(
              [
                "src",
                "botlogs"
              ],
              ((this.DEV ? "DEV" : "") + "member" + pretty_name.replace(" ", "") + "s.log")
            )
            let pad = 20
            let userIDStr = `U:${targetId.padEnd(pad)}` + `;`
            let guildIDStr = `G:${guild.name}:[${guild.id}]`
            let entries = fileFuncs.getAFile(logFilePath)
            if (entries) {
              // this.messages.push("We've got entries!")
              if (entries.includes(userIDStr + guildIDStr)) {
                // this.messages.push("We've got a user!")
                let userIdx = entries.indexOf(userIDStr + guildIDStr)
                if (userIdx) {
                  // this.messages.push(`First instance is at: ${userIdx}`)
                  let recordNumber = -1
                  recordNumber = Math.ceil(userIdx / 192)
                  if (recordNumber > 0) {
                    recordNumber -= 1
                    // this.messages.push(`User is at: ${recordNumber}!`)
                    entries = entries.split("\n")
                    let record = entries[recordNumber]

                    specs.online = false
                    if (targetMember?.presence?.status) {
                      specs.online = targetMember.presence.status != "offline"
                      switch(targetMember.presence.status) {
                        case "invisible":
                          this.props.color = "#808080"
                          break
                        case "idle":
                          this.props.color = "#ffaf00"
                          break
                        case "dnd":
                          this.props.color = "#ff0000"
                          break
                        case "online":
                          this.props.color = "#00ff00"
                          break
                        default:
                          this.props.color = "#000000"
                          break
                      }
                    }
                    specs.seenStr = specs.online ? "🟩ONLINE🟩" : "SEEN"
                    let seenTime  = record.match(/T\:([^;]+)/)
                    let seenChan  = record.match(/C\:([\d]+)/)
                    let seenMsg   = record.match(/M\:([\d]+)/)

                    if (!specs.online || true) {
                      if (seenTime) {
                        // this.messages.push(seenTime)
                        specs.seenStr = timeFormat(moment.utc(seenTime[1]), { with: "relative" })
                      }
                    }
                    if (seenChan) {
                      if (seenMsg) {
                        specs.seenChan = `https://discord.com/channels/${guild.id}/${seenChan[1]}`
                        specs.seenMsg = `${specs.seenChan}/${seenMsg[1]}`
                      }
                    }
                  }
                }
              }
            }
          }

          console.log("PASSED SEENER")

          // Set Target to Member
          this.props.playerTypes = {
            user: "target",
            target: "target"
          }
          let targetAvatar = ""
          let targetImage = ""
          if (globalFuncs.isStoat(client)) {
            targetAvatar = await targetMember?.avatarURL
            targetImage = await targetMember?.avatarURL
          } else {
            // "discord"
            if (targetMember?.nickname) {
              targetAvatar = await targetMember.displayAvatarURL({ size: 128 })
              targetImage = await targetMember.displayAvatarURL({ size: 256 })
            } else {
              targetAvatar = await targetMember.user.displayAvatarURL({ size: 128 })
              targetImage = await targetMember.user.displayAvatarURL({ size: 256 })
            }
          }

          if (specs?.clan?.badge) {
            targetAvatar = await targetMember.user.guildTagBadgeURL({ size: 128 })
          } else if (specs?.iconRole) {
            targetAvatar = specs.iconRole.iconURL({ size: 128 })
          }

          this.props.entities = {
            target: {
              type:   "target",
              id:     targetId,
              name:   specs.globalName,
              url:    "http://example.com/target",
              avatar: targetAvatar,
              tag:    targetMember.user.tag
            }
          }
          this.props.image = {
            image: targetImage
          }
        }
        break
      // Message
      case "message":
        targetId = messageURL
        let message = await this.getMessage(client, messageURL)
        if (message) {
          targetMention = mentionFuncs.messageMention(message.url)
          targetId = guild.id + '/' + message.channel.id + '/' + message.id
          specs.name = "Message"

          if (message?.createdTimestamp) {
            specs.creationStr = timeFormat(message?.createdTimestamp, { with: "relative" })
          }
          specs.author = mentionFuncs.userMention(message.author.id, { showID: true })
          specs.guild = mentionFuncs.guildMention(guild.name, guild.id, { showID: true })
          specs.channel = mentionFuncs.channelMention(message.channel.id, { showID: true })

          this.props.playerTypes = {
            user: "target",
            target: "target"
          }

          this.props.entities = {
            target: {
              name: specs.name,
              avatar: "https://em-content.zobj.net/source/twitter/408/keycap-number-sign_23-fe0f-20e3.png"
            }
          }
        }
        break
      default:
        targetMention = "Error"
        this.error = true
        this.props.description = `Invalid channel type ['${targetType}']`
        return false
    }

    if (!specs?.name || !specs.name || specs.name == "") {
      this.error = true
      this.props.description = `${targetType.ucfirst()} ${inlineCode(targetId)} not found in ${italic(guild?.name)}`
      return false
    }

    // this.messages.push(
    //   [
    //     `Output:   ${targetMention}`,
    //     ""
    //   ].join("\n")
    // )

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

exports.MentionCommand = MentionCommand
