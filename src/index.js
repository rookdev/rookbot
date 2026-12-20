// @ts-nocheck
// Set up env vars
// require('@dotenvx/dotenvx').config()

let DO_FLUXER   = true
let DO_DISCORD  = true
let DO_STOAT    = true

DO_FLUXER   = false
// DO_DISCORD  = false
DO_STOAT    = false

const { REST } = require('@discordjs/rest')
const { WebSocketManager } = require('@discordjs/ws')

// Get Intents bitfields, Partials
const {
  GatewayIntentBits,
  IntentsBitField,
  Partials,
  GatewayDispatchEvents
} = require('discord.js')
// Get RookClient
const { RookClient } = require('./classes/objects/rclient.class')
// const { RookFClient } = require('./classes/objects/rfclient.class')
const { RookSClient } = require('./classes/objects/rsclient.class')
// Event Handler
const eventHandler = require('./handlers/eventHandler')
const { program } = require('commander')    // Commander for CLI management
const AsciiTable = require('ascii-table')   // Pretty-print in console
const PACKAGE = require("../package.json")  // Node Package data
const getters = require('./utils/guild/getters')
const emojis = require('./dbs/emojis.json') // Global Emojis

async function callCommands(client, commandNames) {
  if (!typeof commandNames === "object") {
    commandNames = [commandNames]
  }

  // Get local commands
  // const getLocalCommands = require('./utils/client/getLocalCommands')
  // const localCommands = await getLocalCommands(client)
  let localCommands = client.commands

  for(let commandName of commandNames) {
    if (!Array.isArray(localCommands)) {
      localCommands = Object.values(localCommands)
    }
    const commandObject = localCommands.find(
      c => c.name === commandName
    )
    if (commandObject) {
      // Execute Command
      await commandObject.execute(
        // Pass RookClient object
        client,
        // Fake an Interaction object
        {
          client: client,
          member: { user: { tag: "gitrook" } },
          user: {
            name: "gitrook",
            avatarURL: () => { return "https://cdn.discordapp.com/avatars/1313777189187223603/4bc7c1dc2b41b0bd7f77945bcc55feef.webp?size=128" },
            username: "gitrook"
          },
          reply: async (props) => {
            let channelIDs = require(`./dbs/${process.env.GUILD_ID}/channels.json`)
            let channelID = channelIDs["bot-salutations"]
            if (client.guild) {
              let channel = await getters.getCachedChannel(client, client.guild, channelID)
              if (channel) {
                // @ts-ignore
                await channel?.send(props)
              }
            }
          },
          editReply: async (props) => {
            let channelIDs = require(`./dbs/${process.env.GUILD_ID}/channels.json`)
            let channelID = channelIDs["bot-salutations"]
            if (client.guild) {
              let channel = await getters.getCachedChannel(client, client.guild, channelID)
              if (channel) {
                // @ts-ignore
                await channel?.send(props)
              }
            }
          }
        }
      );
    }
  }
}

// This is the Main Bot Runner
// Print Package version
console.log("")
console.log("---")
console.log("Bot Main:")
console.log(PACKAGE.name, "v" + PACKAGE.version)

// Create CLI structure
program
// Profile Name
  .option(
    "-p, --profile <profile>", "Profile", "default"
  )
  .option(
    "--del", "Delete Commands?", false
  )
  .option(
    "--purge", "Purge Commands?", false
  )
  // Parse passed arguments
  .parse(process.argv)

// Gather passed arguments
const options = program.opts()
// console.log("Options")
// console.log(JSON.stringify(options, null, "  "))

let deleteCommands = options.del  // Delete Commands?
let purgeCommands = options.purge // Purge Commands?
let profile = options.profile     // Profile to load
// Pretty-print selections to console
const Table = new AsciiTable("Selected Options", {})
Table.setBorder('|','-','•','•')
Table.addRow("Selected Profile", profile)
Table.addRow("Delete Commands?", deleteCommands ? emojis.emojis.checks.check : emojis.emojis.checks.nocheck)
Table.addRow("Purge Commands?", purgeCommands ? emojis.emojis.checks.check : emojis.emojis.checks.nocheck)
console.log(Table.toString())

const clientIntents = [
  GatewayIntentBits.DirectMessages,         // Bot Direct Messages;             message[Create|Update|Delete], channelPinsUpdate
  GatewayIntentBits.Guilds,                 // Guilds; most covered events
  GatewayIntentBits.GuildInvites,           // Guild Invites;                   invite[Create|Delete]
  GatewayIntentBits.GuildMembers,           // Guild Members;                   guildMember[Add|Remove|Update]
  GatewayIntentBits.GuildMessageReactions,  // Guild Message Reactions;         messageReaction[Add|Remove]
  GatewayIntentBits.GuildMessages,          // Guild Messages;                  message[Create|Update|Delete]
  GatewayIntentBits.GuildPresences,         // Guild Member Presences;          presenceUpdate
  GatewayIntentBits.GuildVoiceStates,       // Guild Member Voice Chat States;  voiceStateUpdate
  GatewayIntentBits.MessageContent          // Message Content
]
const clientPartials = [
  Partials.Channel,     // Channels
  Partials.GuildMember, // Guild Members
  Partials.Message,     // Messages
  Partials.Reaction,    // Reactions
  Partials.User         // Users
]
const clientSettings = {
  /**
   * Intents:
   *  DirectMessages
   *  Guilds
   *  GuildInvites
   *  GuildMembers
   *  GuildMessageReactions
   *  GuildMessages
   *  GuildPresences
   *  GuildVoiceStates
   *  MessageContent
   */
  intents: clientIntents,
  partials: clientPartials,
  // Allow bot to mention roles
  allowedMentions: { parse: ["roles"] }
};

if (DO_FLUXER) {
  (async () => {
    const FLUXER_TOKEN = process.env.FLUXER_TOKEN
    if (FLUXER_TOKEN) {
      // console.log("FLUXER")

      if (DO_FLUXER) {
        const frest = new REST(
          {
            api:      "https://api.fluxer.app",
            version:  '1'
          }
        ).setToken(FLUXER_TOKEN)

        const fgateway = new WebSocketManager(
          {
            intents: 0,
            rest: frest,
            token: FLUXER_TOKEN,
            version: '1'
          }
        )

        const fclient = new RookFClient(
          {
            // intents: clientIntents,
            intents: 0,
            rest: frest,
            gateway: fgateway
          },
          // Profile to load
          process.env.ENV_ACTIVE.startsWith("prod") ? "default" : options.profile,
          {
            DEV: !process.env.ENV_ACTIVE.startsWith("prod")
          }
        )
        console.log(`${fclient.profile.emojis.emojis.platforms[fclient.platform]} ${fclient.platform.toUpperCase()}`)

        await fclient.login(FLUXER_TOKEN);

        await fclient.init()

        console.log("---")

        if (DO_FLUXER) {
          await fgateway.connect()
        }

        await eventHandler(fclient)
      }
    }
  })();
}

if (DO_DISCORD || process.env.GITHUB_WORKFLOW) {
  (async () => {
    if (!process.env.GITHUB_WORKFLOW) {
      process.loadEnvFile("env/db/.env.mongodb")
    }
    const DISCORD_TOKEN = process.env.TOKEN

    if (DISCORD_TOKEN) {
      // console.log("DISCORD")
      // Create RookClient object
      const client = new RookClient(
        clientSettings,
        // Profile to load
        process.env.ENV_ACTIVE.startsWith("prod") ? "default" : options.profile,
        {
          deleteCommands: deleteCommands,
          purgeCommands: purgeCommands,
          DEV: !process.env.ENV_ACTIVE.startsWith("prod")
        }
      )

      console.log(`${await client.getEmoji('platforms',client.platform)} ${client.platform.toUpperCase()}`)

      // Log in Client Object
      await client.login(DISCORD_TOKEN)

      // Initialize Client Object
      await client.init()

      // Register Events
      console.log("---")
      await eventHandler(client)

      // If this is a GitHub Actions run
      if (process.env.GITHUB_WORKFLOW) {
        console.log(process.env.GITHUB_WORKFLOW)
        let seconds = 60

        // Set Timeout to call "List Commands"
        seconds = 10  // 10 seconds
        setTimeout(async () => {
          try {
            // Run "List Commands"
            let commandNames = [ "listcommands" ]
            await callCommands(client, commandNames)
          } catch(err) {
            console.log(err.stack)
          }
        },
        seconds * 1000)

        // Set Timeout to call "Exit"
        seconds = 60  // 60 seconds
        setTimeout(async () => {
          try {
            // Run "Exit"
            let commandNames = [ "exit" ]
            await callCommands(client, commandNames)
          } catch(err) {
            console.log(err.stack)
          }
        },
        seconds * 1000)
      }
    }
  })();
}

if (DO_STOAT) {
  (async () => {
    const STOAT_TOKEN = process.env.STOAT_TOKEN

    if (STOAT_TOKEN) {
      // console.log("STOAT")
      // Create RookClient object
      const sclient = new RookSClient(
        clientSettings,
        // Profile to load
        process.env.ENV_ACTIVE.startsWith("prod") ? "default" : options.profile,
        {
          DEV: !process.env.ENV_ACTIVE.startsWith("prod")
        }
      )

      console.log(`${sclient.profile.emojis.emojis.platforms[sclient.platform]} ${sclient.platform.toUpperCase()}`)

      // Log in Client Object
      await sclient.login(STOAT_TOKEN)

      // // Initialize Client Object
      if (DO_STOAT) {
        await sclient.init()
      }

      // Register Events
      console.log("---")
      await eventHandler(sclient)
    }
  })();
}

process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection:', error)
});
