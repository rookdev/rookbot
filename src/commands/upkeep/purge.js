// @ts-nocheck

// Command Option Types, Permission Flags, Formatters: inlineCode
const { ApplicationCommandOptionType, ChannelType, Collection, PermissionFlagsBits, inlineCode } = require('discord.js')
const { RookMessage } = require('../../classes/objects/rmessage.class')
// ModCommand
const { ModCommand } = require('../../classes/command/modcommand.class')
// Base Rook Embed
const { RookEmbed } = require('../../classes/embed/rembed.class')
const fileFuncs = require('../../utils/fs/fileFuncs')
const moment = require('moment')
const fs = require('fs')                        // Filesystem manipulation

module.exports = class PurgeCommand extends ModCommand {
  constructor(client) {
    let comprops = {
      name: "purge",
      category: "mod",
      description: "Purge Messages",
      flags: {
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "amount",
          description: "The number of messages to delete (1 - 100)",
          type: ApplicationCommandOptionType.Integer,
          minValue: 1,
          maxValue: 100,
          required: true
        },
        {
          name: "channel",
          description: "Channel to purge messages from.",
          type: ApplicationCommandOptionType.Channel
        }
      ],
      aliases: [
        {
          name: "clear",
          description: "Purge 100 messages",
          options: { amount: 100 }
        }
      ],
      permissions: [ PermissionFlagsBits.ManageMessages ]
    }
    let props = {}

    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions={}) {
    // Get Amount
    const messagesToDelete = coptions?.amount ?? 100
    // Get Channel
    let channel = null

    // Sent Channel
    if ((!channel) && (coptions?.channel)) {
      channel = coptions.channel
      if (!channel?.id) {
        channel = await this.getChannel(client, interaction, channel)
      }
    }

    // Calculate channel
    if (!channel) {
      channel = await this.getChannel(client, interaction)
    }

    if (!channel) {
      this.error = true
      this.props.description = `Invalid Channel`
      return !this.error
    }

    let props = {
      public: {},
      mod:    {},
      log:    {}
    }

    // Amount between 1 & 100
    //  Technically, new SlashCommand interface validates this
    if (messagesToDelete < 1 || messagesToDelete > 100) {
      props.mod.error = true
      props.mod.ephemeral = true
      props.mod.description = `Please specify a number between 1 and 100 '${messagesToDelete}'.`
      this.props = props.mod
      return !props.mod.error
    }

    let success = false         // Success?
    let deletedMessages = null  // Deleted Messages

    try {
      // Try to delete the messages
      // DM Channel
      if ((channel.type == ChannelType.DM) || (channel?.recipientIds)) {
        let messages = await channel.messages.fetch()
        // for (let [messageId, message] of messages) {
        //   console.log(`Found: ` +
        //     JSON.stringify(
        //       {
        //         id: messageId,
        //         author: message.author.tag,
        //         commandName: interaction?.commandName
        //       }
        //     )
        //   )
        // }
        let maxMessages = Math.min(messages.size, messagesToDelete)
        deletedMessages = new Collection()
        for (let [messageId, message] of messages) {
          if (deletedMessages.size <= maxMessages) {
            if (message.deletable) {
              deletedMessages.set(messageId, await message.delete())
              console.log(`Deleted: ` +
                JSON.stringify(
                  {
                    id: message.id,
                    author: message.author.tag,
                    commandName: message?.interaction?.commandName
                  }
                )
              )
            }
          }
        }
        success = true
      } else {
        // Guild Channel
        deletedMessages = await channel.bulkDelete(
          messagesToDelete,
          true
        )
        success = true
      }
    } catch (error) {
      // Something failed
      success = false
      this.error = true
      this.ephemeral = true
      this.props.description = "I couldn't delete those messages. Make sure they're not older than 14 days."
      return !this.error
    }

    // We succeeded
    if (success) {
      props.public = {
        color: this.profile.colors.success,
        title: {
          emoji: await client.getEmoji(['responses','good']),
          text: "[ModPost] Success!"
        },
        description: [
          `Successfully purged ${deletedMessages.size} messages in ${channel}`
        ]
      }
      let modPost = await new RookMessage(
        client,
        interaction,
        {
          channelName: channel?.id,
          pages: [ props.public ]
        }
      )
      await modPost.execute()
      this.null = true
      this.messages.push(`/${this.name}: ModPost`)
    }

    // Log the event
    if (success && (!this.DEV || true)) {
      const logsChannel = await this.getChannel(client, interaction, "logging")
      if (logsChannel) {
        props.log = {
          title: {
            text: "[Log] Messages Purged",
            emoji: await client.getEmoji('actions','purge')
          },
          fields: [
            [
              { name: "Channel",    value: [`${channel}`, `${inlineCode(channel?.id)}`] },
              { name: "Purged By",  value: [interaction.user, `${inlineCode(interaction.user.id)}`]},
              { name: "Amount",     value: deletedMessages.size }
            ]
          ]
        }
        if (logsChannel.type != ChannelType.DM) {
          let logPost = await new RookMessage(
            client,
            interaction,
            {
              channelName: logsChannel.id,
              pages: [ props.log ]
            }
          )
          await logPost.execute(true)
          this.messages.push(`/${this.name}: LogPost`)
        }
      }
    }

    // Log to file
    let now = new moment.utc()
    const logFilePath = fileFuncs.getAPath(
      [
        "src",
        "botlogs"
      ],
      `${this.DEV ? 'DEV' : ''}purgedMessages.log`
    )
    let logEntry = [
      `[${now.toISOString()}]`,
      `Actor:   ${interaction.user.tag} (ID: ${interaction.user.id})`,
      `Action:  Purging ${messagesToDelete} messages`
    ]
    let interactionGuild = await this.getGuild(client, interaction)
    if (interactionGuild) {
      logEntry.push(
        `Guild:   ${interactionGuild.name} (ID: ${interactionGuild.id})`
      )
    }
    if (channel) {
      logEntry.push(
        `Channel: #${channel?.name} (ID: ${channel?.id})`
      )
    }
    logEntry.push(
      `Amount:  ${deletedMessages.size}`
    )
    logEntry.push(
      '--------------------------------'
    )

    fs.appendFileSync(logFilePath, logEntry.join("\n") + "\n", "utf8")
    this.messages.push(`/${this.name}: LogFile`)

    // If error, report error to Mod
    if (!success) {
      // Reply to Mod if error for ACTION
      this.ephemeral = true
      let msg = `There was an error when Purging`
      this.messages.push(msg)
      props.mod.title = { text: "[YouPost]" }
      props.mod.error = true
      props.mod.ephemeral = true
      props.mod.description = `I couldn't Purge the messages.`
      let youPost = await new RookMessage(
        client,
        interaction,
        {
          channelName: interaction?.channel?.id,
          pages: [ props.mod ]
        }
      )
      await youPost.execute()
      this.null = true
    }

    return success
  }
}
