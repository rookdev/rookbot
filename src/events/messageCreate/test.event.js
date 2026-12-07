const getLocalCommands = require("../../utils/client/getLocalCommands")
const globalFuncs = require('../../utils/primitives/globalFuncs')
const getters = require('../../utils/guild/getters')

module.exports = async (client, message) => {
  let result = false
  let messages = []

  if (globalFuncs.isFluxer(client)) {
    if (message.content.charAt(0) == "/") {
      let coptions = {}
      let cmdString = message.content.substring(1)
      let cmdArgs = cmdString.split(" ")
      let cmdName = cmdArgs.shift()
      cmdArgs = cmdArgs.join(" ")
      let cmdOptions = cmdArgs.matchAll(/(\S+):((?:\S|[ ](?!\S+:))+)/g)
      if (cmdOptions) {
        cmdOptions = [...cmdOptions]
        for (let cmdOption of cmdOptions) {
          coptions[cmdOption[1]] = cmdOption[2]
        }
        console.log(cmdName,coptions)
      }

      // const localCommands = await getLocalCommands(client)
      const localCommands = client.commands

      try {
        let commandObject = localCommands.find(
          cmd => cmd.name === cmdName
        )

        messages = messages.filter(item => item !== "")
        if (messages.length) {
          console.log(
            messages.map(m=>"   " + m).join("\n")
          )
          messages = []
        }

        if (commandObject) {
          result = await commandObject.execute(
            client,
            message,
            coptions
          ) 
        } else {
          message.reply(`[/]${cmdName}`)
        }
      } catch (error) {
        messages.push(`${await client.getEmoji(['results','fail'])} There was an error running this command: ${error.stack}`)
        return [result, messages]
      }
    }
  }

  return [result, messages]
}
