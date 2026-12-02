// @ts-nocheck

const inviteFuncs = require('../../utils/guild/invites')

module.exports = async (client) => {
  let result = false
  let messages = []

  messages.push(`Registering Invites`)
  let inviteRes = await inviteFuncs.initializeInvites(client)
  result = inviteRes[0]
  messages.push(...inviteRes[1])
  // console.log(client.invites.normal.valueOf())
  // console.log(client.invites.vanity.valueOf())

  return [result, messages]
}
