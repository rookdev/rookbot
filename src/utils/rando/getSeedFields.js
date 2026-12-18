// Formatters
const { inlineCode, hyperlink } = require('discord.js')
const fileFuncs = require('../../utils/fs/fileFuncs')
// Use Discord HammerTime
const timeFormat = require('../formatters/timeFormat')
// Decode slugIDs
const { decode } = require('slugid')
// Canned Emojis
const emojis = require('../../dbs/emojis.json')
const moment = require('moment')

function isValidURLFromDomain(input, domain) {
  let valid = false

  if (typeof domain != "object") {
    domain = [domain]
  }

  for (let pattern of domain) {
    if (!valid) {
      try {
        // Parse the input string as a URL
        const url = new URL(input)

        // Check if the hostname and protocol match the expected pattern
        const expectedUrl = new URL(pattern)
        valid = (url.hostname === expectedUrl.hostname)
      } catch (error) {
        // If URL constructor throws, the input is not a valid URL
        valid = false
      }
    }
  }

  return valid
}

module.exports = async (hashID, gameID="z3r", permalinkURL="") => {
  let messages = []
  let fields = [
    [
      {
        name: "Error",
        value: "No Data found!"
      }
    ]
  ]

  if (
    (!hashID) ||
    (hashID == "") ||
    (hashID == "null") ||
    (`${hashID}` == "null")
  ) {
    // Need a HashID
    return [
      [
        {
          name: "Error",
          value: "No HashID sent!"
        }
      ]
    ]
  }

  if (
    (!gameID) ||
    (gameID == "") ||
    (gameID == "null") ||
    (`${gameID}` == "null")
  ) {
    // Need a GameID
    return [
      [
        {
          name: "Error",
          value: "No GameID sent!"
        }
      ]
    ]
  }

  let slugID = ""

  let randoSeedTitles = fileFuncs.getAFile(
    [
      "src",
      "dbs",
      "randos"
    ],
    "titles.json"
  )

  fields = []
  let rData = fileFuncs.getAFile(
    [
      "src",
      "dbs",
      "randos"
    ],
    `${gameID}.json`
  )

  if (!rData?.rando?.fields) {
    // Need a Rando Fields Defn
    return [
      [
        {
          name: "Error",
          value: `No Fields Definition for '${gameID}' !`
        }
      ]
    ]
  }

  let sources = {}
  let check = null

  for (let [sKey, sData] of Object.entries(rData["rando"]["fields"]["sources"])) {
    if (
      sData["url"].includes("[") ||
      sData["url"].includes("]") ||
      sData["url"].includes("seeddata.")
    ) {
      let urlParts = sData["url"].split(".")
      let urlObj = urlParts.shift()
      let urlSub = urlParts.join(".")
      let evalCheck = `sources["${urlObj}"]`
      if (urlSub != "") {
        evalCheck += `.${urlSub}`
      }
      check = eval(evalCheck)
      sources[sKey] = check
      let isJSON = false
      try {
        isJSON = JSON.parse(sources[sKey])
      } catch(err) {
        // do nothing
      }
      if (isJSON) {
        sources[sKey] = JSON.parse(sources[sKey])
      }
    } else {
      if (
        (sData["url"].indexOf("<hash>") > -1) ||
        (sData["url"].indexOf("%3Chash%3E") > -1)
      ) {
        let srcURL = sData["url"]
        // if (permalinkURL != "") {
        //   srcURL = new URL(sData["url"])
        //   let prmURL = new URL(permalinkURL)
        //   srcURL = srcURL.href.replace(
        //     srcURL.origin,
        //     prmURL.origin
        //   )
        // }
        if (hashID == "SSNQEbLqfcJRlUlr") {
          sources[sKey] = await fileFuncs.getAFile(
            [
              "src",
              "dbs",
              "randos",
              "seeds",
              "z1m1z3m3"
            ],
            hashID + ".json"
          )
          // console.log(Object.keys(sources[sKey]))
        } else {
          sources[sKey] = await fileFuncs.getAURL(
            srcURL.replace("<hash>",hashID).replace("%3Chash%3E",hashID),
            "json"
          )
        }
      } else if (sData["url"].indexOf("<slugid>") > -1) {
        try {
          slugID = decode(hashID).replaceAll("-",'')
        } catch (e) {
          messages.push(
            [
              sData["url"],
              hashID,
              e.stack
            ].join("\n")
          )
        }
        sources[sKey] = await fileFuncs.getAURL(
          sData["url"].replace("<slugid>",slugID),
          "json"
        )
      }
      check = false
      if (sources[sKey]) {
        if (sources[sKey][sData["check"]]) {
          check = sources[sKey][sData["check"]]
        }
      }
    }
    if (!check) {
      // Hash Data not found
      return [
        [
          {
            name: "Error",
            value: "No Hash Data found!"
          }
        ]
      ]
    }
  }

  if (["sm-total"].includes(gameID)) {
    rData = fileFuncs.getAFile(
      [
        "src",
        "dbs",
        "randos"
      ],
      `z3m3.json`
    )
  }

  if (gameID == "z3maprando") {
    console.log(rData["rando"]["fields"])
  }

  for (let itemRow of rData["rando"]["fields"]["items"]) {
    let fieldRow = []
    for (let itemCell of itemRow) {
      let itemName = itemCell["name"] ?? itemCell["value"].at(-1)
      let itemValue = null
      if (typeof itemCell["value"] != "string") {
        for (let sKey of itemCell["value"]) {
          // messages.push(sKey,itemName,itemValue)
          if (!itemValue) {
            itemValue = sources[sKey]
          } else {
            itemValue = itemValue[sKey]
          }
        }
        if ([
          true,
          "true",
          "True",
          "yes",
          "Yes",
          "y",
          "Y"
        ].includes(itemValue)) {
          itemValue = emojis.check
        } else if ([
          false,
          "false",
          "False",
          "no",
          "No",
          "n",
          "N"
        ].includes(itemValue)) {
          itemValue = emojis.nocheck
        }
      } else if (itemCell["value"] == "???") {
        if (["z3r"].includes(gameID)) {
          switch(itemCell["name"]) {
            case "items":
              itemValue = ""
              itemValue += sources.hash_meta?.item_placement.ucfirst()
              itemValue += '/'
              itemValue += sources.hash_meta?.item_pool.ucfirst()
              itemValue += '/'
              itemValue += sources.hash_meta?.item_functionality.ucfirst()
              break
            case "tower/ganon":
              itemValue = ""
              itemValue += sources.hash_meta?.entry_crystals_tower + " Crystals"
              itemValue += '/'
              itemValue += sources.hash_meta?.entry_crystals_ganon + " Crystals"
              break
            case "hash_id":
              itemValue = hyperlink(
                inlineCode(sources.hash_meta?.hash),
                `http://alttpr.com/h/${sources.hash_meta?.hash}`
              )
              break
            case "generation_date":
              itemValue = timeFormat(moment.utc(sources.hash_meta?.generated).format("x"), { with: "relative" })
              break
          }
        } else if(["m3maprando"].includes(gameID)) {
          let domain = "https://maprando.com"
          if (permalinkURL.indexOf("dev.") > -1) {
            domain = "https://dev.maprando.com"
          }
          switch(itemCell["name"]) {
            case "hash_id":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}`
                          )
              break
            case "metadata":
              itemValue = hyperlink(
                            "Settings",
                            `${domain}/seed/${hashID}/data/settings.json`
                          ) + ", " +
                          hyperlink(
                            "Spoiler",
                            `${domain}/seed/${hashID}/data/spoiler.json`
                          )
              break
            case "compiled_maps":
              itemValue = `By ` +
                          hyperlink(
                            "Area",
                            `${domain}/seed/${hashID}/data/map-assigned.png`
                          ) + ", " +
                          hyperlink(
                            "Origin",
                            `${domain}/seed/${hashID}/data/map-vanilla.png`
                          )
              break
            case "visualizer":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}/data/visualizer/index.html`
                          )
              break
          }
        } else if (["z3maprando"].includes(gameID)) {
          let nums = [
            "Zero",
            "One",
            "Two",
            "Three",
            "Four",
            "Five",
            "Six",
            "Seven"
          ]
          if (sources?.data?.settings.ganons_tower_crystals) {
            let tower = sources.data.settings.ganons_tower_crystals
            // messages.push(`${gameID} Tower: ${tower}`)
            if (typeof tower == "string") {
              tower = nums.indexOf(
                tower.replace(
                  "crystals",
                  ""
                ).ucfirst()
              )
            }
          }
          if (sources?.data?.settings.ganon_crystals) {
            let ganon = sources.data.settings.ganon_crystals
            // messages.push(`${gameID} Ganon: ${ganon}`)
            if (typeof ganon == "string") {
              ganon = nums.indexOf(
                ganon.replace(
                  "crystals",
                  ""
                ).ucfirst()
              )
            }
          }
          let goal = sources["settings"]?.goal
          goal = "defeatganon"
          if (goal) {
            switch(goal) {
              case "defeatganon":
                goal = "🐗Defeat Ganon"
                break
              case "fastganon":
                goal = "🐗Fast Ganon"
                break
              case "defeatboth":
                goal = "🐗Defeat Ganon &" + "\n" + "🧠Mother Brain"
                break
              case "defeatmb":
                goal = "🧠Defeat Mother Brain"
                break
              case "fastganondefeatmotherbrain":
                goal = "🐗Fast Ganon &" + "\n" + "🧠Defeat Mother Brain"
                break
              case "alldungeonsdefeatmotherbrain":
                goal = "⚀⚂⚄⚁⚀⚀All Dungeons &" + "\n" + "🧠Defeat Mother Brain"
                break
            }
          }

          let domain = "https://z3.maprando.com"
          switch(itemCell["name"]) {
            // Fortune Teller Cost: 🪙
            case "resource_hearts":
              itemValue = ""
              itemValue += sources.data.settings.starting_state.resources.heart_capacity + '/' + sources.data.settings.starting_state.resources.heart_capacity
              break
            case "resource_bombs":
              itemValue = ""
              itemValue += sources.data.settings.starting_state.resources.bombs + '/' + sources.data.settings.starting_state.resources.bomb_capacity
              break
            case "resource_arrows":
              itemValue = ""
              itemValue += sources.data.settings.starting_state.resources.arrows + '/' + sources.data.settings.starting_state.resources.arrow_capacity
              break
            case "tower/ganon":
              itemValue = (
                sources?.data?.settings?.endgame?.ganons_tower_crystals &&
                sources.data.settings.endgame.ganons_tower_crystals &&
                sources.data.settings.endgame.ganons_tower_crystals > -1
              ) ?
              `${sources.data.settings.endgame.ganons_tower_crystals} Crystals/${sources?.data?.settings.endgame.ganon_crystals} Crystals` :
              ""
              break
            case "goal":
              itemValue = goal
              break
            case "hash_id":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}`
                          )
              break
          }
        } else if(["z3m3","sm-total"].includes(gameID)) {
          let nums = [
            "Zero",
            "One",
            "Two",
            "Three",
            "Four",
            "Five",
            "Six",
            "Seven"
          ]
          if (sources.settings?.opentower) {
            let tower = sources.settings.opentower
            // messages.push(`${gameID} Tower: ${tower}`)
            if (typeof tower == "string") {
              tower = nums.indexOf(
                tower.replace(
                  "crystals",
                  ""
                ).ucfirst()
              )
            }
          }
          if (sources.settings?.ganonvulnerable) {
            let ganon = sources.settings.ganonvulnerable
            // messages.push(`${gameID} Ganon: ${ganon}`)
            if (typeof ganon == "string") {
              ganon = nums.indexOf(
                ganon.replace(
                  "crystals",
                  ""
                ).ucfirst()
              )
            }
          }
          if (sources.settings?.opentourian) {
            let tourian = sources.settings.opentourian
            // messages.push(`${gameID} Tourian: ${tourian}`)
            if (typeof tourian == "string") {
              tourian = nums.indexOf(
                tourian.replace(
                  "bosses",
                  ""
                ).ucfirst()
              )
            }
          }
          let goal = sources["settings"]?.goal
          if (goal) {
            switch(goal) {
              case "defeatboth":
                goal = "🐗Defeat Ganon &" + "\n" + "🧠Mother Brain"
                break
              case "defeatmb":
                goal = "🧠Defeat Mother Brain"
                break
              case "fastganondefeatmotherbrain":
                goal = "🐗Fast Ganon &" + "\n" + "🧠Defeat Mother Brain"
                break
              case "alldungeonsdefeatmotherbrain":
                goal = "⚀⚂⚄⚁⚀⚀All Dungeons &" + "\n" + "🧠Defeat Mother Brain"
                break
            }
          }

          if (typeof rData.rando.permalink == "object") {
            rData.rando.permalink = rData.rando.permalink[0]
          }
          let permalinkURL = rData.rando.permalink.replace("<hash>", hashID).replace("%3Chash%3E", hashID)
          let apiURL = rData.rando.fields.sources["hash_meta"].url.replace("<slugid>", slugID)

          switch(itemCell["name"]) {
            case "goal":
              itemValue = goal
              break
            case "tower/ganon":
              itemValue = (sources["settings"]?.opentower && sources["settings"].opentower && sources["settings"].opentower > -1) ? `${sources["settings"]?.opentower} Crystals/${sources["settings"]?.ganonvulnerable} Crystals` : ""
              break
            case "tourian_open":
              itemValue = (sources["settings"]?.opentourian && sources["settings"].opentourian && sources["settings"].opentourian > -1) ? `${sources["settings"]?.opentourian} G4 Bosses` : ""
              break
            case "race_hash":
              itemValue = inlineCode(sources["hash_meta"]?.hash)
              break
            case "permalink":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            permalinkURL
                          )
              break
            case "guid_permalink":
              itemValue = hyperlink(
                            inlineCode(slugID),
                            apiURL
                          )
              break
          }
        } else if(["z1m1z3m3"].includes(gameID)) {
          switch(itemCell["name"]) {
            case "permalink":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            permalinkURL
                          )
              break
            case "generation_date":
              itemValue = timeFormat(moment.utc(sources.hash_meta?.createdAt).format("x"), { with: "relative" })
              break
          }
        } else if(["m4xfr"].includes(gameID)) {
          let domain = "https://mxfrando.com"
          if (permalinkURL.indexOf("dev.") > -1) {
            domain = "https://dev.mxfrando.com"
          }
          switch(itemCell["name"]) {
            case "seed":
              itemValue = inlineCode(sources["metadata"].seed)
              break
            case "hash":
              itemName  = "race_hash"
              itemValue = inlineCode(sources["logic"].seedHash?.join("\n"))
              break
            case "time":
              itemValue = timeFormat(moment.utc(sources["metadata"].created).format("x"), { with: "relative" })
              break
            case "permalink":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}/`
                          )
              break
            case "seed_json":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}/data/seed.json`
                          )
              break
            case "logic_json":
              itemValue = hyperlink(
                            inlineCode(hashID),
                            `${domain}/seed/${hashID}/data/logic.json`
                          )
              break
            default:
              itemValue = itemCell["value"]
              break
          }
        }
      }
      if (itemName && itemValue) {
        if (randoSeedTitles[itemName]) {
          itemName = randoSeedTitles[itemName]
        } else {
          itemName = itemName.split("_").map(x=>x.ucfirst()).join(" ")
        }
        fieldRow.push(
          {
            name: itemName,
            value: `${itemValue} `.trim().ucfirst()
          }
        )
      }
    }
    fields.push(fieldRow) 
  }

  messages = messages.filter(item=>item !== "")
  if (messages.length) {
    console.log(messages.join("\n"))
  }
  
  return fields
}
