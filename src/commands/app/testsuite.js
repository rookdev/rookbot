// @ts-nocheck

// Command Option Types
const { ApplicationCommandOptionType } = require('discord.js')
// BotDevCommand
const { BotDevCommand } = require('../../classes/command/botdevcommand.class')
// Get Local Commands
const getLocalCommands = require('../../utils/client/getLocalCommands')

module.exports = class TestSuiteCommand extends BotDevCommand {
  constructor(client) {
    let comprops = {
      name: "testsuite",
      category: "app",
      description: "Runs a test suite for a command",
      flags: {
        user:     "unapplicable",
        target:   "unapplicable",
        mention:  "unapplicable",
        bot:      "unapplicable",
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "command-name",
          description: "The name of the command to test.",
          type: ApplicationCommandOptionType.String,
          required: true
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

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions={}) {
    this.messages.push(`/${this.name}: TestSuite Action`)

    // Get Local Commands
    // const localCommands = await getLocalCommands(client)
    const localCommands = client.commands
    // Get requested Command Name
    let commandName = coptions["command-name"]

    try {
      // Find the command
      const commandObject = localCommands.find(
        cmd => cmd.name === commandName
      )

      // Return if couldn't find it
      if (!commandObject) {
        this.messages.push(`Couldn't find /${commandName}`)
        this.error = true
        this.props.description = `Couldn't find /${commandName}`
        return !this.error
      }

      // If UserPermissions
      if (commandObject.userPermissions?.length) {
        for (const permission of commandObject.userPermissions) {
          // If we're missing one, abort
          // @ts-ignore
          if (!interaction?.member?.permissions.has(permission)) {
            this.messages.push(`/${commandName} attempted without proper user perms`)
            let intOptions = {
              content: `${await client.getEmoji(['types','user'])} User is missing permissions.`,
              flags: MessageFlags.Ephemeral
            }
            await interaction?.reply(intOptions)
            this.error = true
            return !this.error
          }
        }
      }

      // If BotPermissions
      if (commandObject.botPermissions?.length) {
        for (const permission of commandObject.botPermissions) {
          const bot = interaction?.guild?.members.me
          if (bot) {
            // If we're missing one, abort
            if (!bot.permissions.has(permission)) {
              this.messages.push(`/${commandName} attempted without proper bot perms`)
              let intOptions = {
                content: `${await client.getEmoji(['types','bot'])} Bot is missing permissions.`,
                flags: MessageFlags.Ephemeral
              }
              await interaction?.reply(intOptions)
              this.error = true
              return !this.error
            }
          }
        }
      }

      // Run the test function
      this.messages.push(`/${this.name}/${commandObject.name}`)
      await commandObject.test(client, interaction)
    } catch (error) {
      this.messages.push(`There was an error running this command: ${error.stack}`)
    }
    this.null = true

    return true
  }
}
