# mapbot

A Discord command, `/map code:ABCD-1234`, that replies with a `cdn.compuch.com` link to a full-size picture of an
Ultimate Chicken Horse level. The game is never run: the bot downloads the level file from the game's server and
draws it from artwork exported once from the game.

The reply is public by default. Add `secret:true` (`/map code:ABCD-1234 secret:true`) and only the person who ran it sees the reply.

The bot asks the CDN for an existing picture before drawing a new one, and uploads new ones to the CDN only. It never
contacts Imgur. (The CDN is a separate service and may mirror pictures itself.) Only /map is registered on startup.
The secret option limits who sees the Discord reply. The picture itself remains shareable.

## Set up (once)

Run `npm ci`, then create a `.env` file with these settings (never commit it):

`DISCORD_TOKEN`, `DATA_DIR`, `CDN_KEY`, `BC_SERVER_URL`, `BC_APP_ID`, `BC_APP_SECRET`, `BC_APP_VERSION`

1. At <https://discord.com/developers/applications>, create an application, add a bot and copy its token into
   `DISCORD_TOKEN`. Invite it with the `applications.commands` and `bot` scopes (it needs no permissions).
2. `node tools/sign-in.mjs` gets the CDN key and writes it to `.env`. An account has **one** key, shared with the game
   mods. Sign in with a separate Discord account for the bot: pressing Reset on your own account would sign your mods out.
3. Set `DATA_DIR` to a folder outside the repository.

## Run it on the server

Node 22.12 or newer. Copy the `.env` to `mapbot/.env` on the server, set `DATA_DIR` there, then:

```bash
chmod 600 .env
npm ci
pm2 start "npm start" --name compuch-mapbot
pm2 save
```

Updates:

```bash
cd /root/compuch && git pull
(cd mapbot && npm ci) && pm2 restart compuch-mapbot
```

It draws one map at a time and can use about 500 MB of memory while doing so.

## Changing things

- `npm test` builds and runs the tests. They never call the game server or the CDN.
- `dist/` is committed (the server can't run `tsc`): run `npm run build` and commit after changing `src/`.
- **After changing how pictures are drawn:** raise `version` in `package.json`, so saved links are drawn again.
- `node tools/draw.mjs <file.level> <out.png>` draws one level; `python tools/fetch_fixture.py ABCD-1234` downloads one.
- `node tools/catalogue.mjs <folder>` draws every theme, background and piece to look through.

## Contributors

- [Osqat](https://github.com/Osqat)
- [Claude](https://claude.com/claude-code)
