// @ts-nocheck

// Command Option Types
const { ApplicationCommandOptionType, bold, italic, codeBlock } = require('discord.js')
// AdminCommand
const { AdminCommand } = require('../../classes/command/admincommand.class')
const getLocalCommands = require('../../utils/client/getLocalCommands')
const mentionFuncs = require('../../utils/formatters/mentions')
const stringFuncs = require('../../utils/primitives/stringFuncs')
const getters = require('../../utils/guild/getters')

module.exports = class DeleteCommandCommand extends AdminCommand {
  constructor(client) {
    let comprops = {
      name: "delcommand",
      category: "admin",
      description: "Delete a Command",
      flags: {
        domain: [
          "bot",
          "guild"
        ]
      },
      options: [
        {
          name: "command-name",
          description: "Command Name",
          type: ApplicationCommandOptionType.String,
          required: true
        },
        {
          name: "scope",
          description: "Scope?",
          type: ApplicationCommandOptionType.String,
          required: true,
          choices: [
            { name: "Development", value: "development" },
            { name: "Production", value: "production" }
          ]
        }
      ],
      playerTypes: {
        user:   "caller",
        target: "guild"
      }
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
    let cmdName = coptions["command-name"] ?? null
    
    // const localCommands = await getLocalCommands(client)
    const localCommands = client.commands
    
    let isDevelopment = !coptions["scope"].startsWith('prod')
    let commandsManager = null

    this.props.title = {
      text: "Delete Command",
      emoji: await client.getEmoji('actions.delete')
    }
    this.props.description = []
    this.props.fields = []

    if (isDevelopment) {
      const interactionGuild  = await this.getGuild(client, interaction)
      const testGuildID       = interactionGuild?.id ?? process.env.GUILD_ID
      const testGuild         = await getters.getCachedGuild(client, testGuildID)
      if (!testGuild) {
        this.error = true
        this.messages.push(`${await client.getEmoji(['results','fail'])} Test guild not found: ${testGuildID}`)
        return !this.error
      }
      this.messages.push(`${await client.getEmoji(['environments','devText'])} Managing development mode. Loading Guild Commands of: ${mentionFuncs.guildMention(testGuild.name, testGuildID, { showID: true, textOnly: true, oneLine: true })}`)
      this.props.fields.push(
        [
          {
            name: "Environment",
            value: (await client.getEmoji('environments.dev')) + " Development"
          }
        ]
      )
      commandsManager = testGuild.commands
    } else {
      this.messages.push(`${await client.getEmoji(['environments','prodText'])} Managing production mode. Loading Global Commands.`)
      this.props.fields.push(
        [
          {
            name: "Environment",
            value: (await client.getEmoji('environments.prod')) + " Production"
          }
        ]
      )
      commandsManager = client.application.commands
    }

    const applicationCommands = await commandsManager.fetch()

    let cmdNames = [cmdName]

    if (cmdName == "<ALL>") {
      cmdNames = applicationCommands.map(cmd => cmd.name)
    }

    let processed = {
      deleted:  [],
      failed:   [],
      missing:  []
    }

    for (cmdName of cmdNames) {
      const existingCommand = applicationCommands.find(
        cmd => cmd.name === cmdName
      )
  
      if (existingCommand) {
        this.messages.push(`${await client.getEmoji(['actions','delete'])} Deleting: "${existingCommand.name}"`)
        let deleted = false
        try {
          await commandsManager.delete(existingCommand.id)
          deleted = true
        } catch (error) {
          deleted = false
          this.error = true
          this.messages.push(`${await client.getEmoji(['results','fail'])} Failed to delete: "${existingCommand.name}":`, error.message)
          failed.push(cmdName)
        }
        if (deleted) {
          processed.deleted.push(cmdName)
        }
      } else {
        this.messages.push(`${await client.getEmoji(['responses','no'])} Command not found: "${cmdName}"`)
        processed.missing.push(cmdName)
      }

      for (let status of ["deleted","failed","missing"]) {
        if (processed[status].length == 1) {
          this.props.fields.push(
            [
              {
                name: status.ucfirst(),
                value: codeBlock(processed[status])
              }
            ]
          )
        } else if (processed[status].length > 0) {
          this.props.description.push(bold(status.ucfirst()))
          this.props.description.push(codeBlock(processed[status].join("\n")))
        } else if (status == "deleted") {
          this.props.description.push(bold(status.ucfirst()))
          this.props.description.push(italic(`No commands ${status}`))
        }
      }

      console.log(this.messages.join("\n"))
      this.messages = []
    }

    return !this.error
  }
}
