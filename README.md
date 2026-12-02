# Pokémon Card Club

A stat-battle card game with computer mode and private two-player rooms. No frontend framework or runtime package dependencies are required. Node.js 22 or newer is required for the backend.

## Run locally

```sh
cd pokemon-picker
npm run dev
```

Open the printed localhost URL in two separate tabs. Select **With a friend**, create a room in one tab, and enter the six-character code in the other. Pick 10, 15, or 20 cards before creating the room. The room creator deals once both players have joined.

Without Redis credentials, the local development server uses memory. Both tabs must connect to that same process; local rooms disappear when it stops. Production never falls back to memory.

## Deploy to Vercel

1. Put this `pokemon-picker` directory in a Git repository, including `dist/assets/`. If it is inside a larger repository, set the Vercel **Root Directory** to `pokemon-picker`.
2. Create an Upstash Redis database, directly or through Vercel Marketplace. Copy its **REST URL** and **REST token** into Vercel's server-side Environment Variables:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
3. Import the repository in Vercel. Select **Other** for the framework. The checked-in `vercel.json` sets the build command to `npm run build` and output directory to `dist`; Vercel deploys `api/room.mjs` as a Node.js Function.
4. Deploy or redeploy after setting the variables. Set them for each environment you use (Production and/or Preview). Keep the token out of client files and Git.
5. Open the same deployed URL on two devices. Create a room, share its code, join, and deal. Both devices must use the same deployment/domain. If Vercel deployment protection is enabled, both players must be able to access that deployment.

The Vercel CLI is also supported: run `vercel` from this folder for a preview, and `vercel --prod` for production after configuring the two environment variables. Deploy the complete project, not only `dist/`, because multiplayer requires the API function.

Check `/api/room?health=1`: `{"configured":true}` means both server environment variables are present, not that Redis connectivity has been tested. Creating a room checks the actual connection. With no configuration, computer mode works and online controls explain that setup is needed.

Provider references: [Vercel project configuration](https://vercel.com/docs/project-configuration), [Upstash REST API](https://upstash.com/docs/redis/features/restapi).

## Local data and images

- `dist/pokemon.json`: 1,025 Pokémon with stats, types, and local `artwork` paths.
- `dist/assets/pokemon/1.png` through `1025.png`: official PokéAPI artwork, about 127 MiB total.
- `dist/assets/cries/`: 1,025 locally bundled Pokémon game cries in AAC/M4A format (about 11 MiB). A cry plays on card reveal; use the speaker button to replay it and Sound off to mute. Sound preferences are saved locally. Browser playback starts after a user interaction.
- `dist/assets/fonts/`: bundled Roboto font; no Google Fonts request is needed.
- No Pokémon API, external image host, or external audio host is contacted during gameplay. Multiplayer requests go only to this deployment's `/api/room` endpoint.
- `python3 scripts/download-artwork.py` restores missing image files from the official PokéAPI sprite repository. It skips existing valid PNGs and retries failures. This script needs internet access; playing the cards does not need PokéAPI access.
- `python3 scripts/download-cries.py` restores missing cries from PokéAPI and converts them to AAC/M4A using ffmpeg. For a faster batch, download the [cry repository archive](https://codeload.github.com/PokeAPI/cries/tar.gz/refs/heads/main) and run `python3 scripts/download-cries.py --archive /absolute/path/to/main.tar.gz`. These are video-game cries, not anime dialogue.
- `npm run build` checks that every JSON artwork path has a valid bundled image.

## Multiplayer behavior

The host and guest each receive an unguessable player-session token stored in their tab's `sessionStorage`. Refreshing that tab restores its seat. Keep the tab open; closing it can lose access to the seat. There are only two seats and no spectator access.

The server owns the shuffle, complete deck order, caller, and results. A response contains only your current card, deck counts, and previously revealed cards. Knowing the room code does not grant access to an existing player's cards. Anyone with the code may claim the empty guest seat, so share it only with your intended opponent.

Room changes use an atomic Redis version check to reject conflicting or duplicate moves. Auto mode uses a shared five-second countdown to advance each round. Either player can switch the room to Manual, where one click on Next round advances both players. Computer games offer the same Auto/Manual toggle and remember the preference on this browser. Each player may shuffle their own deck once during the countdown. The winner calls the next stat. Leaving closes the room for both players. A finished match can be redealt by its creator.

Clients poll every two seconds while visible and every ten seconds in a background tab, with a refresh when the tab becomes visible. This is synchronized turn-based play, not a persistent WebSocket connection. It generates API and Redis requests while a room is open; check your provider's usage dashboard. Rooms expire 24 hours after the last mutation. Basic per-IP request/create limits are included. For a public high-traffic release, add provider-level abuse controls and monitor usage.

## Rules

Choose HP, Attack, Defense, Speed, Weight, or Power Rank on your top card. Higher wins except Power Rank, where lower wins. The winner puts both cards at the bottom of their deck. Ties return each card to its original deck and switch the caller. Collect all cards to win; at 100 rounds the larger deck wins, or equal decks draw.

Power Rank is a dense ranking of total base stats across the bundled collection; equal totals share a rank. These are fan-game house rules, independent of the Pokémon Trading Card Game.

## Checks

```sh
npm test
npm run build
```

Tests cover deal sizes and uniqueness, ranks, card conservation across complete games, room membership, private-card views, concurrent joins and moves, turn checks, next-round readiness, shuffle restrictions, expiry, and HTTP validation. The local browser flow has been exercised with two separate player tabs. A production Vercel deployment and live Upstash connection still require your account configuration and a smoke test after deployment.

## Attribution

Pokémon data: [PokéAPI](https://pokeapi.co/) and [PokéAPI data](https://github.com/PokeAPI/pokeapi).
Audio: [PokéAPI cries](https://github.com/PokeAPI/cries).
Artwork: [PokéAPI sprites](https://github.com/PokeAPI/sprites).
Font: [Roboto](https://github.com/google/fonts/tree/main/ofl/roboto), bundled with its SIL Open Font License. Poké Ball artwork: PokéAPI’s item sprites.

Pokémon and character names belong to their respective owners. This is an unofficial fan project.

### Invite links and deployment health

After creating a room, use **Copy invite link** to send a URL containing the room code. The guest opens it, selects Join room, and the host deals. The link never contains a player token. Closed rooms stop scheduled polling.

After deployment, open `/api/room?health=1` on your deployed domain. A healthy Redis connection returns `{"configured":true,"connected":true}`. If `connected` is false, check the REST URL/token and redeploy. Missing credentials return `{"configured":false}`. Keep tokens server-side. Test using two independent browsers or devices and verify that a third player is rejected.
