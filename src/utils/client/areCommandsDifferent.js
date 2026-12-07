// Utility function to map an array by its 'name' property for quick lookups
const mapByName = (array) => {
  const map = new Map()
  array?.forEach((item) => map.set(item.name, item))
  return map
}

// Function to check if counts are different
const areCountsDifferent = (existingItems, localItems) => {
  let existingCount = existingItems?.length ?? 0
  let localCount    = localItems?.length    ?? 0

  if (existingCount && (!localCount)) {
    return true
  }
  if ((!existingCount) && localCount) {
    return true
  }
  if (existingCount !== localCount) {
    // console.log(existingCount, localCount)
  }

  return false
}

// Function to check if choices are different
const areChoicesDifferent = (existingChoices, localChoices) => {
  const existingMap = mapByName(existingChoices)

  for (const localChoice of localChoices) {
    const existingChoice = existingMap.get(localChoice.name)
    if (
      // Choice missing
        !existingChoice ||
      // Value mismatch
        (existingChoice.value !== localChoice.value) ||
      false
    ) {
      return true
    }
  }

  return false
}

// Function to check if options are different
const areOptionsDifferent = (existingOptions, localOptions) => {
  const existingMap = mapByName(existingOptions)

  let different = false

  for (const localOption of localOptions) {
    const existingOption = existingMap.get(localOption.name)

    let missingOption         = (!existingOption)
    let descriptionMismatch   = (existingOption.description !== localOption.description)
    let typingMismatch        = (existingOption.type !== localOption.type)
    let requiredMismatch      = (existingOption.required !== (localOption.required || false))
    let choiceCountMismatch   = areCountsDifferent(existingOption.choices, localOption.choices)
    let choiceValuesMismatch  = areChoicesDifferent(existingOption.choices || [], localOption.choices || [])

    if (missingOption) {
      console.log(`Missing: ${localOption.name}`)
      different = true
    }
    if (descriptionMismatch) {
      console.log(`Desc Diff: ${localOption.name}`)
      different = true
    }
    if (typingMismatch) {
      console.log(`Typing Diff: ${localOption.name} : [${JSON.stringify(existingOption.type)}] [${JSON.stringify(localOption.type)}]`)
      different = true
    }
    if (requiredMismatch) {
      console.log(`Reqd Diff: ${localOption.name} : [${JSON.stringify(existingOption.required)}] [${JSON.stringify(localOption.required)}]`)
      different = true
    }
    if (choiceCountMismatch) {
      console.log(`ChoiceCount Diff: ${localOption.name}`)
      different = true
    }
    if (choiceValuesMismatch) {
      console.log(`ChoiceValues Diff: ${localOption.name}`)
      different = true
    }
    if (different) {
      return different
    }
  }

  return different
}

// Function to check if subcommands are different
const areSubcommandsDifferent = (existingSubcommands, localSubcommands) => {
  const existingMap = mapByName(existingSubcommands)

  for (const localSub of localSubcommands) {
    const existingSub = existingMap.get(localSub.name)

    if(
      // Subcommand missing
        !existingSub ||
      // Description mismatch
        (localSub.description !== existingSub.description) ||
      false
    ) {
      return true
    }
  }
  return false
}

// Main function to compare commands
module.exports = (existingCommand, localCommand) => {
  if (!existingCommand || !localCommand) {
    throw new Error('Both existingCommand and localCommand must be provided')
  }

  // if (existingCommand.description !== localCommand.description) {
  //   console.log(
  //     existingCommand.name,
  //     "Description mismatch",
  //     JSON.stringify(existingCommand.description.split(" ").slice(-2)),
  //     JSON.stringify(localCommand.description.split(" ").slice(-2))
  //   )
  // }

  let descriptionMismatch = (existingCommand.description !== localCommand.description)
  let optCountMismatch    = areCountsDifferent(existingCommand.options, localCommand.options)
  let subCmdCountMismatch = areCountsDifferent(existingCommand.subcommands, localCommand.subcommands)
  let optDeetsMismatch    = areOptionsDifferent(existingCommand.options || [], localCommand.options || [])
  let subCmdDeetsMismatch = areSubcommandsDifferent(existingCommand.subcommands || [], localCommand.subcommands || [])

  let different = false

  if (descriptionMismatch) {
    console.log(`Desc Diff: ${localCommand.name}`)
    different = true
  }
  if (optCountMismatch) {
    console.log(`OptCount Diff: ${localCommand.name}`)
    different = true
  }
  if (subCmdCountMismatch) {
    console.log(`SubCmdCount Diff: ${localCommand.name}`)
    different = true
  }
  if (optDeetsMismatch) {
    console.log(`OptDeets Diff: ${localCommand.name}`)
    different = true
  }
  if (subCmdDeetsMismatch) {
    console.log(`SubCmdDeets Diff: ${localCommand.name}`)
    different = true
  }

  return different
}
