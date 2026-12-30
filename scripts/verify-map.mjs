import fs from 'node:fs';
import path from 'node:path';

const mapPath = path.resolve(process.cwd(), 'src/data/map.json');
const notesPath = path.resolve(process.cwd(), 'src/data/notes.json');
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const notes = JSON.parse(fs.readFileSync(notesPath, 'utf8'));

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exitCode = 1;
  }
}

const roomIds = new Set(map.rooms.map((r) => r.id));
assert(roomIds.size === 7, `Expected 7 rooms, found ${roomIds.size}`);

// Check no overlapping room interiors
for (let i = 0; i < map.rooms.length; i++) {
  for (let j = i + 1; j < map.rooms.length; j++) {
    const a = map.rooms[i];
    const b = map.rooms[j];
    const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const overlapZ = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
    assert(!(overlapX > 0.01 && overlapZ > 0.01), `Rooms ${a.id} and ${b.id} overlap (${overlapX}x${overlapZ})`);
  }
}

// Check locker code matches note placeholder & interactable
const locker = map.interactables.find((i) => i.type === 'keypad_locker');
const codeNote = map.interactables.find((i) => i.noteId === 'note_code');
assert(locker && locker.code === map.lockerCode, 'Locker code mismatch with map.lockerCode');
assert(codeNote && notes.note_code.body.includes('{{LOCKER_CODE}}'), 'Code note missing {{LOCKER_CODE}} placeholder');

// Logical reachability BFS
const startRoom = 'entrance';
const visited = new Set([startRoom]);
const flags = new Set();
const inventory = new Set();

let changed = true;
let steps = 0;
while (changed && steps < 30) {
  changed = false;
  steps++;

  // Collect pickups and trigger switches in visited rooms
  for (const p of map.pickups) {
    if (visited.has(p.room) && !inventory.has(p.itemId)) {
      inventory.add(p.itemId);
      changed = true;
    }
  }
  for (const inter of map.interactables) {
    if (visited.has(inter.room) && inter.setsFlag && !flags.has(inter.setsFlag)) {
      flags.add(inter.setsFlag);
      changed = true;
    }
    if (visited.has(inter.room) && inter.type === 'keypad_locker' && notes.note_code) {
      if (!inventory.has(inter.rewardItem)) {
        inventory.add(inter.rewardItem);
        changed = true;
      }
    }
  }

  // Unlock shortcut if inside unlockFromRoom
  for (const d of map.doors) {
    if (d.lockType === 'shortcut' && visited.has(d.unlockFromRoom) && !flags.has(d.unlockFlag)) {
      flags.add(d.unlockFlag);
      changed = true;
    }
  }

  // Traverse passable doors
  for (const d of map.doors) {
    if (d.rooms.length < 2) continue;
    const passable =
      d.lockType === 'none' ||
      (d.lockType === 'power' && flags.has(d.unlockFlag)) ||
      (d.lockType === 'shortcut' && flags.has(d.unlockFlag));
    if (!passable) continue;
    const [a, b] = d.rooms;
    if (visited.has(a) && !visited.has(b)) {
      visited.add(b);
      changed = true;
    } else if (visited.has(b) && !visited.has(a)) {
      visited.add(a);
      changed = true;
    }
  }
}

for (const r of map.rooms) {
  assert(visited.has(r.id), `Room ${r.id} is NOT reachable!`);
}

const exitDoor = map.doors.find((d) => d.lockType === 'exit');
assert(exitDoor, 'Missing exit door');
for (const req of exitDoor.requiredItems) {
  assert(inventory.has(req), `Required exit item ${req} is NOT reachable!`);
}

// Check all pickups/interactables/enemies are inside their declared room bounds
function insideRoom(r, x, z) {
  return x >= r.x + 0.1 && x <= r.x + r.w - 0.1 && z >= r.z + 0.1 && z <= r.z + r.d - 0.1;
}
const roomMap = Object.fromEntries(map.rooms.map((r) => [r.id, r]));
for (const p of map.pickups) {
  assert(insideRoom(roomMap[p.room], p.x, p.z), `Pickup ${p.id} outside room ${p.room}`);
}
for (const i of map.interactables) {
  assert(insideRoom(roomMap[i.room], i.x, i.z), `Interactable ${i.id} outside room ${i.room}`);
}
for (const e of map.enemies) {
  assert(insideRoom(roomMap[e.room], e.x, e.z), `Enemy ${e.id} outside room ${e.room}`);
}

if (!process.exitCode) {
  console.log('OK: All 7 rooms, shortcut, power lock, locker code, and exit requirements are reachable and valid.');
  console.log('  Reachable rooms:', [...visited].join(', '));
  console.log('  Exit requirements:', exitDoor.requiredItems.join(', '));
  console.log('  Flags triggered:', [...flags].join(', '));
  console.log('  Locker code:', map.lockerCode);
}
