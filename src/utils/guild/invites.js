const { AuditLogEvent, Collection } = require('discord.js')
const globalFuncs = require('../primitives/globalFuncs')
const getters = require('./getters')

async function printMessages(messages) {
  if (!globalFuncs.empty(messages)) {
    console.log(messages.join("\n"))
  }
}
async function hasVanity(guild) {
  // Check to see if vanity data is set
  return guild?.features?.contains("VANITY_URL")
}
async function buildVanity(guild) {
  // Package vanity in keyed hash with code & uses
  // Return null if no vanity data
  let newVanity = null

  if (await this.hasVanity(guild)) {
    newVanity = {}
    let vanityData = await guild.fetchVanityData()
    let uses = vanityData.uses
    newVanity[guild.vanityURLCode] = {
      code: guild.vanityURLCode,
      uses: uses
    }
  }

  return newVanity
}
async function extractVanity(vanity) {
  // Pull apart vanity package and return just code & uses
  // Return null if no vanity data
  let bareVanity = null
  
  if (vanity) {
    bareVanity = vanity[Object.keys(vanity)[0]]
  }

  return bareVanity
}
async function getVanity(client, guildId) {
  // Grab cached vanity data
  // Return null if no vanity data
  let vanity = {}
  vanity = client.invites.vanity.get(guildId)
  if (!globalFuncs.empty(vanity)) {
    vanity = await this.extractVanity(vanity)
  }

  return vanity
}
async function updateInvites(client, guildId) {
  // Update normal invites
  // Update vanity invite
  let messages = []

  // Load Guild from client cache
  // messages.push(`Loading Guild ID: [${guildId}]`)
  let guild = await getters.getCachedGuild(client, guildId)
  if (!guild) {
    messages.push(` Guild not Found!`)
    return [false, messages]
  }

  // Get cached normal invite data
  // Get new normal invite data
  // messages.push(`Getting Invite Data for: '${guild?.name}'`)
  let cachedInvites = client.invites.normal.get(guildId)
  let newInvites    = await guild.invites.fetch()
  // FIXME: Standardize invites packages
  if (newInvites) {
    let reducedInvites = newInvites
      .valueOf()
      .map(
        i => {
          return {
            code:         i.code,
            channelName:  i.channel.name,
            inviterId:    i.inviterId,
            maxUses:      i.maxUses,
            uses:         i.uses
          }
        }
      )
    let newInvitesHash = Object.fromEntries(
      reducedInvites.map(i => [i.code, i])
    )

    // If there's data left over
    if (!globalFuncs.empty(newInvitesHash)) {
      // Set new normal invite data to cache
      client.invites.normal.set(guildId, newInvitesHash)
      // messages.push(guildId, JSON.stringify(newInvitesHash))
    } else {
      // messages.push(`New Invites not Hashed!`)
    }
  } else {
    messages.push(` New Invites Not Fetched!`)
  }

  // Get new vanity data
  // messages.push(`Getting Vanity Invite Data for: '${guild?.name}'`)
  let newVanity = await this.buildVanity(guild)
  if (newVanity) {
    // Get cached vanity uses
    let cachedUses  = await this.extractVanity(client.invites.vanity.get(guildId))?.uses  ?? 0
    // Get new vanity uses
    let newUses     = await this.extractVanity(newVanity)?.uses                           ?? 0
    // If they're both zero, save it
    let initialize  = (cachedUses == 0) && (newUses == 0)
    // If there's a new use, save it
    let newUse      = (cachedUses < newUses)
    if (initialize || newUse) {
      client.invites.vanity.set(guildId, newVanity)
      if (initialize) {
        // messages.push(`Initialize Vanity!`)
      } else if (newUse) {
        messages.push(` New Vanity Use!`)
      }
      // messages.push(guildId, JSON.stringify(newVanity))
    }
  } else {
    // messages.push(`No Vanity Data for: '${guild?.name}'!`)
  }

  return [true, messages]
}
async function initializeInvites(client) {
  // Create invites bucket in client object
  // Create normal invites bucket
  // Create vanity invite bucket
  let messages = []

  // Get all client guilds
  // messages.push(`Getting Guilds for Client!`)
  let guilds = await getters.getProp(client, client, "guilds")

  if (!guilds) {
    messages.push(` Client Guilds not found!`)
    return [false, messages]
  }

  let guildsCache = await guilds.cache
  if (!guildsCache) {
    messages.push(` Guilds Cache not found!`)
    return [false, messages]
  }

  // Create invites bucket
  client.invites = {
    normal: new Collection(),
    vanity: new Collection()
  }

  for (let [guildId, guildData] of guildsCache) {
    // messages.push(`Initializing Guild: '${guildData?.name}' [${guildId}]`)
    // Create normal invites bucket
    client.invites.normal.set(guildId, [])
    // Create vanity invite bucket
    client.invites.vanity.set(guildId, [])
    // Run update script
    try {
      let updated = await this.updateInvites(client, guildId)
      messages.push(" " +
        JSON.stringify(
          {
            id: guildId.padStart(20),
            normal: Object.keys(client.invites.normal.get(guildId)).length,
            vanity: Object.keys(client.invites.vanity.get(guildId)).length,
            name: guildData.name
          }
        )
      )
      // if (guildData.name == "Rookbot Sandbox") {
      //   messages.push(" " +
      //     JSON.stringify(Object.values(client.invites.normal.get(guildId)))
      //   )
      // }
    } catch (error) {
      messages.push(` Error Updating: '${guildData?.name}' [${guildId}]`)
      messages.push(error.stack)
      await this.printMessages(messages)
    }
  }

  return [true, messages]
}
async function findUsedInvite(client, newMember) {
  // Find used invite
  // If a bot, sift through audit logs
  // If not a bot, find increased uses between invite cache & new invite snapshot
  let messages = []

  let usedInvite = null

  if (!client?.invites) {
    messages.push(`Invites not registered yet`)
    return [usedInvite, messages]
  }

  let guild = await getters.getGuild(client, newMember)

  if (client.user.id === newMember.id) {
    // Take NotABot Path
    // newMember.user.bot = false
  }

  if (newMember) {
    // messages.push(`Got a Member`)
    if (newMember?.user?.bot) {
      // messages.push(`Member is a Bot`)
      // if a bot
      if (client.user.id === newMember.id) {
        // messages.push(`Must be Emit Event; using Canned Invite`)
        usedInvite = {
          code:         "snafubarmoozippers",
          channelName:  "bot-testing",
          inviterId:    client.user.id,
          maxUses:      100,
          uses:         1
        }
      }

      if (!usedInvite) {
        // sift through audit logs to find Bot Add event
        let auditLogs = await guild
          .fetchAuditLogs(
            {
              type: AuditLogEvent.BotAdd
            }
          )
        if (auditLogs) {
          // messages.push(`Got BotAdd Audit Logs`)
          // Get latest log
          let latestLog = auditLogs.entries.first()
          if (latestLog) {
            // messages.push(`Got Latest Log`)
            // Get member added from log
            let target = null
            target = latestLog?.target
            if (target?.partial) {
              target = await target.fetch()
            }
            // If member being checked matches this log
            // messages.push(`Member: ${newMember.id}, Audit Target: ${target.id}`)
            if (newMember?.id === target?.id) {
              // Get who invited this member (executor)
              let inviter = null
              inviter = latestLog?.executor
              if (inviter?.partial) {
                inviter = await inviter.fetch()
              }
  
              // messages.push(`Inviter: ${inviter.tag}`)
  
              // Set inviter
              usedInvite = {
                inviterId: inviter.id
              }
            }
          }
        }
      }
    } else {
      // messages.push(` Member is not a Bot`)
      // if not a bot
      // get invites cache
      // update invites cache
      // compare normal invites & vanity invite
      let cachedInvites = client.invites.normal.get(guild.id)
      let currentVanity = client.invites.vanity.get(guild.id)
      await this.updateInvites(client, guild.id)

      let newInvites  = client.invites.normal.get(guild.id)
      let newVanity   = client.invites.vanity.get(guild.id)

      if (client.user.id === newMember.id) {
        // Take Vanity Path
        // if (!globalFuncs.empty(newVanity)) {
        //   newVanity[Object.keys(newVanity)[0]].uses += 1
        // } else {
        //   currentVanity = {
        //     gitrook: {
        //       code: "gitrook",
        //       inviterId: newMember.guild.ownerId,
        //       uses: 0
        //     }
        //   }
        //   newVanity = {
        //     gitrook: {
        //       code: "gitrook",
        //       inviterId: newMember.guild.ownerId,
        //       uses: 1
        //     }
        //   }
        // }

        // Take Normal Path
        if (!globalFuncs.empty(newInvites)) {
          // newInvites[Object.keys(newInvites)[0]].uses += 1
        }
      }

      // Check vanity invite
      if (!globalFuncs.empty(newVanity)) {
        // messages.push(` Checking Vanity Invite`)
        // Get cached vanity uses
        let cachedUses  = (await this.extractVanity(currentVanity))?.uses ?? 0
        // Get new vanity uses
        let newUses     = (await this.extractVanity(newVanity))?.uses     ?? 0
        // If there's a new use, it's probably it
        let newUse      = (cachedUses < newUses)

        if (newUse) {
          usedInvite = {
            guildName:  guild.name,
            code:       (await this.extractVanity(newVanity))?.code,
            inviterId:  guild.ownerId,
            uses:       newUses
          }
          messages.push(` Used Vanity Invite: ${JSON.stringify(usedInvite)}`)
        }
      }
      if (!usedInvite) {
        // messages.push(` Checking Normal Invites`)
        // Check normal invites
        if (cachedInvites && newInvites) {
          usedInvite = Object.values(newInvites).find(
            i => cachedInvites[i.code]?.uses < i?.uses
          )
        }
        if (!usedInvite) {
          messages.push(` Didn't find increased Normal Invite`)
        } else {
          messages.push(` Used Normal Invite: ${JSON.stringify(usedInvite)}`)
        }
      }
    }
  }

  // return used invite data
  return [usedInvite, messages]
}
async function addInvite(client, guildId, invite) {
  // Add an invite when one's created
  let messages = []
  if (!client?.invites?.normal) {
    messages.push(`Normal Invites Cache not saved yet for '${guildId}'!`)
    return [false, messages]
  }
  let currentInvites = client.invites.normal.get(guildId)
  let newInvite = {
    code:         invite.code,
    channelName:  invite.channel.name,
    inviterId:    invite.inviterId,
    maxUses:      invite.maxUses,
    uses:         invite.uses
  }
  currentInvites[invite.code] = newInvite
  client.invites.normal.set(guildId, currentInvites)
  // messages.push(`Add Invite to Client Cache: ${JSON.stringify(newInvite)}`)
  return [true, messages]
}
async function deleteInvite(client, guildId, invite) {
  // Delete an invite when one's deleted
  let messages = []
  if (!client?.invites?.normal) {
    messages.push(`Normal Invites Cache not saved yet for '${guildId}'!`)
    return [false, messages]
  }
  let currentInvites = client.invites.normal.get(guildId)
  if (invite.code in currentInvites) {
    delete currentInvites[invite.code]
    client.invites.normal.set(guildId, currentInvites)
    // messages.push(`Delete Invite from Client Cache: '${invite.code}'`)
    return [true, messages]
  }
  return [false, messages]
}

module.exports = {
  printMessages,      // (messages)
  hasVanity,          // (guild)
  buildVanity,        // (guild)
  extractVanity,      // (vanity)
  getVanity,          // (client, guildId)
  updateInvites,      // (client, guildId)
  initializeInvites,  // (client)
  findUsedInvite,     // (client, newMember)
  addInvite,          // (client, guildId, invite)
  deleteInvite        // (client, guildId, invite)
}
