function randomInt(min, max) {
  if (max === undefined) { max = min; min = 0 }
  const range = max - min
  const limit = 2 ** 32 - (2 ** 32 % range)
  const value = new Uint32Array(1)
  do { crypto.getRandomValues(value) } while (value[0] >= limit)
  return min + value[0] % range
}

const randomUUID = () => crypto.randomUUID()
const stake = 20
const rounds = 3
const duration = 180_000
const botNames = ['Maya', 'Jordan', 'Riley', 'Casey', 'Sam', 'Taylor']

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function deal(room) {
  room.round++
  room.phase = 'play'
  room.deadline = Date.now() + (room.practice ? 60_000 : room.duration || duration)
  const amounts = shuffle(Array.from({ length: 18 }, (_, i) => 25 + i * 5))
  const chain = shuffle([...room.players])
  chain.forEach((player, i) => {
    player.wad = amounts[i]
    player.target = chain[(i + 1) % chain.length].id
    player.guess = undefined
    if (player.bot) {
      const low = Math.floor(player.wad / 25) * 25
      player.clue = randomInt(4) === 0
        ? 'I’m keeping my number quiet.'
        : 'My wad is between $' + low + ' and $' + (low + 24) + '.'
    }
  })
}

function settle(room) {
  if (room.phase !== 'play') return
  const thieves = new Map(room.players.filter(p => p.guess === p.target).map(p => [p.target, p.id]))
  room.results = room.players.map(p => {
    const target = room.players.find(other => other.id === p.target)
    const correct = p.guess === p.target
    const kept = thieves.has(p.id) ? 0 : p.wad
    const stolen = correct ? target.wad : 0
    const penalty = p.guess && !correct ? stake : 0
    p.total += kept + stolen - penalty
    return { id: p.id, name: p.name, wad: p.wad, target: target.name,
      guessed: room.players.find(other => other.id === p.guess)?.name,
      correct, kept, stolen, penalty, total: p.total }
  })
  room.phase = room.round === rounds ? 'finished' : 'reveal'
}

function advance(room) {
  if (room.phase !== 'play') return
  const timedOut = Date.now() >= room.deadline
  if (room.practice && (timedOut || room.players[0].guess !== undefined)) {
    for (const bot of room.players.filter(p => p.bot)) {
      const choices = room.players.filter(p => p !== bot && p.id !== bot.target)
      const roll = randomInt(10)
      bot.guess = roll < 4 ? bot.target : roll < 8 ? choices[randomInt(choices.length)].id : null
    }
  }
  if (timedOut || room.players.every(p => p.guess !== undefined)) settle(room)
}

function snapshot(room, player) {
  advance(room)
  return {
    code: room.code, practice: room.practice, phase: room.phase, round: room.round, replay: room.replay || 0, duration: room.practice ? 60_000 : room.duration || duration, rounds, stake,
    host: room.players[0].id === player.id, me: player.id,
    players: room.players.map(p => ({ id: p.id, name: p.name, bot: !!p.bot, total: p.total, locked: p.guess !== undefined })),
    ...(room.phase === 'play' ? {
      wad: player.wad, target: room.players.find(p => p.id === player.target).wad,
      clues: room.practice ? room.players.filter(p => p.bot).map(p => ({ name: p.name, line: p.clue })) : undefined,
      guess: player.guess, remaining: Math.max(0, room.deadline - Date.now())
    } : { results: room.results })
  }
}

export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

export function action(rooms, actionName, data, token) {
  const code = String(data.code ?? '').trim().toUpperCase()
  let room = rooms.get(code)
  if (actionName === 'create' || actionName === 'practice' || actionName === 'join') {
    const name = String(data.name ?? '').trim()
    if (name.length < 1 || name.length > 20) fail('Enter a name with 1 to 20 characters.')
    if (actionName !== 'join') {
      if (rooms.size >= 1000) fail('All rooms are busy. Try again later.', 503)
      let roomCode
      do { roomCode = randomInt(100000, 1000000).toString() } while (rooms.has(roomCode))
      room = { code: roomCode, players: [], phase: 'lobby', round: 0, practice: actionName === 'practice' }
      rooms.set(roomCode, room)
    }
    if (!room) fail('Room not found.', 404)
    if (room.phase !== 'lobby' || room.players.length >= 6) fail('This room has started or is full.')
    if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) fail('That name is already taken.')
    const player = { id: randomUUID(), token: randomUUID(), name, total: 0 }
    room.players.push(player)
    if (actionName === 'create' && [60, 120, 180].includes(data.seconds)) room.duration = data.seconds * 1000
    if (room.practice) {
      const names = botNames.filter(bot => bot.toLowerCase() !== name.toLowerCase()).slice(0, 5)
      room.players.push(...names.map(name => ({ id: randomUUID(), name, bot: true, total: 0 })))
      deal(room)
    }
    room.updated = Date.now()
    return { token: player.token, state: snapshot(room, player) }
  }

  const player = room?.players.find(p => !p.bot && p.token === token)
  if (!player) fail('Your room session could not be found.', 404)
  room.updated = Date.now()
  advance(room)
  if (actionName === 'start' || actionName === 'next') {
    const allowed = actionName === 'start'
      ? room.phase === 'lobby' && room.players.length >= 3
      : room.phase === 'reveal' || room.phase === 'finished'
    if (!allowed || room.players[0] !== player) fail('The host cannot start a round right now.')
    if (room.phase === 'finished') {
      room.round = 0
      room.replay = (room.replay || 0) + 1
      room.players.forEach(p => { p.total = 0 })
    }
    deal(room)
  } else if (actionName === 'lock') {
    if (room.phase !== 'play' || data.round !== room.round || (data.replay ?? 0) !== (room.replay || 0) || player.guess !== undefined) fail('This decision can no longer be changed.')
    if (data.guess !== null && !room.players.some(p => p.id === data.guess && p !== player)) fail('Choose another player or pass.')
    player.guess = data.guess
  } else if (actionName !== 'state') {
    fail('Unknown action.', 404)
  }
  return { state: snapshot(room, player) }
}

