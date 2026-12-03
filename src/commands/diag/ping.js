// @ts-nocheck

// Base Rook Command
const { RookCommand } = require('../../classes/command/rcommand.class')
const globalFuncs = require('../../utils/primitives/globalFuncs')

module.exports = class PingCommand extends RookCommand {
  constructor(client) {
    let comprops = {
      name: "ping",
      category: "diagnostic",
      description: "Pong!",
      flags: {
        test: "basic",
        domain: [
          "bot",
          "guild"
        ]
      }
    }
    let props = {
      title: { text: "Pong!" }
    }
    super(
      client,
      {...comprops},
      {...props}
    )
  }

  // declare props: import('../../types/embed').EmbedProps

  async action(client, interaction, coptions={}) {
    // this.messages.push(`/${this.name}: Ping Action`)
    this.props.title.emoji = await client.getEmoji(['actions','pong'])

    // Set EmbedPlayerTypes to Discord|Caller
    this.props.playerTypes = {
      user: client.platform,
      target: "bot"
    }

    this.props.image = {
      image: "https://c.tenor.com/LqNPvLVdzHoAAAAd/tenor.gif"
    }

    // Get Reply object
    const reply = await interaction?.fetchReply()
    // Find difference in time
    const ping = (reply?.createdTimestamp ?? 0) - (interaction?.createdTimestamp ?? 0)
    const wsPing = client?.ping ?? client?.ws?.ping ?? "??"

    this.props.fields = [
      [
        // Client Ping
        {
          name: "Client",
          value: `${ping}ms`
        },
        // Websocket Ping
        {
          name: "Websocket",
          value: `${wsPing}ms`
        }
      ]
    ]

    return !this.error
  }
}
