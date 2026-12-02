// @ts-nocheck

// Canned metadata
const { serverGameName_base64encoded } = require('../../../config.json')
/**
 * Discord Stuff
 *  Command Option Types
 *  inlineCode
 *  italic
 */
const {
  ApplicationCommandOptionType,
  inlineCode,
  italic
} = require('discord.js')
// Base Rook Command
const { RookCommand } = require('../../classes/command/rcommand.class')
const globalFuncs = require('../../utils/primitives/globalFuncs')

/**
 * @class
 * @classdesc App Help
 * @this {HelpCommand}
 * @extends {RookCommand}
 * @public
 */
module.exports = class HelpCommand extends RookCommand {
  constructor(client) {
    const serverGameName = Buffer.from(serverGameName_base64encoded, 'base64').toString('utf-8')

    let comprops = {
      name: "help",
      category: "help",
      description: "Help",
      flags: {
        domain: [
          "bot",
          "guild"
        ]
      },
      options: [
        {
          name: "section-name",
          description: "Section Name",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "Administration", value: "admin" },
            { name: "Application",    value: "app" },
            { name: "BotDo",          value: "botdo" },
            { name: "BotEdit",        value: "botedit" },
            { name: "BotMeta",        value: "botmeta" },
            { name: "Diagnostics",    value: "diagnostic" },
            { name: serverGameName,   value: "doi" },
            { name: "Fun",            value: "fun" },
            { name: "Help",           value: "help" },
            { name: "Information",    value: "info" },
            { name: "Guild",          value: "guild" },
            { name: "Miscellaneous",  value: "misc" },
            { name: "Moderation",     value: "mod" },
            { name: "Randomizers",    value: "rando" },
            { name: "Unsorted",       value: "undefined" }
          ]
        },
        {
          name: "command-name",
          description: "Command Name",
          type: ApplicationCommandOptionType.String
        }
      ],
      platforms: ["discord", "stoat"],
      testOptions: [
        {},
        { "section-name": "app" },
        { "command-name": "diceroll" },
        { "section-name": "moo", "assert": false },
        { "command-name": "moo", "assert": false }
      ],
      testIndependent: true
    }
    let props = {
      title: { text: "Help" }
    }
    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions) {
    this.props.title.emoji = await client.getEmoji(['actions','help'])

    // Load Help file
    let helpJSON = require('../../res/app/manifests/help/help.json')
    let command = coptions["command-name"] ?? null  // Get Command Name
    let section = coptions["section-name"] ?? null  // Get Section Name
    let showJSON = {} // Bucket for data to show

    this.props.description = await client.getEmoji(['types','null'])

    // If we've called for a command
    if(command) {
      // Cycle through sections
      for(let [sectionName, sectionCmds] of Object.entries(helpJSON)) {
        // If the command is here
        if(command in sectionCmds) {
          // Set that to the data to show
          let thisJSON = {}
          thisJSON[sectionName] = {}
          thisJSON[sectionName][command] = sectionCmds[command]
          showJSON = thisJSON
        }
      }
    } else if(section) {
      // Else, if we've called for a section
      // Set that to the data to show
      let thisJSON = {}
      thisJSON[section] = helpJSON[section]
      showJSON = thisJSON
    } else {
      // Else, show it all
      // NOT FOR STOAT ZOMG
      if (!globalFuncs.isStoat(client)) {
        showJSON = {...helpJSON}
      }
    }

    // Cycle through sections
    for(let [sectionName, sectionCmds] of Object.entries(showJSON)) {
      // Cycle through commands
      if(sectionCmds) {
        for(let [cmdName, cmd] of Object.entries(sectionCmds)) {
          let fields = []
          fields.push(
            [
              // Command Name
              {
                name: "Name",
                value: cmd?.name ? inlineCode(cmd.name) : "??"
              },
              // Command Category
              {
                name: "Category",
                value: cmd?.category ? inlineCode(cmd.category) : "??"
              }
            ]
          )

          // If we've got a Parent Command, note it
          if (cmd?.parent) {
            fields[0].push(
              {
                name: "Parent",
                value: inlineCode(cmd.parent)
              }
            )
          }

          fields.push(
            [
              // Command Description
              {
                name: "Description",
                value: cmd?.description ?? "??"
              }
            ]
          )

          fields.push(
            [
              // If we've set the Command Access, note it
              {
                name: "Access",
                value: cmd?.access
              },
              // Get parent Class name
              {
                name: "Class",
                value: cmd?.parentClassName ? inlineCode(cmd.parentClassName) : ""
              }
            ]
          )

          // If the command has options, list them
          if(cmd?.options && cmd.options.length > 0) {
            // Cycle through options
            for(let [optionID, option] of Object.entries(cmd.options)) {
              // If we've got an option and it's got a name
              if (option && option?.name) {
                // Set the name
                let optionName = "Option: " + inlineCode(option.name)
                if (option?.required && option.required) {
                  optionName += ` - ` + italic("required")
                }
                // Add the name & description
                fields.push(
                  [
                    {
                      name: optionName,
                      value: option.description ?? (await client.getEmoji(['types','null']))
                    }
                  ]
                )
              }
            }
          }

          // Set title to include Section Name & Command Name
          let props = {
            title: { text: `Help - ${sectionName} - ${cmdName}` },
            description: await client.getEmoji(['types','null']),
            fields: fields,
            playerTypes: { user: "bot", target: "bot" }
          }

          // Push this page
          this.pages.push(props)
        }
      }
    }

    return this.pages.length > 0 && !this.error
  }
}
