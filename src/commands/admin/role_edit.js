// @ts-nocheck

// Command Option Types
/**
 * Discord Stuff
 *  Command Option Types
 *  Formatters
 *   codeBlock
 */
const { 
  ApplicationCommandOptionType,
  codeBlock,
  inlineCode
} = require('discord.js')
// Admin Command
const { AdminCommand } = require('../../classes/command/admincommand.class')
const mentionFuncs = require('../../utils/formatters/mentions')

module.exports = class RoleEditCommand extends AdminCommand {
  constructor(client) {
    let comprops = {
      name: "role_edit",
      category: "admin",
      description: "Edit a Role",
      flags: {
        domain: [
          "guild"
        ]
      },
      options: [
        {
          name: "role",
          description: "Selected Role (Role)",
          type: ApplicationCommandOptionType.Role,
          required: true
        },
        {
          name: "role-name",
          description: "New Role Name",
          type: ApplicationCommandOptionType.String
        },
        {
          name: "color",
          description: "New Color (HTML hex code)",
          type: ApplicationCommandOptionType.String
        },
        {
          name: "delete",
          description: "Delete",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "No",   value: "no" },
            { name: "Yes",  value: "Yes" }
          ]
        }
      ],
      playerTypes: {
        user:   "bot",
        target: "target"
      },
      testOptions: [
      ]
    }
    let props = {
      title: {
        text: "Role Edit"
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
    let deleteMode = coptions?.delete == "Yes"
    let targetInput = coptions?.role ?? null
    // FIXME: Handle error
    if (!targetInput) { return }
    // Get Target ID
    let targetId = targetInput.replace(/[<#@&!>]/g, '')  // Remove <@>, <@!>, and >

    this.props.description = []
    this.props.fields = []

    let interactionGuild = await this.getGuild(client, interaction)

    let role = null
    if (interactionGuild) {
      role = await this.getCache(client, interactionGuild, "roles", targetId)
      this.props.fields.push(
        [
          {
            name: "Guild",
            value: mentionFuncs.guildMention(interactionGuild.name, interactionGuild.id, { showID: true })
          }
        ]
      )
    }

    let modes = []
    if (deleteMode)             { modes = ["delete"] }
    if (coptions["role-name"])  { modes.push("rename") }
    if (coptions["color"])      { modes.push("color") }

    if (role) {
      for (let mode of modes) {
        this.props.fields.push(
          [
            {
              name: "Role Mention",
              value: mentionFuncs.roleMention(role.id, { showID: true })
            }
          ]
        )
        if (mode == "delete") {
          if (role.deletable) {
            await role.delete()
          }
        } else if (mode == "color") {
          let oldColor = ""
          let newColors = coptions["color"]
          oldColor = role?.colors
          if (oldColor) {
            oldColor = Object.values(oldColor)
              .filter(v => v)
              .map(v => ("#" + v.toString(16).toUpperCase()))
              .join(", ")
          }
          if (newColors) {
            newColors = newColors.split(",")
            if (typeof newColors != "object") {
              newColors = [ newColors ]
            }
            let tempColors = []
            for (let newColor of newColors) {
              // Get hex color input
              const hexInput = newColor.trim().replace('#', '').toUpperCase()
              // Validate hex string
              const hexRegex = /^[0-9A-F]{6}$/
              if (!hexRegex.test(hexInput)) {
                this.error = true
                this.props.description = "Invalid hex color code. Please provide a valid 6-character hexadecimal string (e.g., #FF5733 or FF5733)."
                return !this.error
              }
              if (!newColor.startsWith("#")) {
                newColor = '#' + newColor
              }
              tempColors.push(newColor.toUpperCase())
            }
            newColors = tempColors.join(", ")
          }
          this.messages.push(
            (await client.getEmoji(['types','role'])) +
            JSON.stringify(
              {
                guild: interactionGuild.name,
                role: role.name,
                oldColor,
                newColors,
                action: mode
              }
            )
          )
          if (oldColor != newColors) {
            let tempColors = newColors.split(",")
            if (typeof tempColors != "object") {
              tempColors = [ tempColors ]
            }
            if (tempColors[0]) {
              newColors = {}
              newColors.primaryColor = tempColors[0].trim()
              this.props.color = newColors.primaryColor
            }
            if (tempColors[1]) {
              newColors.secondaryColor = tempColors[1].trim()
            }
            if (tempColors[2]) {
              newColors.tertiaryColor = tempColors[2].trim()
            }
            await role.edit(
              {
                colors: newColors
              }
            )
            this.props.fields.push(
              [
                { name: "Old Color", value: codeBlock(oldColor) },
                {
                  name: "New Color",
                  value: codeBlock(Object.values(newColors).join(", "))
                }
              ]
            )
          }
        } else if (mode == "rename") {
          let oldName = ""
          let newName = coptions["role-name"]
          oldName = role.name
          if (oldName != newName) {
            await role.edit(
              {
                name: newName
              }
            )
            this.props.fields.push(
              [
                { name: "Old Name", value: inlineCode(oldName) },
                { name: "New Name", value: inlineCode(newName) }
              ]
            )
          } else {
            this.error = true
            this.props.description.push("No changes found!")
          }
        }
        // Role Emoji
        // Guild
        if (role?.icon) {
          this.props.entities.target.avatar = await role.iconURL( { size: 128 } )
        } else {
          this.props.playerTypes.target = "guild"
        }
      }
    }
  }
}
