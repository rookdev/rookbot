const { inlineCode } = require('discord.js')
const { ModCommand } = require('../../classes/command/modcommand.class')
const timeConversion = require('../../utils/formatters/timeConversion')
const mentionFuncs = require('../../utils/formatters/mentions')
const timeFormat = require('../../utils/formatters/timeFormat')
const moment = require('moment')

module.exports = class GuildBoostsCommand extends ModCommand {
  constructor(client) {
    let comprops = {
      name: "guildboosts",
      category: "mod",
      description: "Guild Boosts",
      flags: {
        domain: [
          "guild"
        ]
      }
    }
    let props = {
      title: {
        text: "Guild Boosts"
      }
    }
    super(
      client,
      {...comprops},
      {...props}
    )
  }

  async action(client, interaction, coptions={}) {
    let interactionGuild = await this.getGuild(client, interaction)
    if (!interactionGuild) {
      this.error = true
      this.props.description = "Command must be run in guild."
      return false
    }

    this.props.description = []
    let boostRole = interactionGuild.roles.premiumSubscriberRole
    if (boostRole) {
      let boosters = boostRole.members
      if (boosters) {
        for (let [memberId, member] of boosters) {
          let premiumDateTime       = moment.utc(member.premiumSinceTimestamp)
          let nowDateTime           = moment.utc()
          let premiumExpiryDateTime = moment(premiumDateTime).add(30, "days")
          let expiryDurationStr     = null
    
          let discYears = 2026-2015
          let maxMonths = discYears * 12
          for (let i = 1; i <= maxMonths; i++) {
            if (premiumExpiryDateTime.unix() < nowDateTime.unix()) {
              premiumExpiryDateTime.add(30, "days")
            } else {
              break
            }
          }
    
          if (premiumDateTime && premiumExpiryDateTime) {
            expiryDurationStr = timeConversion(
              moment.duration(
                Math.abs(
                  nowDateTime.diff(
                    premiumExpiryDateTime
                  )
                )
              )
            )
          }
          this.props.description.push(mentionFuncs.userMention(member.id))
          this.props.description.push(inlineCode('+') + timeFormat(premiumDateTime.format("x")))
          this.props.description.push(inlineCode('-') + timeFormat(premiumExpiryDateTime.format("x")))
          this.props.description.push(inlineCode('~') + expiryDurationStr)
          this.props.description.push("")
        }
      }
    }
  }
}
