// @ts-nocheck

/**
 * Discord Stuff
 *  Command Option Types,
 *  Message Flags
 *  Permission Flags
 *  Formatters
 *   bold
 */
const {
  ApplicationCommandOptionType,
  MessageFlags,
  PermissionFlagsBits,
  bold
} = require('discord.js')
const { RookMessage } = require('../../classes/objects/rmessage.class')
// ModCommand
const { ModCommand } = require('../../classes/command/modcommand.class')
// Base Rook Embed
const { RookEmbed } = require('../../classes/embed/rembed.class')

module.exports = class LockdownCommand extends ModCommand {
  constructor(client) {
    let comprops = {
      name: "lockdown",
      category: "mod",
      description: "Locks or unlocks all channels for the @everyone role.",
      flags: {
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "action",
          description: "Specify whether to lock or unlock all channels.",
          type: ApplicationCommandOptionType.String,
          required: true,
          choices: [
            { name: "Lock",   value: "lock" },
            { name: "Unlock", value: "unlock" }
          ]
        },
        {
          name: "confirm",
          description: "Boolean to confirm the action and avoid accidental execution.",
          type: ApplicationCommandOptionType.String,
          required: true,
          choices: [
            { name: "False",  value: "false" },
            { name: "True",   value: "true" }
          ]
        }
      ],
      permissions: [ PermissionFlagsBits.ManageChannels ]
    }
    let props = {}

    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions) {
    // Get Guild ID
    const guildID = interaction.guild.id

    const action = coptions['action']   // Un/Lock
    const confirm = coptions['confirm'] // Confirm
    // Filter Channels based on Text/Voice
    const channels = interaction.guild.channels.cache.filter(
      ch=>ch.isTextBased() || ch.isVoiceBased()
    )

    // Bail if True not sent for Confirm
    if (!["true"].includes(confirm)) {
      this.error = true
      this.props.description = "Command not confirmed. Please confirm to proceed."
      this.ephemeral = true
      return !this.error
    }

    // Bail if something other than Un/Lock selected
    //  Technically, new SlashCommand interface validates this
    if (!["lock", "unlock"].includes(action)) {
      this.error = true
      this.props.description = "Invalid action. Please use `lock` or `unlock`."
      this.ephemeral = true
      return !this.error
    }

    // Post FollowUp YouPost
    let followUp = (this.DEV ? "DEV: " : "") + `Starting to ${action} all channels. This may take a moment...`
    let intOptions = {
      content: followUp,
      flags: MessageFlags.Ephemeral
    }
    await interaction.followUp(intOptions)

    let processedCount = 0
    let processedChannels = []
    if(!this.DEV) {
      // If Production,
      //  Edit the channels
      const channelPromises = channels.map(channel =>
        channel.permissionOverwrites
          .edit(
            interaction.guild.roles.everyone, {
              SendMessages: action === 'lock' ? false : null,
            }
          )
          .then(() => {
            processedCount++
            processedChannels.push(channel.id) // Log successful channel IDs
          })
          .catch(
            error => this.messages.push(`Failed for ${channel.id}: ${error.message}`)
          )
      )

      await Promise.allSettled(channelPromises)

      // Log the action in the logs channel (private)
      const logs = await this.getChannel(client, interaction, [ "logging-lockdown", "logging" ])
      if (logs) {
        const capitalizedAction = action.charAt(0).toUpperCase() + action.slice(1)
        let logProps = {
          color: action === 'lock' ? this.profile.colors.bad : this.profile.colors.good,
          title: {
            text: `[Log] Lockdown \(${capitalizedAction}\)`,
            emoji: "🔒🔒"
          },
          fields: [
            [
              {
                name: `Public Channels ${action}ed`,
                value:
                  processedChannels.length > 0
                    ? processedChannels.map(id=>mentionFuncs.channelMention(id)).join('\n')
                    : 'No channels were processed.',
              }
            ],
            [
              {
                name: `Action Performed By`,
                value: mentionFuncs.userMention(interaction.user.id, { showID: true })
              }
            ]
          ]
        }
        let logPost = await new RookMessage(
          client,
          interaction,
          {
            channelName: logs.id,
            pages: [ logProps ]
          }
        )
        await logPost.execute()
      }
    } else {
      this.messages.push("Logs channel not found.")
    }

    this.props.description = (this.DEV ? "DEV: " : "") + `All channels have been ${bold(action + 'ed')} successfully! (${processedCount}/${channels.size} processed)`
    this.ephemeral = true

    return true
  }
}
