async function getProfileData(section=null, subsection=null, library=null) {
  let ret = null

  if (!section) { return ret }

  let profileSection = library[section]
  if (!profileSection) { return ret }

  ret = profileSection

  if (!subsection) { return ret }
  let profileSubsection = profileSection[subsection]

  if (!profileSubsection) { return ret }
  ret = profileSubsection

  return ret
}
async function getEmoji(sector=null, name=null, library=null) {
  let emoji = null

  if (!sector)  { return emoji }
  if (!library) {
    if (name) {
      library = name
      name = null
    }
  }
  if (!name)    {
    if ((typeof sector == "string") && sector.contains('.')) {
      name    = sector.split('.')[1]
      sector  = sector.split('.')[0]
    }
    if (
      (typeof sector == "object") &&
      (Object.keys(sector).length == 2)
    ) {
      name    = sector[1]
      sector  = sector[0]
    }
    if (!sector) {
      return emoji
    }
    if (!name) {
      return emoji
    }
  }

  let emojis = library
  // FIXME: Promote when moving emojis within db file
  emojis = emojis.emojis

  let emojiSet = emojis[sector]

  if (!emojiSet) { return emoji }
  emoji = emojiSet[name]

  return emoji
}
async function getEmojis(emojis, library=null) {
  let ret = []

  for (let emoji of emojis) {
    ret.push(await getEmoji(emoji, library))
  }

  return ret.join(" ")
}
async function getTernary(test=false, yes=null, no=null) {
  return (test ? yes : no)
}
async function getCheck(test=false, yes=null, no=null, library=null) {
  if (!yes) { yes = "checks.check" }
  if (!no)  { no  = "checks.nocheck" }

  return await getEmoji(await getTernary(test, yes, no), library)
}

module.exports = {
  // init,
  getProfileData,
  getEmoji,
  getEmojis,
  getTernary,
  getCheck
}
