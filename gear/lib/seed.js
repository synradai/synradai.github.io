import { newId, newToken } from './ids.js'

function item(partial) {
  return {
    id: newId(),
    token: newToken(),
    location: 'Store',
    notes: '',
    tagColour: '',
    taggedOn: '',
    status: 'in',
    holder: '',
    signedOutAt: '',
    dueBack: '',
    oosReason: '',
    example: true,
    createdAt: '',
    updatedAt: '',
    ...partial,
  }
}

// Example rows use December 2026, which is the red quarter. Yellow tags
// from the previous quarter are locked out so the board is not empty.
export function seedState() {
  const items = [
    item({ register: 'electrical', name: 'Angle grinder', assetId: 'EG-14', tagColour: 'red', taggedOn: '2026-12-04', notes: 'Example. In date this quarter.' }),
    item({ register: 'electrical', name: 'Extension lead 15 m', assetId: 'LD-09', tagColour: 'yellow', taggedOn: '2026-10-12', notes: 'Example. Yellow tag from last quarter.' }),
    item({ register: 'electrical', name: 'Battery drill', assetId: 'DR-03', tagColour: '', taggedOn: '', notes: 'Example. No tag yet.' }),
    item({ register: 'rigging', name: '2 t flat sling', assetId: 'SL-22', tagColour: 'red', taggedOn: '2026-12-02' }),
    item({ register: 'rigging', name: 'Bow shackle 3.25 t', assetId: 'SH-04', tagColour: 'yellow', taggedOn: '2026-11-18' }),
    item({ register: 'rigging', name: 'Chain block 1 t', assetId: 'CB-01', tagColour: 'red', taggedOn: '2026-12-08' }),
    item({ register: 'wah', name: 'Full body harness', assetId: 'HA-11', tagColour: 'red', taggedOn: '2026-12-01' }),
    item({ register: 'wah', name: 'Shock absorbing lanyard', assetId: 'LY-02', tagColour: 'blue', taggedOn: '2026-07-20' }),
    item({ register: 'wah', name: 'Inertia reel', assetId: 'IR-06', tagColour: 'red', taggedOn: '2026-12-06' }),
    item({ register: 'stores', name: 'Torque wrench', assetId: 'TW-01' }),
    item({
      register: 'stores',
      name: 'Socket set',
      assetId: 'SS-02',
      status: 'out',
      holder: 'Alex Chen',
      signedOutAt: '2026-12-21T22:10:00.000Z',
      dueBack: '2026-12-23',
    }),
    item({ register: 'stores', name: 'Laser level', assetId: 'LL-05', status: 'oos', oosReason: 'Example. Dropped, waiting on a check.' }),
  ]
  return {
    company: 'Site store',
    items,
    moves: [],
  }
}
