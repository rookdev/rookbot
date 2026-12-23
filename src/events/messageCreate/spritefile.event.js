// @ts-nocheck

const { AttachmentBuilder, Message, codeBlock, inlineCode, italic, hyperlink, ChannelType } = require('discord.js')
const { FileReaderEvent } = require('../../classes/event/filereader.class')
const { RookMessage } = require('../../classes/objects/rmessage.class')
const { RookClient } = require('../../classes/objects/rclient.class')
const { RookEmbed } = require('../../classes/embed/rembed.class')
const spriteViewer = require('../../utils/rando/sprite-viewer/src/index')
const mentionFuncs = require('../../utils/formatters/mentions')
const globalFuncs = require('../../utils/primitives/globalFuncs')
const strinfFuncs = require('../../utils/primitives/stringFuncs')
const fileFuncs = require('../../utils/fs/fileFuncs')
const dbFuncs = require('../../utils/db/dbFuncs')
const imgProbe = require('probe-image-size')
const getters = require('../../utils/guild/getters')
const path = require('path')

/**
 * @class
 * @this {SpriteFileEvent}
 * @public
 */
module.exports = class SpriteFileEvent extends FileReaderEvent {
  constructor(client) {
    let evtprops = {
      filexts:      [ "png", "spr", "zspr", "rdc" ],
      channelName:  "bot-testing",
      moo: ""
    }
    super(
      client,
      {...evtprops}
    )
  }

  /**
   * 
   * @param {RookClient} client 
   * @param {Message} message 
   * @returns 
   */
  async action(client, message) {
    // this.messages.push(`/${this.name}: Event Action`)

    if ([
      "1307416505171968011", // minrook
      "1313777189187223603"  // gitrook
    ].includes(message.author.id)) {
      return
    }

    // bot-testing
    // *sprite*
    // *spriting*
    let goodChannel = false
    let goodStrings = [
      "bot-testing",
      "sprite",
      "spriting"
    ]
    for (let goodString of goodStrings) {
      if (message.channel.name?.contains(goodString)) {
        goodChannel = true
      }
    }

    if ([
      ChannelType.DM,
      ChannelType.GroupDM
    ].includes(message.channel.type)) {
      goodChannel = true
    }

    if (!goodChannel) {
      return
    }

    let metadata = null

    for (let [attachmentID, aData] of message.attachments) {
      if (aData.name.toLowerCase().endsWith(".json")) {
        let jsonData = await fileFuncs.getAURL(aData.url,"json")
        if (
          ("sprite.name" in jsonData) &&
          ("author.name" in jsonData)
        ) {
          metadata = jsonData
        }
      }
    } 

    for (let [attachmentID, aData] of message.attachments) {
      let props = null
      let filext = null
      let hasFileExt = false
      for (let checkFilext of this.filexts) {
        if (!hasFileExt) {
          if (aData.name.toLowerCase().endsWith(checkFilext)) {
            hasFileExt = true
            filext = checkFilext
          }
        } else {
          continue
        }
      }
      if (hasFileExt) {
        if (
          [
            "png"
          ].contains(filext)
        ) {
          const thisImgDims = await imgProbe(aData.url)
          let knownDims = {
            "metroid3": { "samus":  [876,2543] },
            "zelda3":   { "link":   [128,448] }
          }
          let knownSprite = false
          for (let [gameID, sprites] of Object.entries(knownDims)) {
            for (let [spriteID, dims] of Object.entries(sprites)) {
              if (
                (thisImgDims.width == dims[0]) &&
                (thisImgDims.height == dims[1])
              ) {
                knownSprite = true
                break
              }
            }
          }
          if (!knownSprite) {
            // console.log("Doesn't match!")
            continue
          }
        }
        let spriteViewerRes = await spriteViewer.main(aData.url,metadata,"discord")
        if (!spriteViewerRes?.filenames) {
          // console.log("No files!")
          continue
        }
        let attachments = null
        this.messages.push(
          JSON.stringify(
            {
              name: message.author.tag,
              guild: message?.guild?.name ?? message.channel?.recipient?.tag,
              channel: message.channel.name,
              filexts: this.filexts,
              filename: aData.name
            }
          )
        )
        props = {
          title: { text: aData.name }
        }
        if ((!metadata) && (spriteViewerRes?.metadata)) {
          metadata = spriteViewerRes.metadata
        }
        if (!globalFuncs.empty(spriteViewerRes?.filenames)) {
          attachments = []
          let basenames = []
          for (let filepath of spriteViewerRes.filenames) {
            let filename = filepath.split(path.sep).at(-1)
            let basename = filename.split(".")
            basename.pop()
            basename = basename.join(".")
            basenames.push(basename)
            let attachment = await new AttachmentBuilder(
              filepath,
              {
                name: filename,
                title: basename
              }
            )
            if (attachment.name.indexOf("-set") > -1) {
              props.image = {
                image: `attachment://${attachment.name}`
              }
            }
            if (attachment.name.indexOf("-avatar") > -1) {
              props.playerTypes = {
                user: "bot",
                target: "target"
              }
              props.entities = {
                target: {
                  avatar: `attachment://${attachment.name}`
                }
              }
            }
            attachments.push(attachment)
          }
        }

        props.fields = []
        if (metadata) {
          props.title.text = `${metadata['sprite.name'] ?? 'Untitled'} by ${metadata['author.name'] ?? 'Unknown'}`
          props.fields.push(

          )
          props.fields.push(
            [
              {
                name: "Name",
                value: metadata["sprite.name"] ?? "Untitled"
              }
            ],
            [
              {
                name: "Author",
                value: metadata["author.name"] ?? "Unknown"
              }
            ],
            [
              {
                name: "CRC32",
                value: metadata?.crc32 ? inlineCode(metadata.crc32) : ""
              },
              {
                name: "Version",
                value: metadata?.version ? inlineCode(metadata.version) : ""
              }
            ],
            [
              {
                name: "Notes",
                value: metadata?.ocr ? italic("OCR used in analysis of metadata, could be inaccurate.") : ""
              }
            ]
          )
        }
        props.fields.push(
          [
            {
              name: "Link",
              value: hyperlink(inlineCode(aData.name), aData.url)
            }
          ]
        )

        let messageOpts = {
          channelName: message.channel.id,
          pages: [ props ]
        }
        if (attachments) {
          messageOpts.files = attachments
        }
        let txtPost = await new RookMessage(
          client,
          message,
          messageOpts
        )
        await txtPost.execute()
      }
    }
  }
}
