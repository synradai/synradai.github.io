export const REGISTERS = [
  {
    id: 'electrical',
    label: 'Electrical tagging',
    short: 'Electrical',
    tagged: true,
    blurb: 'Tested each quarter. A wrong or expired tag locks the item out.',
  },
  {
    id: 'rigging',
    label: 'Rigging and lifting',
    short: 'Rigging',
    tagged: true,
    blurb: 'Slings, shackles, and lifting gear on the quarterly colour.',
  },
  {
    id: 'wah',
    label: 'Working at heights',
    short: 'Heights',
    tagged: true,
    blurb: 'Harnesses, lanyards, and height gear on the quarterly colour.',
  },
  {
    id: 'stores',
    label: 'Tool store',
    short: 'Stores',
    tagged: false,
    blurb: 'Tools signed out and signed back in. No quarterly tag.',
  },
]

export function registerById(id) {
  return REGISTERS.find((item) => item.id === id) || null
}

export function isTagged(registerId) {
  return Boolean(registerById(registerId)?.tagged)
}
