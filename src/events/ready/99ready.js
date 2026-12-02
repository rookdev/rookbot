// @ts-nocheck
module.exports = async (client, interaction) => {
  let result = false
  let messages = []

  messages.push(`${await client.getEmoji(['platforms',client.platform])} ${client.platform.ucfirst()} as '${client.user?.tag || client.user.username}' is ready!`)

  return [result, messages]
}
