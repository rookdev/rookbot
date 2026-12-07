// @ts-nocheck
const { GatewayDispatchEvents, SimpleShardingStrategy } = require('discord.js')
const globalFuncs = require('../utils/primitives/globalFuncs')
const stringFuncs = require('../utils/primitives/stringFuncs')
const fileFuncs = require('../utils/fs/fileFuncs') // Get All Files
const moment = require('moment')
const path = require('path')                       // Easy filepath management

module.exports = (client) => {
  console.log(`${client.profile.emojis.emojis.platforms[client.platform]} ${client.platform.ucfirst()} Register Events Listeners`)
  // Get all folders in ./events
  const eventFolders = fileFuncs.getAllFiles(
    [
      "src",
      "events"
    ],
    "dirs"
  )

  // Cycle through folders
  for (const eventFolder of eventFolders) {
    // Get event scripts
    let eventFiles = fileFuncs.getAllFiles(eventFolder)
    // Sort event scripts
    eventFiles = eventFiles.sort()

    // Get event name based on folder
    const eventName = eventFolder.replace(/\\/g, '/').split('/').pop()

    if (client.eventNames.includes(eventName)) {
      // console.log(` ${eventName}`)
      let internalEventName = eventName
      // if (globalFuncs.isFluxer(client)) {
      //   internalEventName = GatewayDispatchEvents[eventName.ucfirst()]
      // }
      if (internalEventName) {
        // console.log(`  ${internalEventName}`)

        // onEvent
        client.on(internalEventName, async (...args) => {
          if (globalFuncs.isFluxer(client)) {
            // console.log(
            //   {
            //     eventName,
            //     internalEventName,
            //     platform: client.platform,
            //     args
            //   }
            // )
          }

          let showDateTime  = true
          let showEvent     = true
          let showScript    = true
          let firstScript   = true

          // Cycle through event scripts
          for (const eventFile of eventFiles) {
            // Skip it if it's *.off
            if (eventFile.endsWith(".off")) {
              continue
            }

            // console.log(` ${eventFile}`)

            let handled = false
            let eventObject = null
            try {
              eventObject = require(eventFile)
            } catch (error) {
              console.log(` ${eventFile}`)
              console.log(error.stack)
            }

            if (eventObject) {
              if (eventObject?.name) {
                if (eventObject.name.includes("Event")) {
                  // Handle OOP
                  // console.log(`    /${eventFile.split(path.sep).at(-1)}: ${eventObject.name}`)
                  let evt = new eventObject(client)
                  let result = await evt.execute(client, ...args)
                  handled = true
                }
              }
            }

            if (!handled) {
              // Handle inline
              let result = false
              let messages = []
              if (args) {
                try {
                  [result, messages] = await eventObject(client, ...args) // Pass all arguments to the event function
                } catch (error) {
                  // messages.push(`Args: ${JSON.stringify(args)}`)
                  // messages.push(`${await client.getEmoji(['responses','bad'])}${error.stack}`)
                }
              } else {
                try {
                  [result, messages] = await eventObject(client) // Pass all arguments to the event function
                } catch (error) {
                  messages.push(`${await client.getEmoji(['responses','bad'])}${error.stack}`)
                }
              }

              /**
               * Don't push these notifications to console for:
               *  interactionCreate
               *  messageUpdate
               */
              if (
                [
                  "interactionCreate",
                  "presenceUpdate"
                ].includes(eventName)
              ) {
                // messages = []
              }

              if (messages.length) {
                if (showDateTime && showScript && firstScript) {
                  // Print DateTime
                  let now = moment.utc()
                  let dateStamp = ""
                  now.utc()
                  dateStamp += now.format()
                  dateStamp += " | "
                  now.local()
                  dateStamp += now.format()
                  console.log(dateStamp)
                  showDateTime = false
                }
                if (showEvent && showScript && firstScript) {
                  // Print Platform
                  console.log(` ${await client.getEmoji(['platforms',client.platform])} Platform: ${client.platform.ucfirst()}`)
                  // Print eventName
                  console.log(`  Event: ${eventFolder.split(path.sep).at(-1)}`)
                  showEvent = false
                }
                if (showScript) {
                  // Print scriptName
                  console.log(`   Script: ${eventFile.split(path.sep).at(-1)}`)
                }
                console.log(
                  messages.map(m=>"    " + m).join("\n")
                )
              }
            }
          }
        })
      }
    }
  }
}
