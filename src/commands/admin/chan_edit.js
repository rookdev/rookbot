// @ts-nocheck

// Command Option Types
/**
 * Discord Stuff
 *  Command Option Types
 *  Formatters
 *   codeBlock
 */
const { ApplicationCommandOptionType, inlineCode } = require('discord.js')
// Admin Command
const { AdminCommand } = require('../../classes/command/admincommand.class')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const stringFuncs = require('../../utils/primitives/stringFuncs')

module.exports = class ChannelEditCommand extends AdminCommand {
  constructor(client) {
    let comprops = {
      name: "chan_edit",
      category: "admin",
      description: "Edit a Channel",
      flags: {
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "channel",
          description: "Selected Channel (Channel)",
          type: ApplicationCommandOptionType.Channel,
          required: true
        },
        {
          name: "mode",
          description: "Mode",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "Sync",         value: "sync" },
            { name: "Sort",         value: "sort" },
            { name: "Toggle NSFW",  value: "nsfw" },
            { name: "Delete",       value: "delete" }
          ]
        },
        {
          name: "channel-name",
          description: "New Channel Name",
          type: ApplicationCommandOptionType.String
        },
        {
          name: "channel-topic",
          description: "New Channel Topic",
          type: ApplicationCommandOptionType.String
        },
        {
          name: "parent",
          description: "Parent Channel (Channel)",
          type: ApplicationCommandOptionType.Channel
        }
      ],
      playerTypes: {
        user:   "caller",
        target: "guild"
      },
      testOptions: [
      ]
    }
    let props = {
      title: {
        text: "Channel Edit"
      }
    }

    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions) {
    let modes = []

    let targetInput = coptions?.channel ?? null
    // FIXME: Handle error
    if (!targetInput) { return }

    this.props.description = []

    if (!targetInput) {
      this.error = true
      this.props.description.push("No Target Channel Received!")
      return false
    }

    // Get Target ID
    let targetId = targetInput.replace(/[<#@&!>]/g, '')  // Remove <@>, <@!>, and >

    let interactionGuild = await this.getGuild(client, interaction)

    let channel = null
    if (interactionGuild) {
      channel = await this.getChannel(client, interaction, targetId)
    }

    this.props.fields = []
    this.props.fields.push(
      [
        {
          name: "Guild",
          value: mentionFuncs.guildMention(interactionGuild.name, interactionGuild.id, { showID: true })
        }
      ]
    )

    let inputMode = coptions?.mode

    if (inputMode) {
      modes.push(inputMode)
    }
    if (coptions["channel-name"])   { modes.push("rename") }
    if (coptions["channel-topic"])  { modes.push("topic") }
    if (coptions?.parent)           { modes.push("move") }
    if (coptions?.position)         { modes.push("position") }

    if (channel) {
      for (let mode of modes) {
        this.props.fields.push(
          [
            { name: "Channel Mention", value: mentionFuncs.channelMention(targetId, {showID: true} ) }
          ]
        )
        if (mode == "delete") {
          this.props.description.push(`#${channel.name}`)
          let children = await channel?.children?.cache
          if (children) {
            this.props.description.push("---")
            for (let [cID, child] of children) {
              this.props.description.push(`#${child.name}`)
              if (child.deletable) {
                await child.delete()
              }
            }
          }
          if (channel.deletable) {
            await channel.delete()
          }
        } else if (mode == "move") {
          let parentInput = coptions?.parent ?? null
          // FIXME: Handle error
          if (!parentInput) { return }
          // Get Parent ID
          let parentId = parentInput?.replace(/[<#@&!>]/g, '')  // Remove <@>, <@!>, and >
          let parentChannel = await this.getChannel(client, interaction, parentId)
          let position = coptions?.position
          if (parentId && parentChannel) {
            let oldParentId = channel.parentId
            await channel.setParent(parentChannel)
            this.props.fields.push(
              [
                { name: "Old Parent", value: oldParentId ? mentionFuncs.channelMention(oldParentId, { showID: true }) : "*None*" },
                { name: "New Parent", value: mentionFuncs.channelMention(parentId, { showID: true }) }
              ]
            )
          } else if (position) {
            let oldPosition = channel.position
            let oldRawPosition = channel.rawPosition
            await channel.setPosition(position)
            this.props.fields.push(
              [
                { name: "Old Position",     value: inlineCode(oldPosition) },
                { name: "Old Raw Position", value: inlineCode(oldRawPosition) }
              ],
              [
                { name: "New Position", value: inlineCode(position) }
              ]
            )
          }
        } else if (["nsfw","position","rename","topic"].includes(mode)) {
          let oldSet = ""
          let newSet = ""
          let setType = ((mode == "rename") ? "name" : mode)
  
          console.log(setType)

          if (setType == "name") {
            oldSet = channel.name
            newSet = coptions["channel-name"]
  
            if (oldSet != newSet) {
              await channel.setName(newSet)
            }
          } else if (setType == "nsfw") {
            oldSet = channel.nsfw
            newSet = !channel.nsfw
            setType = "NSFW"
  
            if (oldSet != newSet) {
              await channel.setNSFW(newSet)
            }
          // } else if (setType == "position") {
          //   oldSet = channel?.position ?? channel?.rawPosition ?? null
          //   newSet = coptions?.position

          //   if (oldSet != newSet) {
          //     await channel.setPosition(newSet)
          //   }
          } else if (setType == "topic") {
            oldSet = channel.topic
            newSet = coptions["channel-topic"] ?? channel.topic
  
            if (newSet == "<NONE>") {
              newSet = ""
            }
  
            if (oldSet != newSet) {
              await channel.setTopic(newSet)
            }
          }
  
          if (oldSet != newSet) {
            this.props.fields.push(
              [
                {
                  name: "Old " + setType.ucfirst(),
                  value: inlineCode(oldSet)
                },
                {
                  name: "New " + setType.ucfirst(),
                  value: (newSet != "")
                    ? inlineCode(newSet)
                    : "*No Text*"
                }
              ]
            )
          } else {
            this.props.description = []
            this.props.description.push("No changes received!")
          }
        } else if (mode == "sort") {
          let children = await channel?.children?.cache
          let channels = []
          if (children) {
            for (let [cID, child] of children) {
              if (!channels[child.name]) {
                channels[child.name] = []
              }
              channels[child.name][cID] = child
            }
            this.props.description = []
            this.props.description.push("**Children**")
            let position = 0
            for (let channelName of Object.keys(channels).toSorted()) {
              for (let childId of Object.keys(channels[channelName]).toSorted()) {
                let child = channels[channelName][childId]
                await child.setPosition(position++)
                this.props.description.push(
                  inlineCode(child.position.toString().padStart(2)) +
                  mentionFuncs.channelMention(childId)
                )
              }
            }
          } else {
            this.error = true
            this.props.description.push(`${mentionFuncs.channelMention(channel.id)} has no children to sort!`)
            continue
          }
        } else if (mode == "sync") {
          this.props.description.push("---")
          if (!channel?.parent) {
            this.error = true
            this.props.description.push(`${mentionFuncs.channelMention(channel.id)} has no parent to sync to!`)
            continue
          }
          if (!channel.permissionsLocked) {
            await channel.lockPermissions()
            this.props.description.push(`${mentionFuncs.channelMention(channel.id)} synced to ${mentionFuncs.channelMention(channel.parent.id)}`)
          } else {
            this.props.description.push(`${mentionFuncs.channelMention(channel.id)} already synced to ${mentionFuncs.channelMention(channel.parent.id)}`)
          }
        }
      }
    }
  }
}
