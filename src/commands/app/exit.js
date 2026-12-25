// @ts-nocheck

// Formatters: userMention
const { userMention } = require('discord.js')
// BotDevCommand
const { BotDevCommand } = require('../../classes/command/botdevcommand.class')
// UptimeCommand
const UptimeCommand = require('../../commands/bot/uptime')
const mentionFuncs = require('../../utils/formatters/mentions')
const clientUnready = require('../../events/clientUnready/exit')  // unreadyEvent

// Multiple messages

/**
 * @class
 * @classdesc App Exit
 * @this {ExitCommand}
 * @extends {BotDevCommand}
 * @public
 */
module.exports = class ExitCommand extends BotDevCommand {
  constructor(client) {
    let comprops = {
      name: "exit",
      category: "app",
      description: "Exit rookbot",
      flags: {
        test: "basic",
        domain: [
          "bot",
          "guild"
        ]
      }
    }
    let props = {
      title: {
        text:   "Exit"
      },
      color: client.profile.colors.bad
    }

    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async execute(client, interaction, coptions={}, independent=false) {
    if (!this?.props?.title) {
      this.props.title = {}
    }
    // If we can defer, do it
    if (
      interaction &&
      typeof interaction.deferReply === "function"
    ) {
      await interaction.deferReply()
    }

    this.props.title.emoji = await client.getEmoji(['vcr','stop'])

    // Log who called Exit
    let usertag = interaction?.user?.tag ?? interaction?.member?.tag ?? interaction?.author?.tag ?? "???"
    this.messages.push(`!!! Bot Exit by: ${usertag} !!!`)
    this.props.description = `Exiting ${mentionFuncs.userMention(client.user.id)}`

    // Call UptimeCommand
    let uptime = await new UptimeCommand(client)
    await uptime.execute(client, interaction)

    // Run unreadyEvent
    await clientUnready(client, interaction)

    // Alert with EXIT action
    this.messages.push(`!!! EXIT`)
    console.log(this.messages.join("\n"))
    // Exit with exit code 1337
    process.exit(1337)
    return true
  }
}
