// @ts-nocheck

const {
  MessageFlags,
  inlineCode,
  DiscordjsTypeError
} = require('discord.js')
const getLocalCommands = require('../../utils/client/getLocalCommands')

module.exports = async (client, interaction) => {
  let result = false
  let messages = []

  if (!interaction.isChatInputCommand()) {
    // messages.push(`${await client.getEmoji(['results','fail'])} Not a chat input command`)
    return [result, messages]
  }

  const roles = require('../../dbs/roles.json')
  const userIDs = require('../../dbs/userids.json')
  const guildIDs = require('../../dbs/guilds.json')

  const localCommands = await getLocalCommands(client)

  try {
    let commandObject = null
    let cmdName       = interaction.commandName
    let subCmdName    = null

    try {
      if (interaction?.options?.getSubcommand()) {
        subCmdName = interaction.options.getSubcommand()
        if (subCmdName) {
          commandObject = client.commands[`${cmdName} ${subCmdName}`]
        }
      }
    } catch (error) {
      if (error instanceof DiscordjsTypeError) {
        // do nothing
      } else {
        console.log(error.stack)
      }
    }

    if (!commandObject) {
      commandObject = localCommands.find(
        cmd => cmd.name === cmdName
      )
    }

    let coptions = {}
    if (!commandObject) {
      // console.log(
      //   interaction.commandName,
      //   localCommands.map(cmd => cmd.name).join(", ")
      // )
      for (let cmd of localCommands) {
        if (cmd?.aliases && cmd.aliases.length > 0) {
          for (let alias of cmd.aliases) {
            if (alias.name === interaction.commandName) {
              commandObject = cmd
              coptions = alias.options
              messages.push(`/${alias.name} is an alias of /${cmd.name} with ` + JSON.stringify(coptions))
            }
          }
        }
      }
      if (!commandObject) {
        messages.push(`${await client.getEmoji(['results','fail'])} No command object found`)
        interaction.reply(
          {
            content: `${inlineCode('/' + interaction.commandName)} not found!`,
          }
        )
        return [result, messages]
      }
    }

    if (commandObject.devOnly) {
      let roleName = "botdev"
      let roleUserNames = roles[roleName]
      let roleUserIDs = []
      for (let [userName, userID] of Object.entries(userIDs)) {
        if (roleUserNames.includes(userName)) {
          roleUserIDs.push(userID)
        }
      }
      if (!roleUserIDs.includes(interaction.member.id)) {
        let content = `${await client.getEmoji(['results','fail'])} Only BotDevs are allowed to run this command.`
        let intOptions = {
          content: content,
          flags: MessageFlags.Ephemeral
        }
        interaction.reply(intOptions)
        messages.push(content)
        return [result, messages]
      }
    }

    if (commandObject.testOnly) {
      let testGuilds = []
      for (let [guildID, guildName] of Object.entries(guildIDs)) {
        if (guildName.includes("Test")) {
          testGuilds.push(guildID)
        }
      }
      if (!(testGuilds.includes(interaction?.guild?.id))) {
        let content = `${await client.getEmoji(['results','fail'])} This command cannot be ran here.`
        let intOptions = {
          content: content,
          flags: MessageFlags.Ephemeral
        }
        interaction.reply(intOptions)
        messages.push(content)
        return [result, messages]
      }
    }

    // If there's an interaction
    // If there's no selected channel
    // If a user started the interaction
    // If the user's not a bot
    if (
      (interaction) &&
      (!commandObject?.channel) &&
      (interaction?.user) &&
      (!interaction?.user?.bot)
    ) {
      // User DM Channel
      // if (
      //   (interaction?.user?.dmChannel)
      // ) {
      //   coptions.bypass = true
      // }
      // User DM Channel via Interaction Channel ID comparison
      if (
        (interaction?.channelId)
      ) {
        let dmChannel = await interaction.user.createDM()
        if (dmChannel.id == interaction.channelId) {
          coptions.bypass = true
        }
      }
    }

    let armed = false
    if (coptions.hasOwnProperty("bypass") && coptions["bypass"]) {
      armed = true
    }

    if (!armed) {
      if (commandObject.userPermissions?.length) {
        for (const permission of commandObject.userPermissions) {
          if (!interaction.member?.permissions.has(permission)) {
            let content = `${await client.getEmoji(['types','user'])} User is missing permissions.`
            let intOptions = {
              content: content,
              flags: MessageFlags.Ephemeral
            }
            interaction.reply(intOptions)
            messages.push(content)
            return [result, messages]
          }
        }
      }
  
      if (commandObject.botPermissions?.length) {
        for (const permission of commandObject.botPermissions) {
          const bot = interaction?.guild?.members.me
          if (!bot.permissions.has(permission)) {
            let content = `${await client.getEmoji(['types','bot'])} Bot is missing permissions.`
            let intOptions = {
              content: content,
              flags: MessageFlags.Ephemeral
            }
            interaction.reply(intOptions)
            messages.push(content)
            return [result, messages]
          }
        }
      }
    }

    messages = messages.filter(item => item !== "")
    if (messages.length) {
      console.log(
        messages.map(m=>"   " + m).join("\n")
      )
      messages = []
    }

    if (subCmdName) {
      if (commandObject?.subAliases && commandObject.subAliases.length > 0) {
        for (let subAlias of commandObject.subAliases) {
          if (subAlias.name === subCmdName) {
            coptions = subAlias.options
            messages.push(`/${commandObject.name} ${subAlias.name} is a subalias of /${commandObject.name} with ` + JSON.stringify(coptions))
          }
        }
      }
    }
    result = await commandObject.execute(
      client,
      interaction,
      coptions
    )
  } catch (error) {
    messages.push(`${await client.getEmoji(['results','fail'])} There was an error running /${interaction.commandName}: ${error.stack}`)
    return [result, messages]
  }

  return [result, messages]
}
