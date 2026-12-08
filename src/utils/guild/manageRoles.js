const { MessageReaction, User, hyperlink } = require('discord.js')
const { RookMessage } = require('../../classes/objects/rmessage.class')
// Rook-branded Client
const { RookClient } = require('../../classes/objects/rclient.class')
const timeConversion = require('../../utils/formatters/timeConversion')
const mentionFuncs = require('../../utils/formatters/mentions')
const dbFuncs = require('../../utils/db/dbFuncs')
const getters = require('../../utils/guild/getters')
const moment = require('moment')

/**
 * Logs edited messages from the server.
 * @param {RookClient} client
 * @param {MessageReaction} reaction
 * @param {User} user
 */
const manageRoles = async (client, reaction, user, mode="add", logging=false) => {
  let result = false
  let messages = []

  if (reaction.partial) {
    reaction = await reaction.fetch()
  }

  let message = reaction.message
  if (message.partial) {
    message = await message.fetch()
  }

  let guild = await getters.getGuild(client, message)

  // DB
  let rrsRes = await dbFuncs.getDB(
    guild.id,
    "rrs"
  )
  let rrs = rrsRes[0]
  // messages.push(...rrsRes[1])
  // /DB

  if (!rrs) {
    // messages.push(`${await client.getEmoji("results.fail")} Reaction Roles not found for ${mentionFuncs.guildMention(guild.name, guild.id, { showID: true, oneLine: true, textOnly: true })}`)
    return [result, messages]
  }

  if (!rrs[message.id]) {
    // messages.push(
    //   (await client.getEmoji("responses.warning"))   + ": " +
    //   "Message" + (await client.getEmoji("responses.no"))  + ": " +
    //   `${message.guild.name}/${message.channel.name}/${user.username}/${reaction.emoji.name}`
    // )
    return [result, messages]
  }
  if (!rrs[message.id][reaction.emoji.name]) {
    // messages.push(
    //   (await client.getEmoji("responses.warning"))   + ": " +
    //   "Message" + (await client.getEmoji(["responses.yes"]))  + " " +
    //   "Emoji"   + (await client.getEmoji(["responses.no"]))  + ": " +
    //   `${message.guild.name}/${message.channel.name}/${user.username}/${reaction.emoji.name}`
    // )
    await reaction.remove()
    return [result, messages]
  }

  let logRole = false
  if (!reaction.me) {
    await reaction.react()
    for (let emojiName of Object.keys(rrs[message.id])) {
      if (emojiName.includes("#")) {
        if (emojiName == "#log" || emojiName == "log") {
          logRole = rrs[message.id][emojiName]
        }
        continue
      }

      let emoji = await getters.getCachedEmoji(client, guild, emojiName)

      if (!emoji) {
        emoji = emojiName
      }

      let reacted = await message.reactions.resolve(emoji)?.me
      if (!reacted) {
        try {
          await message.react(emoji)
        } catch (error) {
          messages.push(emojiName,emoji,error)
          return [result, messages]
        }
      }
    }
  }

  let roleName = rrs[message.id][reaction.emoji.name]
  if (typeof roleName == "object") {
    if (roleName["log"]) {
      logRole = roleName["log"]
    }
    if (roleName["role"]) {
      roleName = roleName["role"]
    }
  }

  let role = await getters.getCachedRole(client, guild, roleName)
  // console.log(role)

  if(!role) {
    return [result, messages]
  }

  messages.push(
    (await client.getEmoji(`actions.${mode.toLocaleLowerCase()}`)) + ": " +
    "Message" + (await client.getEmoji("responses.yes"))  + " " +
    "Emoji"   + (await client.getEmoji("responses.yes"))  + ": " +
    `${message.guild.name}/${message.channel.name}/${user.username}/${reaction.emoji.name} /@${role.name}`
  )

  let guildMember = await getters.getCachedMember(client, guild, user.id)
  if (mode == "add") {
    guildMember.roles.add(role)

    // if admin, cycle through reactions on this post
    //  for each reaction, cycle through users who reacted
    //   for each user, assign the role, just in case
    // Get list of roles
    if (false) {
      let rolesDB = {}
      let dbRes = await dbFuncs.getDB(
        guild.id,
        "roles"
      )
      rolesDB = dbRes[0]
      let newMessages = dbRes[1]
      messages = messages.concat(newMessages)

      if (rolesDB) {
        // Get Admin roles
        let ADMIN_ROLES = rolesDB["admin"]
        if (await guildMember.roles.cache.some(r=>ADMIN_ROLES.includes(r.name))) {
          // We're an Admin
          // messages.push("   We're an Admin!")
          for (let [rName, thisReaction] of await message.reactions.cache) {
            // Cycle through reactions
            if (rName.length > 10) {
              rName = thisReaction.emoji.name
            }
            // messages.push(`    Re: ${rName}`)
            for (let [uName, thisUser] of await thisReaction.users.cache) {
              // Cycle through users
              // messages.push(`     Us: ${thisUser.tag}`)
              let thisMember = await getters.getCachedMember(client, guild, thisUser.id)
              if (thisMember) {
                // If this user doesn't have this role
                let thisRole = rrs[message.id][rName]
                if (typeof thisRole == "object") {
                  thisRole = thisRole["role"]
                }
                // messages.push(`      Ro: ${thisRole}`)
                thisRole = await getters.getCachedRole(client, guild, thisRole)
                if (thisRole) {
                  if (! await getters.getCachedRole(client, thisMember, thisRole.name)) {
                    thisMember.roles.add(thisRole)
                  }
                }
              }
            }
          }
        }
      }
    }
  } else if (mode == "remove") {
    guildMember.roles.remove(role)
  }

  result = true

  return [result, messages]
}

module.exports = manageRoles
