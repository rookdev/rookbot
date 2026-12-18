// @ts-nocheck

const {
  ApplicationCommandType,
  ApplicationCommandOptionType,
  ChannelType,
  SlashCommandBuilder,
  SlashCommandSubcommandGroupBuilder,
  SlashCommandSubcommandBuilder,
  SlashCommandAttachmentOption,
  SlashCommandBooleanOption,
  SlashCommandChannelOption,
  SlashCommandIntegerOption,
  SlashCommandMentionableOption,
  SlashCommandNumberOption,
  SlashCommandRoleOption,
  SlashCommandStringOption,
  SlashCommandUserOption
} = require('discord.js')
const areCommandsDifferent = require('../../utils/client/areCommandsDifferent')
const getLocalCommands = require('../../utils/client/getLocalCommands')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const fileFuncs = require('../../utils/fs/fileFuncs')
const getters = require('../../utils/guild/getters')
const path = require('path')
const fs = require('fs/promises')

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Global Commands:                100
 * Options per Sub/Command:         25
 * Choices in an option:            25
 * SubCommands/Groups:              25
 * Characters in a string option: 6000
 */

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

async function add_option(cmd, option) {
  let opt = null
  // Instantiate Option Type
  switch(option.type) {
    case ApplicationCommandOptionType.Attachment:
      opt = new SlashCommandAttachmentOption()
      break
    case ApplicationCommandOptionType.Boolean:
      opt = new SlashCommandBooleanOption()
      break
    case ApplicationCommandOptionType.Channel:
      opt = new SlashCommandChannelOption()
      break
    case ApplicationCommandOptionType.Integer:
      opt = new SlashCommandIntegerOption()
      break
    case ApplicationCommandOptionType.Mentionable:
      opt = new SlashCommandMentionableOption()
      break
    case ApplicationCommandOptionType.Number:
      opt = new SlashCommandNumberOption()
      break
    case ApplicationCommandOptionType.Role:
      opt = new SlashCommandRoleOption()
      break
    case ApplicationCommandOptionType.String:
      opt = new SlashCommandStringOption()
      break
    case ApplicationCommandOptionType.User:
      opt = new SlashCommandUserOption()
      break
  }

  // Name
  opt.setName(option.name)
  // Description
  opt.setDescription(option.description)
  // Choices
  if (option?.choices) { opt.setChoices(option.choices) }

  // Channel Types (Channel)
  if (option?.channel_types) { opt.addChannelTypes(channel_types) }

  // Filetypes (Attachment)
  if (option?.file_types) { opt.setFileTypes(option.file_types) }

  // Min Length (String)
  if (option?.min_length) { opt.setMinLength(option.min_length) }
  // Max Length (String)
  if (option?.max_length) { opt.setMaxLength(option.max_length) }

  // Min Value (Integer, Number)
  if (option?.min_value) { opt.setMinValue(option.min_value) }
  // Max Value (Integer, Number)
  if (option?.max_value) { opt.setMaxValue(option.max_value) }

  // Required
  if (option?.required && option.required) { opt.setRequired(option.required) }

  // Add Option Type
  switch(option.type) {
    case ApplicationCommandOptionType.Attachment:
      cmd.addAttachmentOption(opt)
      break
    case ApplicationCommandOptionType.Boolean:
      cmd.addBooleanOption(opt)
      break
    case ApplicationCommandOptionType.Channel:
      cmd.addChannelOption(opt)
      break
    case ApplicationCommandOptionType.Integer:
      cmd.addIntegerOption(opt)
      break
    case ApplicationCommandOptionType.Mentionable:
      cmd.addMentionableOption(opt)
      break
    case ApplicationCommandOptionType.Number:
      cmd.addNumberOption(opt)
      break
    case ApplicationCommandOptionType.Role:
      cmd.addRoleOption(opt)
      break
    case ApplicationCommandOptionType.String:
      cmd.addStringOption(opt)
      break
    case ApplicationCommandOptionType.User:
      cmd.addUserOption(opt)
      break
  }

  return cmd
}

async function extractCommand(command) {
  let {
    name,
    category,
    description,
    type,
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
      "MentionCommand",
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
    type,
    options,
    access,
    aliases,
    deleted,
    instanceClassName:  command.instanceClassName,
    parentClassName:    command.parentClassName,
    domain:             flags?.domain
  }
}
async function buildCommandHelp(cmdParts, segment="local") {
  let cmdHelp = {}
  let slimoptions = []
  if (cmdParts?.options && cmdParts.options.length > 0) {
    for(let option of cmdParts.options) {
      slimoptions.push(
        {
          name:         option?.name,
          description:  option?.description,
          required:     option?.required
        }
      )
    }
  }
  cmdHelp = {
    name:               cmdParts.name,
    category:           cmdParts.category,
    description:        cmdParts.description,
    type:               cmdParts?.type,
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
  helpDoc[cmdParts.category][cmdParts.name] = await buildCommandHelp(cmdParts, "local")

  // If command already exists
  if (existingCommand) {
    // If we're deleting it
    //  Delete it and return
    if (cmdParts.deleted) {
      messages.push(`${await client.getEmoji("actions.delete")} Deleting: "${cmdParts.name}"`)
      try {
        await commandsManager.delete(existingCommand.id)
        statuses.delete.push(cmdParts.name)
        delete client.commands[cmdParts.name]
        delete helpDoc[cmdParts.category][cmdParts.name]
      } catch (error) {
        messages.push(`${await client.getEmoji("results.fail")} Failed to delete: "${cmdParts.name}":`, error.message)
      }
      return [result, messages]
    }

    if (isDevelopment) {
      if (!existingCommand.description.endsWith(")")) {
        // cmdParts.description +=  ` (${await client.getEmoji(["environments.devText"])})`
      }
    }

    // If they're different
    if (areCommandsDifferent(existingCommand, cmdParts)) {
      cmdCount++
      messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji("acitons.reload")} Updating: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
      try {
        // Edit it
        await commandsManager.edit(
          existingCommand.id,
          cmdParts
        )
        statuses.reload.push(cmdParts.name)
        // Save it
        // client.commands[cmdParts.name] = await commandsManager.fetch(existingCommand.id)
      } catch (error) {
        // Else
        if (error.code === 429) {
          // Rate Limit, try again soon
          messages.push(`${await client.getEmoji("actions.wait")} Rate limit hit. Retrying for "${cmdParts.name}" after ${error.retry_after ?? 1000}ms.`)
          // Wait
          await wait(error.retry_after ?? 1000)
          // Try to edit again
          await commandsManager.edit(
            existingCommand.id,
            cmdParts
          )
          // Save it
          // client.commands[cmdParts.name] = await commandsManager.fetch(existingCommand.id)

          // Add to Help
          if(!(cmdParts.category in helpDoc)) {
            helpDoc[cmdParts.category] = {}
          }
          helpDoc[cmdParts.category][cmdParts.name] = await buildCommandHelp(cmdParts, "edited")
        } else {
          // Failed to edit
          messages.push(`${await client.getEmoji("results.fail")} Failed to edit: "${cmdParts.name}":`, error.message, JSON.stringify(cmdParts))
        }
      }
    } else {
      // No change
      cmdCount++
      // messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji(['actions','current'])} Current: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
      statuses.current.push(cmdParts.name)
      // client.commands[cmdParts.name] = existingCommand
    }
  } else {
    // Doesn't exist yet or we deleted it
    if (cmdParts.deleted) {
      messages.push(`${await client.getEmoji("actions.skip")} Skipping deleted: "${cmdParts.name}"`)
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
    messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji("actions.new")} Registering new: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
    try {
      // Create New
      let newCommand = await commandsManager.create(cmdParts)
      // client.commands[cmdParts.name] = newCommand

      // Add to Help
      if(!(cmdParts.category in helpDoc)) {
        helpDoc[cmdParts.category] = {}
      }
      helpDoc[cmdParts.category][cmdParts.name] = await buildCommandHelp(cmdParts, "new")
      statuses.new.push(cmdParts.name)
    } catch (error) {
      // If error
      if (error.code === 429) {
        // Rate Limit, try again soon
        messages.push(`${await client.getEmoji("actions.wait")} Rate limit hit. Retrying for "${cmdParts.name}" after ${error.retry_after ?? 1000}ms.`)
        // Wait
        await wait(error.retry_after ?? 1000)
        // Try to create again
        let newCommand = await commandsManager.create(cmdParts)
        // Save it
        // client.commands[cmdParts.name] = newCommand
      } else {
        // Failed to register
        cmdCount -= 1
        messages.push(`${await client.getEmoji("results.fail")} Failed to register: [${cmdParts.category.padEnd("diagnostic".length)}] "${cmdParts.name}":`, error.message)
      }
    }
  }

  return [result, messages]
}

async function addToHelp(newCommand, segment) {
  if (!newCommand?.category) { newCommand.category = "unsorted" }
  if (!(newCommand.category in helpDoc)) {
    helpDoc[newCommand.category] = {}
  }
  let thisHelp = await buildCommandHelp(newCommand, segment)
  helpDoc[newCommand.category][newCommand.name] = thisHelp
  if (newCommand?.aliases && (!globalFuncs.empty(newCommand.aliases))) {
    for (let alias of newCommand.aliases) {
      if (alias?.options && (!globalFuncs.empty(alias.options))) {
        let i = 0
        let baseOptions = JSON.parse(JSON.stringify(thisHelp.options))
        for (let baseOption of baseOptions) {
          if (baseOption) {
            if (Object.keys(alias.options).contains(baseOption.name)) {
              delete baseOptions[i]
            }
          }
          i++
        }
        let aliasOptions = baseOptions.filter(i => i)
        let aliasHelp = {
          ...thisHelp,
          name: alias.name,
          description: alias.description
        }
        if (!globalFuncs.empty(aliasOptions)) {
          aliasHelp.options = aliasOptions
        } else {
          delete aliasHelp.options
        }
        helpDoc[newCommand.category][alias.name] = aliasHelp
      }
    }
  }
}

async function retryRegisterCommand(
  client,
  mode,
  newCommand,
  error,
  existingCommandId=null
) {
  let result    = false
  let messages  = []

  if (error.code === 429) {
    // If we've hit a rate limit, try again
    messages.push(`${await client.getEmoji("actions.wait")} Rate limit hit. Retrying for "${newCommand.name}" after ${error.retry_after ?? 1000}ms.`)
    // Wait 1 second
    await wait(error.retry_after ?? 1000)
    // Try to action again
    if (mode == "register") {
      newCommand = await commandsManager.create(newCommand)
    } else if (mode == "edit") {
      await commandsManager.edit(
        existingCommandId,
        newCommand
      )
    }
    // Save it
    // await saveCmdToClient(client, commandsManager, newCommand)
    // Add to Help
    await addToHelp(newCommand, mode == "register" ? "new" : "edited")
  } else {
    // If we've still failed
    messages.push(`${await client.getEmoji("results.fail")} Failed to ${mode}: "${newCommand.name}":`, error.stack, JSON.stringify(newCommand))
  }

  return [result, messages]
}

async function newRegisterCommand(
  client,
  cmdParts,
  commandsManager,
  applicationCommands
) {
  let result = false
  let messages = []

  if (!commandsManager)     { return [result, messages] }
  if (!applicationCommands) { return [result, messages] }

  let newCommand = null

  // Find existing command if present
  const existingCommand = applicationCommands.find(
    cmd => cmd.name === cmdParts.name
  )

  if (!cmdParts?.category) {
    cmdParts.category = "unsorted"
  }

  if (isDevelopment) {
    if (!cmdParts?.description?.endsWith(")")) {
      cmdParts.description += ` (${await client.getEmoji('environments.devText')})`
    }
  }

  // If command already exists
  if (existingCommand) {
    // If we're deleting it, delete it and return
    if (cmdParts.deleted) {
      messages.push(`${await client.getEmoji("actions.delete")} Deleting: "${cmdParts.name}"`)
      try {
        await commandsManager.delete(existingCommand.id)
        // Del from Help
        // delete helpDoc[cmdParts.category][cmdParts.name]
        // Del Cmd
        delete client.commands[cmdParts.name]
        // Save Status
        statuses.delete.push(cmdParts.name)
        cmdCount--
      } catch (error) {
        messages.push(`${await client.getEmoji("results.fail")} Failed to delete: "${cmdParts.name}":`, error.stack)
      }
      return [result, messages]
    }
    
    // If they're different
    if (false && areCommandsDifferent(existingCommand, cmdParts)) {
      messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji("actions.reload")} Updating: [${cmdParts?.category.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
      try {
        // Edit it
        await commandsManager.edit(
          existingCommand.id,
          cmdParts
        )

        // Add to Help
        await addToHelp(cmdParts, "edited")
        // Save Status
        statuses.reload.push(cmdParts.name)
        cmdCount++
      } catch (error) {
        let retryRes = await retryRegisterCommand(
          client,
          "edit",
          cmdParts,
          error,
          existingCommand.id
        )
        result = retryRes[0]
        messages.push(...retryRes[1])
      }
    } else {
      // No change
      // messages.push(` ${await client.getEmoji('actions.current')} Current: ${newCommand.name}`)
      // Add to Help
      await addToHelp(cmdParts, "current")
      // Save Status
      statuses.current.push(cmdParts.name)
      // await saveCmdToClient(client, commandsManager, existingCommand)
      // messages.push(`Saving existing for /${cmdParts.name}`)
      cmdCount++

      // If we've got aliases, check those too
      if (cmdParts?.aliases && (!globalFuncs.empty(cmdParts.aliases))) {
        messages.push(`/${cmdParts.name} also has aliases to check if no change: ${JSON.stringify(cmdParts.aliases.map(a => a.name))}`)
      }
    }
  } else {
    // Doesn't exist yet or we deleted it
    if (cmdParts.deleted) {
      // If we deleted it, skip and bail
      // Save Status
      statuses.skip.push(cmdParts.name)
      cmdCount--
      return [result, messages]
    }

    // Register New Command
    messages.push(`${cmdCount.toString().padStart(3)} ${await client.getEmoji("actions.new")} Registering new: [${cmdParts?.category?.padEnd("diagnostic".length)}] "${cmdParts.name}"`)
    try {
      // Create New
      if (!cmdParts?.description) {
        if (cmdParts.name == "mod") {
          cmdParts.description = "Mod"
        } else if (cmdParts.name == "seedannounce") {
          cmdParts.description = "Starts a specified Randomizer Game with all necessary details"
        }
      }
      newCommand = await commandsManager.create(cmdParts)

      // Add to Help
      await addToHelp(cmdParts, "new")
      // Save Status
      statuses.new.push(cmdParts.name)
      cmdCount++

      // If we've got aliases, register those too
      if (cmdParts?.aliases && (!globalFuncs.empty(cmdParts.aliases))) {
        messages.push(`/${cmdParts.name} also has aliases to register new: ${JSON.stringify(cmdParts.aliases.map(a => a.name))}`)
        for (let alias of cmdParts.aliases) {
          let aliasParts = JSON.parse(JSON.stringify(cmdParts))
          aliasParts.name = alias.name
          aliasParts.description = alias?.description
          let aliasOptions = alias?.options ?? cmdParts.options
          if (aliasOptions) {
            if (aliasOptions && (!globalFuncs.empty(aliasOptions))) {
              let i = 0
              let baseOptions = JSON.parse(JSON.stringify(cmdParts.options))
              for (let baseOption of baseOptions) {
                if (baseOption) {
                  if (Object.keys(aliasOptions).contains(baseOption.name)) {
                    delete baseOptions[i]
                  }
                }
                i++
              }
              aliasOptions = baseOptions.filter(i => i)
            }
          }
          aliasParts.options = aliasOptions
          await newRegisterCommand(
            client,
            aliasParts,
            commandsManager,
            applicationCommands
          )
        }
      }
    } catch (error) {
      let retryRes = await retryRegisterCommand(
        client,
        "register",
        cmdParts,
        error
      )
      result = retryRes[0]
      messages.push(...retryRes[1])
    }
  }

  return [result, messages]
}

async function scanFiles(
  client,
  {
    cmdset,
    cmddescs,
    cmdkeys,
    commandCategoryName,
    isSub
  },
  filepaths
) {
  let messages = []
  for (let fname of filepaths) {
    if (!fname.endsWith(".js")) { continue }
    let cmdName       = fname.split(path.sep).at(-1).replace(".js","")
    let isIndex       = cmdName == "index"
    let totalCmdName  = cmdName
    let cmdObj        = require(fname)
    let cmd           = new cmdObj(client)
    let cmdParts      = await extractCommand(cmd)
    // Process Index differently
    if (isIndex) {
      if (cmd?.subAliases) {
        // If we've got subaliases
        // cmdset[<server>]["commands"][<categories>]
        for (let subAlias of cmd.subAliases) {
          let subParts = {
            name:         subAlias.name,
            description:  subAlias?.description ?? "??"
          }
          if (isDevelopment) {
            if (!subParts.description.endsWith(")")) {
              subParts.description += ` (${await client.getEmoji('environments.devText')})`
            }
          }
          let subOptions = subAlias?.options ?? cmdParts.options
          if (subOptions) {
            if (subOptions && (!globalFuncs.empty(subOptions))) {
              let i = 0
              let baseOptions = JSON.parse(JSON.stringify(cmdParts.options))
              for (let baseOption of baseOptions) {
                if (baseOption) {
                  if (Object.keys(subOptions).contains(baseOption.name)) {
                    delete baseOptions[i]
                  }
                }
                i++
              }
              let aliasOptions = baseOptions.filter(i => i)
              subParts.options = aliasOptions
            }
          }

          cmdset[commandCategoryName].commands[subParts.name] = subParts
          cmddescs[commandCategoryName].commands[subParts.name] = {
            description:  subParts.description,
            options:      subParts?.options ? subParts.options.map(o => o.name) : []
          }
          cmdkeys[commandCategoryName].commands[subParts.name] = {
            options: subParts?.options ? subParts.options.map(o => o.name) : []
          }
          if (isSub) {
            totalCmdName = `${commandCategoryName} ${subParts.name}`
          }
          client.commands[totalCmdName] = cmd
        }
      } else {
        // If we don't have subaliases, skip it
        continue
      }
    } else {
      // cmdset[<server>]["commands"][<categories>]
      let cmdDesc = cmd?.description
      if (cmdDesc != "") {
        if (isDevelopment) {
          if (!cmdDesc.endsWith(")")) {
            cmdDesc += ` (${await client.getEmoji('environments.devText')})`
            cmdParts.description = cmdDesc
            cmd.description = cmdDesc
          }
        }
      }
      cmdset[commandCategoryName].commands[cmdName] = cmdParts
      cmddescs[commandCategoryName].commands[cmdName] = {
        description:  cmd?.description,
        options:      cmd?.options ? cmd.options.map(o => o.name) : []
      }
      cmdkeys[commandCategoryName].commands[cmdName] = {
        options: cmd?.options ? cmd.options.map(o => o.name) : []
      }
      if (isSub) {
        totalCmdName = `${commandCategoryName} ${cmdName}`
      }
      // messages.push(`Saving: /${totalCmdName}`)
      client.commands[totalCmdName] = cmd
    }
  }
  return [
    cmdset,
    cmddescs,
    cmdkeys,
    messages
  ]
}
async function scanDirs(
  client,
  {
    cmdset,
    cmddescs,
    cmdkeys,
    commandCategoryName,
    msg,
    verbose
  },
  dirpaths
) {
  let messages = []
  for (let dirname of dirpaths) {
    if (verbose?.dirname) { msg.dirname = dirname }
    let subGroupName = dirname.split(path.sep).at(-1)
    // Skip index.txt
    if (subGroupName == "index") { continue }
    if (verbose?.subGroupName) { msg.subGroupName = subGroupName }
    // cmdset[<server>]["groups"][<edit>]
    cmdset[commandCategoryName]["groups"][subGroupName] = {
      commands: {}
    }
    cmddescs[commandCategoryName]["groups"][subGroupName] = {
      commands: {}
    }
    cmdkeys[commandCategoryName]["groups"][subGroupName] = {
      commands: {}
    }
    for (let fname of fileFuncs.getAllFiles(dirname)) {
      if (verbose?.fname) { msg.fname = fname }
      if (!fname.endsWith(".js")) { continue }
      let subCmdName = fname.split(path.sep).at(-1).replace(".js","")
      // Skip index.js
      if (subCmdName == "index") { continue }
      if (verbose?.subCmdName) { msg.subCmdName = subCmdName }
      let subCmdObj = require(fname)
      let subCmd = new subCmdObj(client)
      let subCmdData = {
        description:  subCmd?.description,
        options:      subCmd?.options
      }
      if (isDevelopment) {
        if (!subCmdData.description.endsWith(")")) {
          subCmdData.description += ` (${await client.getEmoji('environments.devText')})`
        }
      }
      if (verbose?.subCmd) { msg.subCmd = { description: subCmdData.description } }
      // cmdset[<server>]["groups"][<edit>]["commands"][<channel>]
      cmdset[commandCategoryName]["groups"][subGroupName]["commands"][subCmdName] = subCmdData
      cmddescs[commandCategoryName]["groups"][subGroupName]["commands"][subCmdName] = {
        description:  subCmd?.description,
        options:      subCmd?.options ? subCmd.options.map(o => o.name) : []
      }
      cmdkeys[commandCategoryName]["groups"][subGroupName]["commands"][subCmdName] = {
        options: subCmd?.options ? subCmd.options.map(o => o.name) : []
      }
      let totalCmdName = `${commandCategoryName} ${subGroupName} ${subCmdName}`
      // messages.push(`Saving: /${totalCmdName}`)
      client.commands[totalCmdName] = subCmd
    }
    if (!globalFuncs.empty(msg)) {
      messages.push(JSON.stringify(msg,null,2))
      msg = {}
    }
  }
  return [
    cmdset,
    cmddescs,
    cmdkeys,
    messages
  ]
}

async function scanCommands(
  client,
  commandsManager,
  applicationCommands,
  commandsPath
) {
  let result = false
  let messages = []

  // HACK: Test Subcommand Groups
  // Scan ./src/commands-off
  // Get Categories
  const commandCategories = fileFuncs.getAllFiles(commandsPath,"dirs")

  let verbose = {
    commandCategories:    false,  // all subcommand dirpaths
    commandCategory:      false,  // single subcommand dirpath
    commandCategoryName:  false,  // cmdName per subcommand
    subcommandFolder:     false,  // Folder: <folder>
    commandFiles:         false,  // subgroup dirpaths, subcommand filepaths
    filenames:            false,  // filename per subcommand
    dirnames:             false,  // dirname per subgroup
    hasSubcommands:       false,  // folder has index.txt || index.js
    isSubgroup:           false,  // is a subgroup
    hasSubAliases:        false,  // has subaliases
    dirname:              false,  // dirpath of subgroup
    subGroupName:         false,  // dirname of subgroup
    fname:                false,  // filepath of subcommand
    subCmdName:           false,  // subcommand name
    subCmd:               false,  // subcommand description
    cmdset:               false,  // cmdset
    cmddescs:             false,  // cmddescs
    cmdkeys:              false,  // cmdkeys
    moo: false
  }
  for (const commandCategory of commandCategories) {
    let msg = {}
    // cmdset
    let cmdset = {}
    let cmddescs = {}
    let cmdkeys = {}
    if (verbose?.commandCategories)   { msg.commandCategories   = commandCategories }
    if (verbose?.commandCategory)     { msg.commandCategory     = commandCategory }

    // Get Category Name
    let commandCategoryName = commandCategory.split(path.sep).at(-1)
    if (verbose?.commandCategoryName) { msg.commandCategoryName = commandCategoryName }
    if (verbose?.subcommandFolder)    { msg.subcommandFolder = ` Folder: ${commandCategoryName}` }

    // Get Category Command Files
    const commandFiles = fileFuncs.getAllFiles(
      commandCategory,
      "all"
    )

    if (verbose?.commandFiles) { msg.commandFiles = commandFiles }

    // Get Category Command Names
    let filenames = commandFiles.files.map(
      fpath => fpath.split(path.sep).at(-1)
    )
    let dirnames = commandFiles.dirs.map(
      fpath => fpath.split(path.sep).at(-1)
    )

    if (verbose?.filenames) { msg.filenames = filenames }
    if (verbose?.dirnames)  { msg.dirnames  = dirnames }

    // HACK: Get basic subcommands
    // If we have an Index file, it's a Subcommand
    let hasSubcommands = filenames.contains("index.js") ||
      filenames.contains("index.json") ||
      filenames.contains("index.txt")
    if (verbose?.hasSubcommands) { msg.hasSubcommands = hasSubcommands }

    // cmdset[<server>]
    cmdset[commandCategoryName]   = { type: "basic" }
    cmddescs[commandCategoryName] = { type: "basic" }
    cmdkeys[commandCategoryName]  = { type: "basic" }

    // If we're processing a Subcommand
    if (hasSubcommands) {
      // HACK: Get advanced subcommands
      // It's a Subcommand Group if we've got dirnames
      let isSubgroup = dirnames.length > 0

      // It's just a Subcommand if we've got subAliases
      let hasSubAliases = false
      if (filenames.contains("index.js")) {
        let indexCmd = require(path.join(commandCategory,"index.js"))
        let indexCmdObj = new indexCmd(client)
        if (indexCmdObj?.subAliases) {
          hasSubAliases = true
        }
      }
      if (verbose?.isSubgroup) { msg.isSubgroup = isSubgroup }
      if (verbose?.hasSubAliases) { msg.hasSubAliases = hasSubAliases }
      // If empty, continue
      if ((filenames.length == 0) && (!isSubgroup)) { continue }

      cmdset[commandCategoryName].type    = isSubgroup ? "subgroup": "subcommand"
      cmddescs[commandCategoryName].type  = isSubgroup ? "subgroup": "subcommand"
      cmdkeys[commandCategoryName].type   = isSubgroup ? "subgroup": "subcommand"

      if (isSubgroup) {
        // We're a subcommand group
        if (!globalFuncs.empty(commandFiles.files)) {
          cmdset[commandCategoryName].commands = {}
          cmddescs[commandCategoryName].commands = {}
          cmdkeys[commandCategoryName].commands = {}
          let fileRes = await scanFiles(
            client,
            {
              cmdset,
              cmddescs,
              cmdkeys,
              commandCategoryName,
              isSub: isSubgroup
            },
            commandFiles.files
          )
          cmdset = fileRes[0]
          cmddescs = fileRes[1]
          cmdkeys = fileRes[2]
          messages = messages.concat(fileRes[3])
        }

        if (!globalFuncs.empty(commandFiles.dirs)) {
          cmdset[commandCategoryName].groups = {}
          cmddescs[commandCategoryName].groups = {}
          cmdkeys[commandCategoryName].groups = {}
          let dirRes = await scanDirs(
            client,
            {
              cmdset,
              cmddescs,
              cmdkeys,
              commandCategoryName,
              msg,
              verbose
            },
            commandFiles.dirs
          )
          cmdset = dirRes[0]
          cmddescs = dirRes[1]
          cmdkeys = dirRes[2]
          messages = messages.concat(dirRes[3])
        }

        // Command
        for (let [cmdName, cmdData] of Object.entries(cmdset)) {
          // messages.push(` ${await client.getEmoji('types.bot')} CmdName:      ${cmdName}`)
          // messages.push(` Groups: ${JSON.stringify(groups)}`)
          let newCommand = new SlashCommandBuilder()
            .setName(cmdName)
            .setDescription(cmdData?.description ?? cmdName)

          // Subcommands
          for (let [subCmdName, subCmdData] of Object.entries(cmdData.commands)) {
            // messages.push(`  ${await client.getEmoji('types.user')} SubCmdName:  ${subCmdName}`)
            let subcmd = new SlashCommandSubcommandBuilder()
              .setName(subCmdName)
              .setDescription(subCmdData?.description ?? subCmdName)
            if (subCmdData?.options) {
              for (let option of subCmdData?.options) {
                subcmd = await add_option(subcmd, option)
              }
            }
            newCommand.addSubcommand(subcmd)
          }
          // Subcommand Groups
          for (let [grpName, grpData] of Object.entries(cmdData?.groups)) {
            // messages.push(`  ${await client.getEmoji('types.role')} GrpName:     ${grpName}`)
            // messages.push(`  SubCmds: ${JSON.stringify(subcmds)}`)
            let subGrp = new SlashCommandSubcommandGroupBuilder()
              .setName(grpName)
              .setDescription(grpData?.description ?? grpName)
            for (let [subCmdName, subCmdData] of Object.entries(grpData.commands)) {
              // messages.push(`   ${await client.getEmoji('types.user')} SubCmdName: ${subCmdName}`)
              let subcmd = new SlashCommandSubcommandBuilder()
                .setName(subCmdName)
                .setDescription(subCmdData?.description ?? subCmdName)
              if (subCmdData?.options) {
                for (let option of subCmdData?.options) {
                  subcmd = await add_option(subcmd, option)
                }
              }
              subGrp.addSubcommand(subcmd)
            }
            newCommand.addSubcommandGroup(subGrp)
          }

          let [thisResult, thisMessages] = await newRegisterCommand(
            client,
            newCommand,
            commandsManager,
            applicationCommands
          )
          result = thisResult
          messages.push(...thisMessages)
        }
      } else {
        // We're just a subcommand
        if (!globalFuncs.empty(commandFiles.files)) {
          cmdset[commandCategoryName].commands = {}
          cmddescs[commandCategoryName].commands = {}
          cmdkeys[commandCategoryName].commands = {}
          let fileRes = await scanFiles(
            client,
            {
              cmdset,
              cmddescs,
              cmdkeys,
              commandCategoryName,
              isSub: true
            },
            commandFiles.files
          )
          cmdset = fileRes[0]
          cmddescs = fileRes[1]
          cmdkeys = fileRes[2]
          messages = messages.concat(fileRes[3])

          let cmdParts = {
            name: commandCategoryName,
            category: commandCategoryName
          }
          if (!globalFuncs.empty(cmdset[cmdParts.name]?.commands)) {
            cmdParts.options = []
            for (let [subCmdName, subCmdData] of Object.entries(cmdset[cmdParts.name].commands)) {
              cmdParts.options.push(
                {
                  name: subCmdName,
                  description: subCmdData?.description,
                  options: subCmdData?.options,
                  type: ApplicationCommandOptionType.Subcommand
                }
              )
            }
          }
          let [thisResult, thisMessages] = await newRegisterCommand(
            client,
            cmdParts,
            commandsManager,
            applicationCommands
          )
          result = thisResult
          messages.push(...thisMessages)
        }
      }
      if (verbose?.cmdset)    { messages.push(JSON.stringify(cmdset)) }
      if (verbose?.cmddescs)  { messages.push(JSON.stringify(cmddescs)) }
      if (verbose?.cmdkeys)   { messages.push(JSON.stringify(cmdkeys)) }
    } else {
      // If empty, continue
      if ((filenames.length == 0) && (dirnames.length == 0)) { continue }

      // If we're processing a basic folder
      // cmdset[<fun>]
      cmdset[commandCategoryName].commands    = { type: "basic" }
      cmddescs[commandCategoryName].commands  = { type: "basic" }
      cmdkeys[commandCategoryName].commands   = { type: "basic" }
      let fileRes = await scanFiles(
        client,
        {
          cmdset,
          cmddescs,
          cmdkeys,
          commandCategoryName,
          isSubgroup: false
        },
        commandFiles.files
      )
      cmdset = fileRes[0]
      cmddescs = fileRes[1]
      cmdkeys = fileRes[2]
      messages.push(...fileRes[3])

      for (let [cmdName, cmdParts] of Object.entries(cmdset[commandCategoryName].commands)) {
        if (cmdName == "type") { continue }
        cmdParts.name = cmdName
        // cmdParts.type = "basic"
        let [thisResult, thisMessages] = await newRegisterCommand(
          client,
          cmdParts,
          commandsManager,
          applicationCommands
        )
        result = thisResult
        messages.push(...thisMessages)
      }

      if (verbose?.cmdset)  { messages.push(JSON.stringify(cmdset)) }
      if (verbose?.cmddescs) { messages.push(JSON.stringify(cmddescs)) }
      if (verbose?.cmdkeys) { messages.push(JSON.stringify(cmdkeys)) }
      if (!globalFuncs.empty(msg)) {
        messages.push(JSON.stringify(msg,null,2))
      }
    }
    if (!globalFuncs.empty(msg)) {
      messages.push(JSON.stringify(msg,null,2))
    }
  }

  // messages.push(Object.keys(client.commands))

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
  let commandsManager = null
  let applicationCommands = null

  try {
    const testGuildID = process.env.GUILD_ID
    // const localCommands = await getLocalCommands(client)
    const localCommands = client.commands

    if (isDevelopment) {
      const testGuild = await getters.getCache(client, client, "guilds", testGuildID)
      if (!testGuild) {
        messages.push(`${await client.getEmoji("results.fail")} Test guild not found: ${testGuildID}`)
        return [result, messages]
      }
      messages.push(`${await client.getEmoji("environments.devText")} Running in development mode. Registering Guild Commands to: ${mentionFuncs.guildMention(testGuild.name, testGuildID, { showID: true, textOnly: true, oneLine: true })}`)
      commandsManager = testGuild.commands
    } else {
      messages.push(`${await client.getEmoji("environments.prodText")} Running in production mode. Registering Global Commands.`)
      commandsManager = client.application.commands
    }

    applicationCommands = await commandsManager.fetch()

    for (let cmdPath of [
      [ "src", "commands" ]
    ]) {
      let [thisResult, thisMessages] = await scanCommands(
        client,
        commandsManager,
        applicationCommands,
        cmdPath
      )
      result = thisResult
      messages = messages.concat(thisMessages)
    }

    messages.push(`${await client.getEmoji("results.success")} Registration completed of ${cmdCount} commands`)
    for (let [statusType, commands] of Object.entries(statuses)) {
      messages.push(await client.getEmoji(`actions.${statusType}`) + " " + statusType.ucfirst())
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
    messages.push(`${await client.getEmoji("results.fail")} Registration error: ${error.stack}`)
    result = true
  }

  return [result, messages]
}
