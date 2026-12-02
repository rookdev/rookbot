// @ts-nocheck

const { ApplicationCommandOptionType } = require('discord.js')
const areCommandsDifferent = require('../../utils/client/areCommandsDifferent')
const getLocalCommands = require('../../utils/client/getLocalCommands')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const getters = require('../../utils/guild/getters')
const fs = require('fs/promises')

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

let helpDoc = {}
let statuses = {
  current:  [],
  reload:   [],
  new:      [],
  skip:     [],
  delete:   []
}
let aliasesDoc = {}

// Determine if we are in development or production mode
let isDevelopment = !process.env.ENV_ACTIVE.startsWith('prod')

let cmdCount = 0

async function extractCommand(command) {
  let {
    name,
    category,
    description,
    options = [],
    access,
    aliases,
    deleted,
    flags
  } = await command
  let instanceProto   = Object.getPrototypeOf(command)
  let parentProto     = Object.getPrototypeOf(instanceProto)
  if (
    [
      "SalutationCommand"
    ].includes(parentProto.constructor.name)
  ) {
    parentProto = Object.getPrototypeOf(parentProto)
  }
  command.instanceClassName = instanceProto.constructor.name
  command.parentClassName   = parentProto.constructor.name

  return {
    name,
    category,
    description,
    options,
    access,
    aliases,
    deleted,
    instanceClassName:  command.instanceClassName,
    parentClassName:    command.parentClassName,
    domain:             flags?.domain
  }
}
function buildCommandHelp(cmdParts, segment="local") {
  let cmdHelp = {}
  let slimoptions = []
  if (cmdParts?.options && cmdParts.options.length > 0) {
    for(let option of cmdParts.options) {
      slimoptions.push(
        {
          name:         option.name,
          description:  option.description,
          required:     option.required
        }
      )
    }
  }
  cmdHelp = {
    name:               cmdParts.name,
    category:           cmdParts.category,
    description:        cmdParts.description,
    options:            slimoptions,
    parent:             cmdParts?.parent,
    access:             cmdParts.access,
    segment:            segment,
    instanceClassName:  cmdParts?.instanceClassName,
    parentClassName:    cmdParts?.parentClassName,
    domain:             cmdParts?.domain
  }

  return cmdHelp
}
async function registerCommand(
  client,
  commandsManager,
  applicationCommands,
  cmdParts
) {
  let result = false
  let messages = []

  if (cmdParts.name.endsWith("IndexCommand")) {
    return [result, messages]
  }

  // Find existing command if present
  const existingCommand = applicationCommands.find(
    cmd => cmd.name === cmdParts.name
  )

  // Add to Help
  if(!(cmdParts.category in helpDoc)) {
    helpDoc[cmdParts.category] = {}
  }
  helpDoc[cmdParts.category][cmdParts.name] = buildCommandHelp(cmdParts, "local")

  // If command already exists
  if (existingCommand) {
    // If we're deleting it
    //  Delete it and return
    if (cmdParts.deleted) {
      messages.push(`${await client.getEmoji(['actions','delete'])} Deleting: "${cmdParts.name}"`)
      try {
        await commandsManager.delete(existingCommand.id)
        statuses.delete.push(cmdParts.name)
        delete client.commands[cmdParts.name]
        delete helpDoc[cmdParts.category][cmdParts.name]
      } catch (error) {
        messages.push(`${await client.getEmoji(['results','fail'])} Failed to delete: "${cmdParts.name}":`, error.message)
      }
      return [result, messages]
    }

    if (isDevelopment) {
      if (!existingCommand.description.endsWith(")")) {
        // cmdParts.description +=  ` (${await client.getEmoji(['environments','devText'])})`
      }
    }

    // If they're different
    if (areCommandsDifferent(existingCommand, cmdParts)) {
      cmdCount++
      messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji(['actions','reload'])} Updating: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
      try {
        // Edit it
        await commandsManager.edit(
          existingCommand.id,
          cmdParts
        )
        statuses.reload.push(cmdParts.name)
        // Save it
        client.commands[cmdParts.name] = await commandsManager.fetch(existingCommand.id)
      } catch (error) {
        // Else
        if (error.code === 429) {
          // Rate Limit, try again soon
          messages.push(`${await client.getEmoji(['actions','wait'])} Rate limit hit. Retrying for "${cmdParts.name}" after ${error.retry_after ?? 1000}ms.`)
          // Wait
          await wait(error.retry_after ?? 1000)
          // Try to edit again
          await commandsManager.edit(
            existingCommand.id,
            cmdParts
          )
          // Save it
          client.commands[cmdParts.name] = await commandsManager.fetch(existingCommand.id)

          // Add to Help
          if(!(cmdParts.category in helpDoc)) {
            helpDoc[cmdParts.category] = {}
          }
          helpDoc[cmdParts.category][cmdParts.name] = buildCommandHelp(cmdParts, "edited")
        } else {
          // Failed to edit
          messages.push(`${await client.getEmoji(['results','fail'])} Failed to edit: "${cmdParts.name}":`, error.message, JSON.stringify(cmdParts))
        }
      }
    } else {
      // No change
      cmdCount++
      // messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji(['actions','current'])} Current: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
      statuses.current.push(cmdParts.name)
      client.commands[cmdParts.name] = existingCommand
    }
  } else {
    // Doesn't exist yet or we deleted it
    if (cmdParts.deleted) {
      messages.push(`${await client.getEmoji(['actions','skip'])} Skipping deleted: "${cmdParts.name}"`)
      statuses.skip.push(cmdParts.name)
      return [result, messages]
    }

    // Instantiate it if OOP Command
    if (cmdParts.name.includes("Command")) {
      let cmd = await new localCommand()
      cmdParts = extractCommand(cmd)
    }

    // Register New Command
    cmdCount++
    messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji(['actions','new'])} Registering new: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
    try {
      // Create New
      let newCommand = await commandsManager.create(cmdParts)
      client.commands[cmdParts.name] = newCommand

      // Add to Help
      if(!(cmdParts.category in helpDoc)) {
        helpDoc[cmdParts.category] = {}
      }
      helpDoc[cmdParts.category][cmdParts.name] = buildCommandHelp(cmdParts, "new")
      statuses.new.push(cmdParts.name)
    } catch (error) {
      // If error
      if (error.code === 429) {
        // Rate Limit, try again soon
        messages.push(`${await client.getEmoji(['actions','wait'])} Rate limit hit. Retrying for "${cmdParts.name}" after ${error.retry_after ?? 1000}ms.`)
        // Wait
        await wait(error.retry_after ?? 1000)
        // Try to create again
        let newCommand = await commandsManager.create(cmdParts)
        // Save it
        client.commands[cmdParts.name] = newCommand
      } else {
        // Failed to register
        cmdCount -= 1
        messages.push(`${await client.getEmoji(['results','fail'])} Failed to register: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}":`, error.message)
      }
    }
  }

  return [result, messages]
}

module.exports = async (client) => {
  let result = false
  let messages = []

  let purge = client.profile?.purgeCommands

  if (purge) {
    return [result, messages]
  }

  client.commands = {}

  try {
    const testGuildID = process.env.GUILD_ID
    const localCommands = await getLocalCommands(client)

    let commandsManager = null

    if (isDevelopment) {
      const testGuild = await getters.getCache(client, client, "guilds", testGuildID)
      if (!testGuild) {
        messages.push(`${await client.getEmoji(['results','fail'])} Test guild not found: ${testGuildID}`)
        return [result, messages]
      }
      messages.push(`${await client.getEmoji(['environments','devText'])} Running in development mode. Registering Guild Commands to: ${mentionFuncs.guildMention(testGuild.name, testGuildID, { showID: true, textOnly: true, oneLine: true })}`)
      commandsManager = testGuild.commands
    } else {
      messages.push(`${await client.getEmoji(['environments','prodText'])} Running in production mode. Registering Global Commands.`)
      commandsManager = client.application.commands
    }

    const applicationCommands = await commandsManager.fetch()

    for (const localCommand of localCommands) {
      // Get Command Parts
      let cmdParts = await extractCommand(localCommand)

      // Attempt to register command
      let [thisResult, thisMessages] = await registerCommand(
        client,
        commandsManager,
        applicationCommands,
        cmdParts
      )
      result = thisResult
      messages = messages.concat(thisMessages)

      // Print aliases if present
      if (cmdParts.aliases && cmdParts.aliases.length > 0) {
        // continue
        let parentName = cmdParts.name
        if (!aliasesDoc[parentName]) {
          aliasesDoc[parentName] = {}
        }
        for (let alias of cmdParts.aliases) {
          cmdParts.name = alias?.name
          cmdParts.description = alias?.description
          cmdParts.defaultOptions = alias?.options
          if (!aliasesDoc[parentName][cmdParts.name]) {
            aliasesDoc[parentName][cmdParts.name] = {}
          }
          let newOptions = []
          if (cmdParts?.options && cmdParts.options.length > 0) {
            for (let i in cmdParts.options) {
              let option = cmdParts.options[i]
              if (typeof option == "object") {
                if (alias?.options) {
                  if (!Object.keys(alias?.options).includes(option.name)) {
                    newOptions.push(option)
                  }
                }
              }
            }
          }

          // messages.push(
          //   JSON.stringify(
          //     {
          //       cmdName: parentName,
          //       alias: alias?.name,
          //       options: newOptions
          //     }
          //   )
          // )

          cmdParts.options = newOptions
          cmdParts.parent = parentName
          let msg = ""
          msg = cmdParts.name + ": "
          if (alias.options) {
            for (let [msgName, msgValue] of Object.entries(alias.options)) {
              aliasesDoc[parentName][cmdParts.name][msgName] = msgValue
            }
          }
          // messages.push(msg)

          if (cmdParts.options.length == 0) {
            delete cmdParts.options
          }
          delete cmdParts.aliases

          // Attempt to register command alias
          let [thisResult, thisMessages] = await registerCommand(
            client,
            commandsManager,
            applicationCommands,
            cmdParts
          )
          result = thisResult
          messages = messages.concat(thisMessages)
        }
      }
    }

    messages.push(`${await client.getEmoji(['results','success'])} Registration completed of ${cmdCount} commands`)
    for (let [statusType, commands] of Object.entries(statuses)) {
      messages.push(await client.getEmoji(['actions',statusType]) + " " + statusType.ucfirst())
      if (commands.length > 0) {
        let cmdLen = 8
        let ptr = 0
        while(ptr <= commands.length) {
          let slice = commands.slice(ptr,ptr+cmdLen)
          messages.push(" " + slice.toSorted().map(c => c.padEnd(15)).join(""))
          ptr += cmdLen
        }
      } else {
        messages.push(" None")
      }
    }
    // messages.push(JSON.stringify(statuses))

    await fs.writeFile(
      "./src/res/app/manifests/help/help.json",
      (
        JSON.stringify(
          helpDoc,
          null,
          2
        ) +
        "\n"
      ).replace(/\n/g, "\r\n")
    )
    await fs.writeFile(
      "./src/res/app/manifests/help/aliases.json",
      (
        JSON.stringify(
          aliasesDoc,
          null,
          2
        ) + 
        "\n"
      ).replace(/\n/g, "\r\n")
    )
    result = true
  } catch (error) {
    messages.push(`${await client.getEmoji(['results','fail'])} Registration error: ${error.stack}`)
    result = true
  }

  return [result, messages]
}
