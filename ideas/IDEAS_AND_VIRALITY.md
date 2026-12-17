# Game ideas and virality scores

## How the virality score works

Each idea is rated 0–10 on eight factors drawn from the research (`research/REPORT.md`), then
weighted to a percentage. This is a structured estimate, not a guarantee of success.

| Factor | Weight | What earns a 10 |
|---|---|---|
| Hook clarity | 15% | Understood in 3 seconds, one gesture |
| Built-in shareability | 20% | Every round ends in something people paste into a group chat |
| Funny / clip-worthy moments | 10% | Failures are as shareable as wins |
| Replay & daily retention | 15% | Daily challenge + reasons to retry immediately |
| Trend fit (Dec 2026) | 10% | Rides rising genres and live trends |
| Cross-region fit | 10% | Language-free, works for USA + India + world, cheap phones, Chromebooks |
| Portal fit | 10% | Instant, no login, short rounds, kid-safe, ad-break friendly |
| Novelty | 10% | No published game found with this core loop |

## Candidates

| # | Idea | Hook | Share | Clip | Retain | Trend | Region | Portal | Novelty | **Score** |
|---|---|---|---|---|---|---|---|---|---|---|
| A | **Relay Tower**: pass a physics tower by link, you pick the next person's object | 9 | 9 | 8 | 6 | 8 | 9 | 7 | 4 | **76.5%** |
| B | **Rage Bait**: you control the traps of a troll platformer against an AI "streamer" | 8 | 6 | 9 | 7 | 8 | 8 | 9 | 6 | **74.5%** |
| C | **Name Run**: your typed name generates the level; leaderboards per first name | 8 | 8 | 5 | 6 | 5 | 9 | 7 | 6 | **69.0%** |
| D | **Mix & Pour**: liquid-sort where colours mix to hit target colours | 7 | 6 | 6 | 8 | 8 | 9 | 9 | 5 | **71.5%** |
| E | **Junk Shadow**: stack junk so its shadow matches a daily silhouette (3D) | 6 | 7 | 8 | 7 | 6 | 9 | 6 | 6 | **68.5%** |
| F | **Six-Seven Balance**: meme game, alternate palms to balance falling stuff | 9 | 7 | 7 | 4 | 7 | 7 | 8 | 6 | **68.5%** |
| G | **One Million Dominoes**: one global domino line anyone can build or topple | 9 | 9 | 9 | 6 | 7 | 8 | 4 | 6 | **74.5%** |
| H | **Roll It Round**: roll dough into a perfect circle; if it isn't round, the game tells you which country or US state you rolled | 9.5 | 9 | 8.5 | 7.5 | 8 | 9.5 | 9 | 8.5 | **87.0%** ✅ |

Why the others fell short:
- **A** looked great until the uniqueness check: *Junk Tower Together* (Steam, early access) already
  does turn-based shared junk towers with sabotage, and physics stacking is crowded
  (Tricky Towers, Table Tower Online, Pile Up).
- **B, G** are fun but either lack a share artifact (B) or need a realtime server and moderation (G).
- **C, E** have weaker hooks or known precedents (Japanese "Name Battler" games, Shadowmatic).
- **D, F** ride trends but are easy to copy (D) or tied to a meme that peaked in 2025 (F).

## The winner: Roll It Round — 87%

> **Roll a perfect circle. Or find out which country you just rolled.**

### The idea in one breath
A lump of dough sits on a rolling board. Drag across it and a rolling pin pushes the dough outward in
that direction. Make it round, make it the right size, keep it even, then cook it. You get a
**roundness %** (like the viral "draw a perfect circle" test). If your dough is *not* round, the game
finds the **country or US state your dough looks like**, lays the real outline over it, and the
family judge roasts you: *"Is this a roti or a map of Italy?"*

### Why it should go viral
1. **Proven core**: a single % score for a perfect circle is a repeatedly viral web format
   (neal.fun Perfect Circle drives millions of views/players a day on TikTok).
2. **The failure is the joke**: in India "my roti looks like a world map" is a universal family joke;
   in the USA "my pancake looks like Texas" works the same way. A bad roll becomes a shareable
   result, not a loss.
3. **Daily Dough**: everyone in the world gets the same lump today (Krillion/Wordle loop), with an
   emoji picture of your roti to paste into group chats.
4. **Satisfying/ASMR**: rolling, flour puffs and the final roti "puff" on the pan hit the same nerve
   as Power Wash / Moon Cleaner / the Japanese toy games trending on X.
5. **Geography is hot in the USA** (WorldGuessr, GeoGuessr, State Connect) and **local food humour is
   hot in India** (Dosa Tycoon, Little Kerala) — this sits right between them.
6. **Language-free, tiny and instant**: plain HTML5 canvas, no downloads, works on a cheap phone or a
   school Chromebook, touch or mouse.

### Uniqueness check (17 Dec 2026)
Searched for roti/dough rolling games, roundness-scored dough games, and "your shape looks like a
country" games. Closest things found, none with this loop:
- *Draw a Perfect Circle* (neal.fun): draw with a finger, no dough physics, no shape matching.
- *Draw the Country* (geographygames.net): draw a named country from memory (the reverse idea).
- *Roti Round Up* (GitHub) and *Night Roti Stall* (Kongregate): tap-to-flip cooking, no rolling.

I can't see conversations with other users and have no memory between chats, so I can't prove the
idea was never suggested elsewhere, and a web search can't prove a negative. What I can say is that
I found no published game with this core loop.

### Modes
- **Daily Dough** — same dough for everyone today, one scored attempt, shareable emoji card.
- **Roti** 🇮🇳 — judge: Mummy. Medium circle, soft dough.
- **Tortilla** 🌮 — judge: Abuela. Thin and wide.
- **Pizza** 🍕 — judge: Nonna. Big, springy dough that shrinks back a little.

### Tech stack
Version 1 is **pure HTML5** (canvas 2D + Web Audio + Web Share API, no libraries at runtime). Country
and US-state outlines are precomputed at build time from public-domain Natural Earth / US Census
data (npm `world-atlas`, `us-atlas`) into a small data file.

Optional upgrades that would *increase* virality (need more than HTML5 — ask before doing):
- **Global leaderboard + "India vs USA" average-roundness rivalry** → small backend
  (Firebase/Supabase or a serverless function + KV store).
- **Rich link previews** (WhatsApp/iMessage show the player's roti image) → a serverless function
  that renders Open Graph images (e.g., Vercel or Cloudflare).
- **Portal SDKs** (CrazyGames / Poki) for ads, invites and leaderboards when you publish there.
