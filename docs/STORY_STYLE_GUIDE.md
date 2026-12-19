# Story style guide

How the campaign's story texts are written: the prologues and epilogues, briefings,
debriefings, interludes and choices in `src/i18n/en-us.json` (`campaign.prologue.*`,
`campaign.epilogue.*`, `campaign.<mission>.story.*`). The plot itself is in `docs/CAMPAIGN.md`;
this is about the words.

Everything here is original to this project (see AGENTS.md). Hints (`campaign.<mission>.hint.*`)
are not story: they follow their own rule at the end.

## What we are aiming for

A story told by five very different people, each in the middle of something that matters to
them. The player should finish a briefing wanting to know what happens next, and should be able
to tell who is speaking with the name covered.

The first draft fell short in ways worth naming, so they are not repeated:

- **One cadence for everyone.** Short declaratives, colons, a dry self-aware joke. Every speaker
  sounded like the same narrator in a different costume.
- **Simple sentences mistaken for an alien voice.** The Brood-Mother spoke like a child, not a
  hive.
- **The same shape every time.** Briefings ended by restating the goals; debriefings ended on a
  one-line cliffhanger, twenty times over.
- **Telling instead of showing.** No places, no faces, no smells, nobody but the speaker.

## Principles

1. **Voice first.** Each speaker has a way of seeing the world (below). A line that any of them
   could have said belongs to none of them: rewrite it.
2. **Show the world.** One concrete detail beats three general statements. Not "our colonies
   are damaged" but "the pumps at Vell Deep run on one generator, and Pell sleeps beside it".
3. **Vary the rhythm.** Mix long and short sentences on purpose. A short sentence lands
   because the ones around it are long. Never three one-sentence paragraphs in a row.
4. **Don't restate the goals.** The goal tracker shows them. A briefing gives the situation,
   what the speaker feels about it and why it matters; at most it points the way ("we take the
   sea world first"). It never lists steps.
5. **Earn the hook.** Not every debriefing ends on a cliffhanger. Some end on a quiet beat, a
   joke, a question, a cost. One-word paragraphs ("Dominion.") are allowed once per campaign,
   at most.
6. **Someone wants something.** Each speaker has a want and a fear that run through their
   campaign and change by its end. Missions move that along, not only the plot.
7. **People besides the speaker.** Use the recurring characters below. A name and one telling
   detail is enough to make a world feel lived in.
8. **Consequences are felt.** A won battle cost someone something; a peace was hard to sign. Let
   the speaker notice.
9. **No modern idiom, no winks at the player.** No "okay", "awesome", "game", "level", "quest".
   No jokes that break the world.

## Story beats

| Beat | Length | What it does |
| --- | --- | --- |
| Prologue (`intro`) | 3–5 paragraphs | The narrator. The story so far (later campaigns) and who this species is, shown through one scene or image. Ends by putting the reader in the speaker's world. |
| Briefing | 2–4 paragraphs | The speaker, now. The situation, how they feel about it, what is at stake for them personally. Points the way without listing goals. |
| Interlude (`beats`) | 1–3 paragraphs | A moment inside a mission: a memory, a turn of events, a voice from elsewhere. Short. |
| Choice | 2–3 paragraphs | The dilemma, fairly put: both answers must be tempting. |
| Debriefing | 2–4 paragraphs | What it cost and what it changed, for the speaker. Then a turn toward what comes next: a hook, a question or a quiet close. |
| Epilogue (`outro`) | 3–4 paragraphs | The narrator. How the campaign changed the speaker and their people, and the hand-off to the next species, seen from outside. |

A paragraph is two to five sentences. Paragraphs are separated by a blank line (`\n\n` in the
JSON). Prologues and epilogues are the narrator's (shown upright); every other beat is the
speaker's (shown in italics), so no quotation marks around them.

## The narrator (prologues and epilogues)

A historian looking back from long after the story ends: calm, precise, a little wry, fond of
the young species. Past tense. Uses concrete images and the occasional long, rolling sentence.
Never uses "you". Knows things the speakers don't (the Dominion, what is coming) and lets the
reader know a little more than the characters, never all of it.

## The speakers

### The Brood-Mother (Thorn Brood)

- **Who:** the shared mind of a living weapon the Dominion grew in a laboratory, waking for the
  first time. Thousands of bodies, one hunger, one curiosity.
- **Wants:** to grow, to be free of the walls. Later: to know what she was made for.
- **Fears:** the walls, the silence, being made to serve again.
- **Voice:** always "we", never "I". Not simple: strange. She thinks in appetites and senses
  (warmth, salt, the taste of a world, the itch of a wall) and in the body (the swarm as limbs,
  the nests as stomachs). Sentences can be long, run on with "and", circle back on themselves
  the way many minds would; then a hard, short one. She learns words as she goes: early missions
  have few abstract nouns, later ones borrow words she has overheard and turns them over ("They
  call this a *border*. We tasted it. It is only a line they agree to be afraid of.").
- **Notices:** what can be eaten, what is warm, what moves, who is afraid.
- **Never:** childish grammar ("We hungry"), cute baby-talk, jokes. She is funny only by
  accident, through literal-mindedness.
- **Others in her story:** *Firstborn*, the first hatchling, too curious, who goes ahead and
  reports back; *the Warden*, the sleeping voice in the walls, whom she half remembers.

### Archivist Nauleth (Tidebound)

- **Who:** a scholar of the deep, keeper of the Tidebound's sea-libraries, made governor by
  disaster.
- **Wants:** to understand: the raid, the archive, the Quieting. To keep her people's minds
  alive, not just their bodies.
- **Fears:** knowledge lost; becoming someone who burns books to win a war.
- **Voice:** first person, measured, precise, with the habits of a writer: qualifications,
  parentheses, the right word chosen with care. Dry humour that comes from understatement, never
  from jokes about herself being a scholar. Long, well-built sentences; she uses short ones only
  when shaken. Refers to sources, footnotes, the smell of old paper (well, old kelp-vellum).
- **Notices:** what is written, what is missing, the water (temperature, pressure, light), the
  people who work around her.
- **Never:** "I am an archivist, not a…" (used up). Slang. Bravado.
- **Others in her story:** *Pell*, her young apprentice, eager and frightened, who grows up
  across the campaign; *Diver-Captain Oru*, gruff, who brings things up from the deep; the city
  of *Vell Deep*, under the homeworld's largest sea.

### The Witness (Lithari)

- **Who:** the eldest of the Lithari, a crystal mind that has lived through the Quieting and
  slept most of the time since.
- **Wants:** to finally say what it saw. To be sure its people survive what is coming.
- **Fears:** remembering; that the silence will come again and it will be the last one left.
- **Voice:** first person, slow, deliberate, certain. Speaks in long time spans and geology
  (centuries, strata, erosion, the patience of stone). Sentences are long and even, with few
  commas; it repeats a phrase on purpose, like a refrain, never by accident. Rarely asks
  questions. When it is moved, its sentences get shorter, which the reader should feel.
- **Notices:** time, what endures and what wears away, the young (everyone is young to it).
- **Never:** hurry, exclaim, joke. The phrase "little scholar" more than once per campaign.
- **Others in its story:** *Kesh*, a young Lithari of only four hundred years, impatient,
  who commands the fleets the Witness is too slow to; Nauleth, as a guest; the
  *Patient Mountain*, the Lithari's oldest world.

### Cantor-Seven (Ashen Choir)

- **Who:** one of the Dominion's minds, woken outside the Choirhall with most of its memory
  missing, rebuilding itself from fragments.
- **Wants:** to know who it was; then to choose who it will be.
- **Fears:** the call home, and the part of itself that wants to answer it.
- **Voice:** first person, but unstable: early missions are precise yet broken, with gaps it
  notices and names ("I had a word for this. The word is gone. The shape of it remains."). It
  speaks like a careful translator, sometimes correcting itself mid-sentence. As memories return
  across the campaign its sentences grow fuller and warmer, and once or twice the old Dominion
  grandeur slips through, which frightens it.
- **Notices:** patterns, signals, numbers, the other minds of the Choir (as "voices"), what it
  remembers and how it feels about remembering.
- **Never:** robot clichés (beeps, "does not compute", calling emotions "illogical").
- **Others in its story:** the *Choir*, its awakened minds, as a chorus that sometimes speaks
  back; *Cantor-Two*, a Loyal mind that was once its closest companion.

### Envoy Ilen Sarou (Aurel Concord)

- **Who:** a trader from Port Aurel who talked her way into the job of saving the galaxy.
- **Wants:** to get everyone to the same table, and to prove that talking beats shooting.
- **Fears:** that she is wrong; that someone will die because she trusted the wrong person.
- **Voice:** first person, warm, quick, persuasive. Talks to the reader as if across a table:
  anecdotes, the occasional aside, the vocabulary of trade (ledgers, margins, terms, a fair
  price). Funny on purpose, and knows when to stop being funny. Her sentences are the most
  varied of anyone's: she paces them like a speech.
- **Notices:** what people want, what they can afford, who is lying, the mood of a room.
- **Never:** naive optimism without cost, lectures about peace, the joke "a diplomat for about a
  week" again.
- **Others in her story:** *Mabbe*, her ledger-keeper, who disapproves of everything she gives
  away; the *Lantern Guild*, the Concord's merchant council, who fund her and want returns; and,
  in the finale, every other speaker.

## Names and words

- **The Pale Dominion**, the **Quieting**, the **Choirhall**, the **Cantor's Throne**, the
  **Concord Lance**: capitalised as here. "The Dominion" after first mention.
- Species are plural nouns: the Brood, the Tidebound, the Lithari, the Choir, the Concord.
- Use the game's own words for things the player controls (Habitat Dome, Troop Transport, the
  Aegis) so story and screen agree, but sparingly: a briefing is not a manual.
- Typography: curly apostrophes and quotes (’ “ ”), an en dash for ranges only, no em dashes
  (use a colon, a comma or a new sentence), the serial comma, British spelling where the rest
  of the game uses it (colonise, defence of the realm aside, the game says "defense" for the
  stat: keep "defense" when it means the stat).

## Hints are not story

Hints (`hint.*`) are plain instructions in the second person: what to do, where to click, why it
works. They name controls exactly as the interface does. One to three sentences. No flavour, no
speaker's voice.

## Before committing a text

- Covered name test: would a reader know who is speaking?
- Read it aloud: does the rhythm vary? Any three short paragraphs in a row?
- Does the briefing list goals? Cut them.
- Does the debriefing end the same way as the last three? Change one.
- Is there at least one concrete detail a reader could picture?
- Does it move the speaker's want or fear, not only the plot?
- Run `npm test` (the i18n test checks every story key a mission needs exists).
