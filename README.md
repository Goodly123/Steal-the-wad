# Steal the Wad

A browser party game for 3–6 players on separate phones. [Play online](https://steal-the-wad-party.goodlyj.chatgpt.site/). Local hosting requires Node.js 22 or later and has no dependencies.

## Play on the same Wi-Fi

1. Unzip the project and open a terminal in the project folder.
2. Run `node server.mjs`.
3. On each phone, open `http://YOUR-COMPUTER-IP:3000`. Use the computer's Wi-Fi IP address. Keep the computer running and allow incoming connections to Node if your firewall prompts. Some guest networks block connections between devices.
4. One person creates a room and shares its code or uses Copy invite. Everyone else enters the code and their name. Start when the group is in.

## Rules

Players receive unique cash amounts and one other player's amount as their target. Choose a one-, two-, or three-minute timer, or turn it off. With the timer off, the reveal starts when everyone locks a guess or passes. Hosts can set a wad range between $20 and $500,000. Each player gets a private hint showing what amount another player is hunting. A player can lock a guess, pass, or let the timer expire as a pass.

Each round adds the value of any wads the player keeps or steals to their score. A wrong guess deducts $20. An original wad can only be stolen once, and all steals resolve simultaneously. The highest total after three rounds wins, with ties shared.

## Hosting

Run `node server.mjs` on a Node-compatible host with HTTPS at its public entry point. The server respects the `PORT` environment variable. Run a single instance because rooms live in memory and expire after an hour of inactivity. Restarting the server clears rooms. All amounts are game points.

## Solo test

Enter your name and choose **Play with 5 bots**. Read the bots’ clues, then guess or pass. Solo rounds reveal as soon as you lock your decision. The bots simulate correct guesses, misses, and passes so you can test the scoring and reveal.
