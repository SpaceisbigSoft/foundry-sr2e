# Changelog

This is the history of the unofficial Shadowrun 2nd Edition system for Foundry VTT (system id `shadowrun2e_unified`; `sr2e` until v0.93.0), newest version first. Every rules change since v0.70.0 has a house-rule switch that puts the old behaviour back. The system was built with AI (Anthropic's Claude) under human direction, and it has not yet been play-tested at a real table.

## v0.99.7 — The Cast dialog's target number, a bigger NPC generator, importing your own data, a way in for new GMs (29–30 Nov 2026)
- **Fixed:** the Cast dialog's target-number preview now shows the same rows the cast rolls with: casting without a Sorcery skill (defaulting to another magical skill or Willpower, +8 at Willpower) and stacking spells. Before, a caster with no Sorcery saw TN 4 in the dialog and rolled against 12 on the card. These two rows are the rules, not situations, so they are listed without a tick box and can't be switched off.
- **NPC generator:** 14 more roles (33 in all): street samurai, mob soldier, syndicate lieutenant, gang boss, tactical police officer, corporate security mage, combat mage, security decker, bounty hunter, assassin, paramedic, mechanic, office worker and reporter. Their skills and gear follow the pattern of published SR2 opposition.
- **NPC generator:** a group's leader has a role of their own (a gang boss, a security chief from Threat Level 3, a tactical sergeant, a syndicate lieutenant). Two new group kinds: a syndicate crew and a corporate strike team (with a combat mage, a decker and a rigger).
- **NPC generator:** a chosen **Professional Rating** (1–4) for a person or a group instead of the Threat Level's; a group's leader gets one more.
- **NPC generator:** thousands more street names (built from word parts), and nobody in one group, organisation or name list shares one.
- **Import from Obsidian notes** (GM panel, Setup, Item catalogue): choose a folder of Markdown notes (or files, or a .zip). Each note with a `type` property (weapon, armor, gear, cyberware, bioware, spell, adept power, focus, cyberdeck, program, skill, vehicle, drone, critter…) becomes a catalogue entry, and its other properties fill the fields by the same column names the catalogue's row paste reads. SR2 notation is read as written: damage codes, "12 (c)" ammo, drain codes, "LOS (A)", "Willpower (R)", handling "4/6", and a weapon's class giving its skill. A preview shows what each kind makes, which notes are left out and why, and which values couldn't be read; then load it into the world or save it as a catalogue file. Notes marked `needs-review` or `draft` are left out by default. The format, a blank template and a made-up example folder are in `docs/OBSIDIAN-IMPORT.md`. The system still ships no book data: what you import is your own.
- **Import a file…** (GM panel, Setup, Item catalogue; it replaces *Load a catalogue file…* and *Import from Obsidian notes…*): one window for your own data. It reads workbooks and sheets (`.xlsx` from Excel or Google Sheets, `.ods` from LibreOffice, `.csv`, `.tsv`, in UTF-8, UTF-16 or older Windows text), web pages' tables (Google Sheets' *Web page* download, a saved wiki page), JSON lists of records and JSON Lines, Markdown notes (with properties, or with their stats in a table), the system's own catalogue files, and `.zip` files of any of them; an old `.xls` is refused with a hint to save it as `.xlsx` or `.csv`. Every sheet or table found is listed with its columns, examples and what each column reads as: point a column the system doesn't know (`Dmg Code`, `Conc.`) at a field, or a Type value it doesn't know (`Hold-out`) at a kind, and the summary updates as you choose. The choices are remembered for the next file with the same columns. A sheet's tab or a file's name gives its kind (*Spells*, `cyberware.csv`, *Drones*); vehicle and critter rows become actors. It copes with real sheets: a title row above the header, the header repeated before each section, names in a column not called Name (*Subcategory*), a *Category* of section headings (*MELEE WEAPONS* marks melee), weapon classes as kinds (*Heavy Pistol*), common German, Spanish, French and Italian headers and kinds, `550¥`, `~900`, decimal commas, `Reach/Ammo` and `Speed/Accel` columns, a *D* tick under *Drone?*, and values a sheet program turned into dates (Handling 4/8, Concealability 2/9) read back as written. When the same thing is in two files, the file read later wins. How to lay out your data, and blank sheets for every kind (`.xlsx`, `.ods`, `.csv`), are in `docs/BRING-YOUR-OWN-DATA.md` and `docs/import-templates/`.
- **Note:** the same seed now rolls a different person or group than before (the new roles and street names use the dice differently), so a Scene builder row saved with an older seed shows new people; roll again or keep what you created.
- **Security (code audit):** GM-only cards (ID checks, recognition, bug sweeps, Heat, datatrails, Matrix host and security cards, and others) no longer carry their dice to every player's client. A player's own card can resolve damage for at most 12 targets, only on its own scene. A player's request to draw a grenade or gas cloud must come from their own blast card or a gas device of theirs that went off, with sizes and a rate limit from the rules. Only a GM's client decides region entries and undo steps. Socket replies are accepted only from the GM a request went to. Names in chat cards can no longer carry inline rolls or links (`[[…]]`, `@UUID`). GM-only values that stay readable from a player's browser console (such as a spirit's true name) are listed in `docs/AUTOMATION.md`.
- **Import a file… (audit):** limits on characters as well as cells, shared across zips and the workbooks inside them, so a small crafted file can't freeze or crash the GM's tab; long lines no longer slow the readers down; a column or property named like a built-in (`Constructor`) imports as a normal field; Markdown note tables can't set raw `system.*` fields; starter kits from files are capped and checked; a workbook is read by what it really is, whatever its extension.
- **Fixed (audit):** a house rule written as a table in the advanced JSON no longer slips back to the book value after a reload. A big world-time jump asks its question before GM automation queues up, so nothing waits on the dialog. A GM action that runs long warns the GM again later instead of only once. A chat-card button that fails says so and works again. Wound modifiers work whatever order a house-rule table lists them in, from one table. Failed saves of game state are reported instead of silent. Money and Karma changed on two clients at once both count. A double-click on a sheet button runs it once. The Loot window and house-rule saves do less work. Timed Matrix psyche effects end on time.
- **Fixed (audit):** names in all chat cards (roll requests, a dismissed spirit, trades, approvals, team Karma, vehicles and security, the Matrix, clinics, safehouses, subduing and more) can't carry inline rolls or links: a character named `Joe [[6]]` shows its name, not a finished-looking roll.
- **High- and low-frequency hearing:** a Perception test for a sound above or below human range needs the right cyberears.
- **Removed (audit):** the old *Load a catalogue file…* and *Import from Obsidian notes…* windows (Import a file… does both), unused code, styles and texts; the old review and test-plan documents moved to `docs/archive/`.
- **Releases (audit):** the release job runs the Linux and Windows tests first, publishes only from `main`, holds write access only for the publishing step, and uses pinned actions; it refuses a version with no changelog section. Quench tests load only when the Quench module is active.
- **Security (live attack test):** a player's card can no longer be sent back as a re-roll to make the GM's client resist the same NPCs again; a target counts as on a card's scene only with a real token there (a token Foundry prepared but never placed fooled the check); a GM resisting for a target on another scene than a player's card is asked first; Undo of a player's step lists the values that player's client reported and asks before writing them back.
- **Set up your campaign:** a GM tour and a GM journal, *SR2e: set up your campaign*, that walk a new campaign through, one decision at a time: the demo, the rules source, house rules, initiative, the item catalogue, characters, players, tokens, a scene, NPCs and the first combat, then the every-session checklist. The tour only points; the journal's buttons do each step, and its *Done* ticks keep your place. Start it from the welcome window, from **Set up your campaign** at the top of Setup, or from the SR2e tools window.
- **A welcome on a new world:** the GM's first sight of a brand-new world is a short welcome (Set up your campaign, try the demo first, or the GM panel tour) instead of a card listing data updates.
- **Tours:** the GM panel tour starts with what a new GM needs (the demo, the rules source, house rules, initiative, players, tokens, the catalogue, kits, the Scene builder, the NPC generator) and ends with Undo; the sheet tour shows the creation wizard; the Add-window tour covers finding, haggling, the approval queue and kits; steps find their target in Play mode and the Compact layout. The tours are at the top of Setup, on the guide window's title bar and in the SR2e tools window.
- **Setup:** a *Getting started* section first, an **Edit house rules…** button and an **Initiative** choice beside the rules source, a note that a player making their own character needs Foundry's *Create New Actors* permission, and a note that a new world has nothing to buy until you import your data. A character with no creation record shows **Create character…** first in its setup notes.
- **Guide:** *Start here* is five topics, with a new *Your first session*; the rules-change topics moved to a new *What changed* at the end; the GM panel's tabs and views, **Armory**, **Import a file…**, Undo of a player's step and Resist off the card's scene described as they are now. README *First steps* and TROUBLESHOOTING (a player can't see or create their character) updated.
- **Guide:** the GM's topics are a section of their own, **For the GM**, after the players' categories and before *What changed*, in the guide window (the GM only) and in `docs/PLAYER-GUIDE.md` (its own top-level part and contents entry). *Using Item Piles instead* moved there (it is world setup). The GM panel's button now reads *SR2e guide*.
- **Fixed:** deleting an attack or damage card closes its open "Defend now?" or "Resist now?" question.
- **SR2e tools window:** grouped by what you are doing (In a fight, Your character, Help, Your settings; for the GM: Run the session, Prepare, Book rules), with a search box, one line per tool (hover for what it does) and folding groups it remembers. A GM opens it on the GM's tools, with a **GM / Players** switch; the three tours are one **Tours** row.
- API changes: none.

## v0.99.6 — Area colours, finished (29 Nov 2026)
- **Fixed:** in the light Corp theme, the street-and-social strip under a window's title bar was hard to see against the title bar; a thin gap in the window colour now separates them (every theme).
- **Fixed:** the knockdown test's card is in the combat colour and a spirit's resistance to banishing in the magic colour (they showed in the street colour).
- API changes: none.

## v0.99.5 — One design across the windows (29 Nov 2026)
The owner's design choices from the 29 Nov UI review, applied everywhere. No rules change.
- **Buttons in four kinds:** the main action of a window or dialog (Roll, Next, Finish, Build the scene, Buy, Create, Save) stands out in the accent colour; ordinary buttons as before; minor ones (Cancel, Later) are plain text; a button you can't use now is dimmed and lightly hatched with a solid edge (no more dashed edges, which used to mean several things). Disabled fields are solid-edged too.
- **One checkbox style** everywhere, including the Add window's and catalogue's category filters and a crew seat's Ready mark; a checkbox lines up with the first line of a long label.
- **Three heading levels:** the window title, the section (capitals in the area's colour with a coloured rule under it) and the subsection (small grey capitals). The same sizes on every sheet, dialog, the GM panel, the wizard and the guide; rich text keeps its own headings.
- **One colour per area:** combat, magic, the Matrix, rigging, street and social, and health keep the same colour on sheet tabs (the selected tab is underlined in its area's colour), section headings, chat cards, item sheets, roll dialogs (a strip under the title bar), the GM panel and the tools window, in Street, Corp and High contrast. Every chat card kind now belongs to an area.
- **The combat tracker in SR2e's look** (the owner's exception to "one theme per window"): the whole tracker, in the sidebar and popped out, takes the player's theme (its own controls stay in the tracker's header, not the pop-out's title bar): the acting row in the combat colour, initiative scores in the number font, the wound chips (L, M, S, D) and the initiative-rules strip in the palette.
- **The sheet's action bar by area:** the main actions (Attack, Reload, Full defense, Delay, Initiative, Cast, Jack in, Drive, as the character has them) in one row, grouped by area with a coloured edge; the rest behind **More…** at every width, listed by area; the urgent ones (a jam, held, prone, on fire) always after the row.
- API changes: none.

## v0.99.4 — Initiative rules switch, long names on chat cards (29 Nov 2026)
- **New: choose the initiative rules (GM).** The combat tracker's header has a list for the GM: **SR2: Combat Phases** (the book's own, the default), **SR3: Initiative Passes** or **SR1: actions every 7**. Players see which one is in use, the tracker shows the phase or the pass, and a chat note tells everyone when the GM switches. Ties follow each edition's rule (SR3: first-pass score, then Reaction; SR1: an earlier action, then Reaction, then a die). A surprised combatant loses their first action under each. Older worlds get a one-time note to the GM that the setting is there.
- **Fixed (live test):** a Surprise test rolled before **Start Combat** counts for the first Combat Turn and gives the first turn to the first who may act; the tracker's Combat Turn banner goes when the combat is deleted.
- **Fixed:** a long speaker name on a chat card (such as "Noor “Soot” Underwood (The Broken Zealots, leader)") wraps inside the card instead of running past its right edge; a card button whose text wraps ("✓ … defended" with a long name) grows to fit instead of spilling over its border.
- **Fixed (the UI review of 29 Nov 2026):** a dialog list with a long choice (Notice's senses, First aid's patient, the attack's Target, a long name) takes the row under its label instead of cutting its text; Roll privacy shows its two lists side by side under column headings, each as wide as its longest choice; a long name in a sheet's header gets a smaller font to fit, then ends in "…" with the full name as its tooltip; an NPC's attribute boxes hold the value and both − / +; the weapon's Armor list says "Auto" (what it picks is the tooltip); the cyberware's Reflexes, an item's narrow lists, the site's Response force, the vehicle's Sensors row and the catalogue's list fit. A GM tool's footer button, the Scene builder's footer and the bug report's address wrap inside a narrow window; the status strip's long weapon name ends in "…".
- **Fixed (wrong text on screen):** the house rules window no longer shows a source file path, and its defaults read "Default: on", "Default: Combat"; the GM panel's Undo line reads "Card “Assault rifle (FA ×3; Range: short, 11S)” deleted"; a failed Matrix system test reads "Analyze host fails: no more successes than the host's 5."; the spell dialog names the Drain Level; the attack summary has no stray "·"; "Cyberdeck (MPCP 6): MPCP 6" reads "Cyberdeck: MPCP 6"; one "Jacked in" tag, and the status tags in one case ("Broken", "OK"); dice in the book's style (1D6).
- **Readability:** the selected half of Edit/Play is clear in Corp and High contrast; Corp's dice formula bars have a visible edge; hints and labels one step brighter (Corp: darker) in every theme; normal line spacing for the labels in House rules and Roll privacy; the Scene builder's place descriptions in normal case; the "Attached" heading at the section-heading size; the shop shows "—" for no Availability.
- **Releases publish themselves:** a new version pushed to the repository makes its GitHub release on its own, after the tests and build pass, so an update reaches Foundry's **Update** button without a manual step. Small fixes are gathered into fewer releases.
- **The update link survives a local install:** the install addresses are in the repository's `system.json` too, so a copy installed from the source (not from a release) still gets Foundry's **Update** button.
- API changes: none.

## v0.99.3 — Every chat card in one look (29 Nov 2026)
- **Changed (the owner's decision):** every chat message now has SR2e's card look, not only SR2e's own cards: Foundry's own cards (such as a new world's welcome cards), typed chat, Foundry's dice rolls and other modules' cards get the same panel, so the chat log no longer mixes light and dark cards. They get the plain shell only; the outcome colours and the other decorations stay on SR2e's own cards.
- **A new cover picture** (the README, the release and the background of new worlds on Foundry's setup screen): the same runner team in a neon alley, painted by the owner on his own PC with Qwen-Image 2.1, an open-weight image model, from Claude's brief; Claude added the title. The credits in `LICENSE.md`, the README and the in-game guide say so.
- **New screenshots** of the current look (the README and the system's media): a character sheet beside an attack with Defend and Resist, and the SR2e tools window.
- API changes: none.

## v0.99.2 — Live-run fixes for vehicles, security and ware (29 Nov 2026)
Fixes from the v0.98.0 and v0.99.0 live runs. No rules defaults change.

**Since the last release (v0.92.5)**, in short (each version's own entry below has the details):
- **A new system id, `shadowrun2e_unified`** (v0.93.1), because another Shadowrun 2e system for Foundry also uses `sr2e`; SR2e asks before it updates a world and never updates another system's world.
- **Docs and policy** (v0.93.1–v0.93.2): which Foundry versions work, `docs/AUTOMATION.md`, `docs/TROUBLESHOOTING.md`, the data formats, a take-down statement, tests on every push.
- **Table speed** (v0.93.3): the GM's Roll request card, Roll at once, Defend and Resist previews, Karma Pool dice in every roll window, coloured pool dice, the book's Skill Web, your own skill and attribute lists.
- **Readability and polish** (v0.93.4–v0.93.5): the Follow Foundry theme, real High contrast, visible checkboxes, bigger targets, a 1024×768 fit, Edit | Play, sort and filter, the next step highlighted on cards, greyed actions with a reason, pins by dragging, a vehicle status strip, a party view.
- **Imports** (v0.94.0): characters from Nullsheen and futurekill files, with a preview, and re-importing updates the same character.
- **Hidden information and automation** (v0.94.1): roll-privacy defaults, secret roll links, NPC TNs kept from players, typed physical dice, re-rolls on the same card, one Automation window with Manual table, ruleset presets.
- **Crowds and gear** (v0.94.2): accessories as items, containers, giving and looting without a module, the GM's catalogue in a world compendium, grunt groups in the tracker, crew stations, reverting an advancement.
- **Rules completeness, about 155 book rules** (v0.95.0–v0.99.1), each with a house-rule switch back: core and combat (v0.95), health, sorcery and spirits (v0.96), the Matrix by VR2 (v0.97), vehicles and security by Rigger 2 and the Corporate Security Handbook (v0.98), gear, cyberware and bioware (v0.99).
- **Live-run fixes** (v0.95.1–v0.96.5, v0.97.1, v0.99.1 and this version).

**In this version:**
- **Fixed (security):** a player can no longer command, drive or fire drones he doesn't own by adding them to his rigger's list: the GM gives him ownership of a drone to lend it (a foreign drone stays listed, marked, with its Unsubscribe button); a teammate's drone in a player's list no longer makes him its network rigger.
- **Fixed (GM secrets):** the GM-only search, sniffer, police, motion-sensor and ED/ECD cards carry their dice in the text only, so no player's client receives the roll.
- **Fixed:** the clinic tool's "Remove cyberware" and "Set a ware's damage level" work; the GM's Apply on a player's surgery card is no longer refused under the book rules, and its confirm names the real item; motion and vibration sensors count movement once (and show their TN rows); a damaged orthoskin no longer gets the "only the better armor counts" note; no Comprehension Test for the drone the rigger is jumped into; a fresh MIJI roll with the same faces as an earlier one applies; double clicks on Repair, the captain's chair and the Signal Monitor regeneration run once.
- **Changed:** the surgeon's fee is sized by the ware's Essence before the surgery (was after; Cybertechnology prices surgery by category only, so sizing by Essence is the system's reading). "Release vehicle" keeps the rigger aboard (by design: leave the seat with the crew tool).
- **Wording:** the GM's install toast says the ware went in (with its warning); the install box unticks after a refusal; "1 box cleared"; MIJI says how many boxes landed; "No further cyberware is damaged."; removal, sniffer, police and clinic cards show their TN rows; hours under a day to a tenth, in the reader's number format; the GM tools' actor lists start at "(choose)"; an old access card says its rule is off instead of rolling under it.
- API changes: none.

## v0.99.1 — Ware damage proof timing (28 Nov 2026)
- **Fixed:** a repair card had to be newer than the damage it clears, but the damage's time was read from Foundry v14's server clock, which isn't a calendar time, so every card passed; it now uses the same clock as the cards (found in the live run).
- API changes: none.

## v0.99.0 — Rules completeness: gear, cyberware and bioware (28 Nov 2026)
Book rules from the Core Rulebook, Shadowtech, the Street Samurai Catalog, Cybertechnology and Fields of Fire that the system didn't have yet. Each has a house-rule switch whose other choice puts v0.98.0 back: `RULES.WARE_V99`, `RULES.CLINIC_V99`, `RULES.KIT_V99`.
- **Cyberware and bioware:** boosted reflexes refused beside wired reflexes or a control rig; cyberlimbs' own Strength and Quickness (base 3, troll 8), enhancement Essence, the average caps and leading with a cyberarm in melee; bioware recovery × 3 (cultured × 2); the trauma damper's Stun cut; orthoskin and dermal plating refused together (the better counts).
- **Clinics and ware damage:** finding a shadow clinic for alpha, beta and delta grades (a GM tool; a contact's test); the surgeon's fee and graded fees and care; the removal test; ware damage levels (Light halves, Moderate and worse stop it, Serious and Deadly add TN) and repair by level.
- **Gear:** Smartlink II extras and smart goggles; skillwires sharing their rating among active softs, a chip replacing the skill, the Skill Memory Table; the lined coat's +2 Concealability; NAGRL's frisk table and the chemical sniffer; the police check against legality (a GM tool).
- **Fixed before release:** existing cyberlimbs keep their Essence (a one-time migration marks the enhancement points already priced); removing an enhanced limb no longer gives Essence back; the surgeon's fee at its list price by the Essence lost (the grade multiplies the daily care); the ware damage record can't be cleared, flooded or dodged by a player; a player can't untick Installed to skip removal; the police check covers decks and foci and the GM's catalogue.
- API changes: none (new house-rule switches and GM tools only).

## v0.98.0 — Rules completeness: vehicles and security (28 Nov 2026)
About 35 rules from Rigger 2 and the Corporate Security Handbook that the system didn't have yet. Each has a house-rule switch whose other choice puts v0.97.1 back (Vehicles and rigging section): `RULES.VDRIVE_V98`, `RULES.VRIG_V98`, `RULES.VSEC_V98`.
- **Driving, vehicle combat and chases:** off-road halves a ground vehicle's Speed unless it has off-road suspension; a rigger's defaulting at half the usual steps; an active autonav in combat maneuvers; the ram's range check; hitting a wall or barrier; Speed capped at 1.5 × and vehicle Stress; the book's Maneuver Score chase (a GM tool: scores each turn, Hiding and Relocating) and the passengers' phase limit; gunnery's relative-motion and Maneuver Score rows; seat belts, APPS and crash cages, the Crash Test's Control Pool for passengers, and a Deadly passenger hit's Light to the vehicle; called-shot thresholds on vehicle parts; driving by datajack.
- **Rigging, sensors and electronic warfare:** move-by-wire, encephalons and cerebral boosters with the control rig; the opposed ECM Test (and optional ED); sensor result levels; missile fire modes and timing; the shared mount-point budget; network drones acting in the rigger's phase; Comprehension Tests; the captain's chair; flux modifiers (a GM tool); MIJI (intercept, meaconing, intrusion, jamming, interference) with Signal Monitors.
- **Building security and vehicle upkeep:** a security rigger's device and drone limits; the rigger perception table; accessing and decking a rigged system, and rigger combat; the rigger's Matrix penalty; motion and vibration sensors; the security ratings table; repair parts at 5% per box; modification prices and installation tests per item; a vehicle design calculator (a GM tool).
- **Fixed before release (security):** three reviews' findings: who counts as a passenger or a chase driver, the Maneuver Score roll's vehicle type and speed, a security access roll that could be deleted and rolled again, a resisted rigger-combat hit, a MIJI attack's defender dice and repeat applies, electronic-warfare ratings capped; GM buttons can't apply twice on a double click.
- **Fixed:** a Crash Test card no longer adds a stray +2 TN (a push gone wrong too).
- **Fixed:** the Matrix auto-apply line now says "nothing was applied" when the GM side refuses a forged maneuver result.
- API changes: none (new house-rule switches and GM tools only).

## v0.97.1 — Matrix fixes after the live run (27 Nov 2026)
- **Fixed:** suppressing a crashed IC (and a parry, evade or position) now lasts only while the decker stays in that host: moving to another host and back, or jacking out, ends it (VR2 p. 40). A release after leaving adds nothing to the tally.
- **Fixed (security):** a won position and an improvised attack are now recorded on the host by the GM side, capped by the dice the decker really had; a player could no longer give themselves a bigger bonus by editing their own character's data, and an improvised attack gives back only the points it took.
- **Fixed:** a tar baby or tar pit that beats a player's defense now crashes itself through the GM (no permission error for the player), and a player's Slow lowers the IC's Initiative through the GM's Apply instead of asking the GM to do it by hand.
- **Fixed:** a player's Cook and Installation tasks for a deck part are rolled secretly on the GM's side; the player no longer sees the GM's numbers (VR2 p. 77).
- **Fixed:** a card's follow-ups (such as a decryption's host change after a Karma re-roll) no longer wait for Dice So Nice to finish its animation, which never ends in a hidden browser tab.
- **Fixed:** the decker's sheet shows the new Detection Factor at once after a suppression or release; the data bomb card names the file; a choice card's buttons are disabled once it is answered; Analyze Host's "tell all" hint only shows when it can matter; the GM's confirm box for a Matrix request says in words what it does; no empty "no change" note after one.
- **New (optional):** the automation setting "Apply players' Matrix maneuvers by themselves" (off by default): a player's parry, evade or position result applies on the GM's side without the two clicks.
- API changes: none (a new automation setting `autoApplyManeuvers97` only).

## v0.97.0 — Rules completeness: the Matrix (27 Nov 2026)
About 30 Matrix rules from Virtual Realities 2.0 that the system didn't have yet. Each has a house-rule switch whose other choice puts v0.96.5 back (Magic and the Matrix section): `RULES.MXIC_V97`, `RULES.MXOPS_V97`, `RULES.MXLIFE_V97`.
- **IC and cybercombat:** crashed IC can be suppressed instead of going on the tally (−1 Detection Factor each, released later); black IC's last shot at the MPCP after a kill, and the run's downloaded files wiped; improvised attacks; parry lasting until the opponent's next attack, position as −TN or +Power (and it can backfire), evade for net Combat Turns; the ripper's chip damage; tar baby and tar pit as opposed tests; scramble IC's poison test; data bombs on the tally and the Defuse utility; reality filters as an extra Response Increase level; non-combat actions per turn; running a hot deck cool costs 1D6 Initiative.
- **System operations:** Analyze Host tells one item per net success; Analyze Subsystem, Crash Application, Decoy, Disinfect, Dump Log, Locate Decker, Locate Frame, Locate IC, Retrain and Scan Icon; Validate Passcode's superuser and supervisor levels and its duration in days (an active alert deletes passcodes); Slow's and Restore's tests; interrogation question modifiers and "the host doesn't hold it".
- **The decker's life:** recovery tests from psychotropic IC (weekly, daily for Matrix maniac); unsold paydata losing a point a day; Cook and Installation tasks for deck parts; otaku channels as skills, complex forms by the book with their limits, and the living persona's free Armor; launched IC gets a hidden token beside its host on the Matrix scene.
- API changes: none (new house-rule switches only).

## v0.96.5 — Team Karma when the GM re-rolls a player's card; holding (27 Nov 2026)
- **Fixed:** when the GM pressed a Karma button on a player's card and the Team Karma Pool had to pay, the pool was not charged but the re-roll still happened. Now the pool pays, and if the pool can't be saved, nothing is re-rolled.
- **Fixed:** a hold can only be tried by the holder's owner or the GM (before, a player who only observed a character could roll its hold test).
- API changes: none.

## v0.96.4 — Interception and region entries in Foundry v14 (27 Nov 2026)
- **Fixed:** a move past an opponent in a fight offers the interception again. In Foundry v14 a token's position follows its movement animation, so when the move was reported the token still seemed to stand where it started and nobody was offered (Core p. 83).
- **Fixed:** a camera or other watched region notices a token walking in on the move itself, not a move late (same cause).
- **Fixed:** a ward is checked from where an astral token really stands when it moves again before the last move has finished drawing (same cause).
- API changes: none.

## v0.96.3 — Engulf's lines on a damage card (27 Nov 2026)
- **Fixed:** an Engulf that does damage now shows its entry line (drawn in at walking or running pace) and the escape line on the resist card; before, only an Engulf set up as effect-only had them (Predator and Prey p. 89).
- API changes: none.

## v0.96.2 — Card wording fixes (27 Nov 2026)
- **Fixed:** the ward ritual card's title no longer says "÷ successes" under the book's ward rule (the ritual takes its Force in hours).
- **Fixed:** a Confusion or Fear card names the victim's Willpower as its TN (it read "TN = …'s Fixed" when the power's own TN source was fixed).
- **Fixed:** the resist prompt for a critter power says "uses … (rating N)" and "Resist the power", not "casts" and "Resist the spell".
- API changes: none.

## v0.96.1 — Live-check fixes (27 Nov 2026)
- **Fixed:** an elemental on an unlinked token that was given services again after departing no longer loses them all at the next world-clock tick (its cleared waiting clock read as time 0).
- **Fixed:** masking's second try (+2) and its limit of two now count: the try counter's key held a dot, which Foundry stores as nested data, so the count was never read back.
- **Changed:** magical defaulting picks the skill with the most expected successes at the casting TN, not simply the most dice (Magical Theory 3 at +2 now beats Willpower 4 at +8).
- **Fixed:** no "fully cured" card when an addiction's rest ends while the character is addicted again; the interrupted-rest note no longer reads "1 successes"; the watcher summon card's title shows the hours TN it rolls against; the exclusive-spell stacking warning shows its apostrophe; the withdrawal and Neuro-stun TN rows carry ids, so re-rolls and GM TN changes keep them.
- **Changed:** a departed elemental's card asks the GM to take its token off the scene (the system doesn't delete it: an unlinked token is the spirit itself).
- API changes: none.

## v0.96.0 — Rules completeness: health, sorcery and spirits (27 Nov 2026)
About 45 book rules the system didn't have yet. Each one has a switch in the GM's house rules whose other choice puts v0.95.1 back. *Rules completeness (v0.96.0)* in `docs/VERIFY.md` says what each does, its book page and what was left out.
- **Resting and care.** A Stun rest that gets interrupted keeps its first roll as a cap; the rest card warns when the lifestyle is below the healing minimum; a doctor's fee per day is shown in the Rest dialog and charged when a doctor is involved; an NPC giving a player's character first aid posts a paramedic's fee with a Pay button (Core pp. 112–113).
- **Healing spells** stay sustained for their Healing Table time, divided by the successes left after the boxes (Core p. 155).
- **Patches and bioware.** An antidote on a dying patient counts as professional help (first aid may be tried again); dermal armor weakens patches and blood filtration stops all but the trauma patch; a stim patch can cost a magician Magic; the nephritic screen, trauma damper and pain editor do what Shadowtech says.
- **Addiction.** A drug can be both physically and mentally addictive; the tests come when the dose wears off; after recovery there is a rest period; forced withdrawal falls a point a day; each addicted week the GM gets a card for the Essence loss (Shadowtech pp. 87–88).
- **DocWagon.** The response time is rolled (by air or ground, HTR included); HTR has a fee that Gold halves and Platinum waives; Gold and Platinum take money off care.
- **Neuro-stun** leaves anyone exposed disoriented for an hour; a medkit lends its Biotech 3 to an unskilled healer.
- **Spellcasting.** A magician without Sorcery can default from Magical Theory, Conjuring or Enchanting; an area spell can be shaped smaller or larger with withheld dice; stacked spells add +2 TN each; the cast card gives onlookers' Perception TN to notice it; totem dice count as Magic Pool dice; the Armor spell counts half its successes; centering can help the casting or the Drain test.
- **Foci, wards and initiation.** No more active foci than Intelligence (players are refused, the GM warned); a ward falls when its days run out; quickening, anchoring and masking work the Grimoire's way; a dispelled spell's effect shrinks with its Force; Grade 0 can be ticked on the sheet.
- **The importer** fills core spells' drain codes and prices adept powers by the book's bands.
- **Spirits.** An idle bound elemental uses a service a day; its unused Aid Sorcery dice can help spell defense; tech melee upgrades don't add Power against spirits; a GM tool for spirit against spirit; a disrupted spirit returns after 28 − Force days; only the true-name holder can banish a free spirit; watchers by the Grimoire.
- **Astral.** Astral combat can use Unarmed or Armed Combat; reading an aura again costs +2 TN each time; reflecting uses only the shielding dice and can bounce again; cleansing is limited by grade and causes Drain; a perceiving magician fights with the Astral Combat Pool.
- **Critter powers.** Confusion and Fear are opposed tests (Essence vs Willpower).
- Not built from these areas yet: radiation by rads, replacement body parts, the ally design test, great forms, critter stat lines, circle and lodge target numbers, splitting a spell over several targets.
- API changes: new `RULES.HEALTH_V96`, `RULES.SORCERY_V96`, `RULES.SPIRITS_V96`; new data fields on existing types (addiction entries, barriers, the character's astral pool count); no new document types.

## v0.95.1 — Live-check fixes (27 Nov 2026)
- **Fixed:** a GM paying a Karma re-roll (or avoided disaster) on their own card from the Team Karma Pool no longer freezes: the payment waited for the GM lock its own re-roll was holding, and every later GM action hung until a reload.
- **Fixed:** a social test against an NPC's racism now hides its target number and modifiers from players on the posted card too (social tests are contest cards, which the check didn't read).
- API changes: none.

## v0.95.0 — Rules completeness: core and combat (26 Nov 2026)
About 25 book rules the system didn't have yet. Each one has a switch in the GM's house rules whose other choice puts v0.94.2 back; the two the book calls optional (stray shots, Fields of Fire suppressive fire) and contact upkeep ship off. *Rules completeness (v0.95.0)* in `docs/VERIFY.md` says what each does, its book page and what was left out.
- **Too hurt to act.** When wounds take a character's Reaction to 0 or less, they take no actions in the fight: no turn in the tracker, the action buttons greyed with the reason (Core p. 112).
- **Quick draw.** Attacking with a holstered pistol on your action now asks: quick draw (Reaction vs 4, +2 without a quick-draw holster, +2 with a second firearm) to draw and fire in one action, or draw first for a Simple Action. A quick-draw holster no longer draws for free (Core p. 82).
- **Surprise.** Anyone out-rolled by an opponent who beat nobody themselves takes no actions at all in the surprise turn, and allies no longer block each other (Core p. 86).
- **Subduing.** Only Stun weapons can subdue. When your subduing blows fill someone's Stun track, Hold (from close by) takes control of them; that Stun wears off a box a minute unless you keep control with the maintenance test (Hold again); Let go ends it and takes only the subduing Stun off (Core p. 103).
- **Against a wall and interception.** A stagger back into a wall gives +2 on melee tests until the token moves (Core p. 102). In a fight, passing within 1 m of an opponent whispers them an Intercept button: a free melee attack at TN 4, the one passing on full defense (Core p. 83).
- **Pools.** The Spell and Hacking Pools refill at the start of each of your actions, like the Combat Pool; spell defense dice go back to the Spell Pool then, and you are told (Core p. 84).
- **Gunfire rules from the book** (each a GM house rule, Ranged combat): a laser sight stops helping in mist, fog, rain or through smoke; with two guns each keeps its own recoil and takes the other's leftover recoil; an aim held over several Combat Phases is lost to pool dice.
- **Explosive rounds can misfire**: an attack of all ones posts a card, and the shooter resists the weapon's normal damage with no Combat Pool.
- **Shotgun shot**: a target behind others in the spread rolls one more resistance die for each of them.
- **Grenades indoors**: walls that hold bounce the blast back, and each target's Power now counts the returning wave along its own line (shown as "+N rebound").
- **Optional, off by default**: stray shots from walking full auto (a GM card to test everyone in between), and suppressive fire the Fields of Fire way (rounds over an area, tested against whoever shows themselves).
- **Team Karma Pool by the book:** the GM lists the team in the Team Karma window; members pay in from their own Karma Pool, give more for good, and can draw on the team's pool wherever they spend Karma (re-rolls, avoiding a disaster, buying a success, Karma dice in roll windows). A member leaving takes half of it away.
- **Racism:** the GM's new "Book rules" tool rolls an NPC's racism; social tests against that NPC add it for the speaker's metatype, offset by a secret Charisma test.
- **Training:** the Instructor button first offers your own training test, which divides the time; an instructor adds one success for every two of theirs.
- **Athletics:** jumps use Strength, Body and Quickness and are rolled against the distance to clear; treading water and floating join swimming.
- **Lifestyle and contacts:** missed payments are rolled for each month (1D6 against the months missed), a lifestyle owned outright can be sold, and after legwork the GM gets the time to arrange the meet and the contact's fee. Contact upkeep is an optional house rule (off).
- **Group tests (GM):** one Perception test for a group, and a leaderless group's averaged ratings.
- **Fixed:** the Loot window no longer throws an error the first time it opens.
- Not built from this area yet: gangs, tribes and followers at creation, and the street dialect named automatically.
- API changes: none removed. New relay ops `melee95` and `core95`; the `teamKarma` op takes more requests; new rule groups `RULES.CORE_V95`, `RULES.FIRE_V95`, `RULES.MELEE_V95`.

## v0.94.2 — Crowds and gear (26 Nov 2026)
- **Accessories as items:** drop a scope, laser sight, gyro, silencer and so on onto a weapon's row (or its sheet) and it sits under the weapon; its effect counts in the weapon's rolls without changing the weapon's own fields, and taking it off puts things back. **Make accessory items** on a weapon turns its accessory fields into items (and **Back to fields** undoes it); the GM's tools window does many at once. Nothing is converted by itself. Dropping a clip on a gun reloads it. A program kept on a deck loads only while that deck is in use.
- **Containers:** mark any gear as a container (a bag, a vehicle's boot, a safehouse stash) with an optional weight limit, and put weapons, armor and gear in it by dragging or with **Put in…**. A packed gun isn't ready, packed armor isn't worn, and a bag left behind leaves its contents behind. Deleting a weapon or bag frees what was on or in it.
- **Give, stash and loot without a module:** **Give to…** on an item row and **Give nuyen…** beside the nuyen box, or drop the item on another character's token. Between your own characters (or into a safehouse) it moves at once; to someone else's it goes on an Apply (GM) card that shows what arrives. A bag moves with what is in it, a gun with its accessories. The GM marks a token **lootable** (or **free for all**) from its HUD, and players take from it in the **Loot** window (SR2e tools). *Using Item Piles instead* in the player guide says what to switch off.
- **The GM's catalogue lives in a world compendium**, not one big setting: the first time the GM loads the world it is copied there (nothing is deleted until the GM presses **Remove the old copy**), and it can be carried to another world with Foundry's compendium tools or the catalogue file.
- **Grunt groups in the tracker:** grunts of one morale group share a combatant group named with how many are still standing (settings *Group grunts in the combat tracker* and *Grunt group initiative*: each grunt rolls, or the group shares one score).
- **Crew stations on the vehicle sheet:** a tab for the driver, each gunner and sensors, each crew member seeing their own station's actions first, with a ready mark the GM can see and clear.
- **Undo an advancement:** **Revert** on a line of the advancement log (from this version on) puts the raise back and refunds what it cost; a player whose ratings are locked asks the GM with an Apply (GM) card. Only the newest raise of a value can be reverted, and initiation can't.
- **Small fixes:** *Add to combat…* in the Actors sidebar puts actors in the tracker without tokens; the GM sets a table default for folded dice, and each player can still choose; *Clear my targets at the end of my turn*; the Setup line warns about a custom bonus naming a skill the sheet doesn't have; an area spell or blast leaves its caster out of the targets (with a reminder); one selected token of yours decides who shops, on a shared login too; two target-picker labels are now translatable.
- API changes: added `nesting` (accessories, programs on decks, containers), `trade`, `catalogueCompendium()` and `removeOldCatalogue()`; `exportTemplates()` now moves the catalogue into its world compendium and opens it. Nothing was removed.

## v0.94.1 — Hidden information, re-rolls on the card, typed dice, automation (26 Nov 2026)
- **A table default for roll privacy:** in *Set roll privacy* the GM can set *GM only* or *Blind* for each kind of test; players can then only make those cards more private (the less private choices are greyed for them).
- **Secret roll links:** add `secret` to a roll link or `/sr2`, for example `@SR2Test[perception tn 5 secret]`, and only the GM sees the card.
- **NPC numbers stay with the GM:** on the cards of tests no player owns, players see the successes but not the target number in the dice line or its modifiers (setting *Hide NPC target numbers from players*, on by default; a card title that names its TN, such as Drain, still shows it). **Floating damage** shows for the GM and the token's owners only (setting *Who sees floating damage*) and waits for Dice So Nice's dice to stop. All of this hides things on screen; it isn't security.
- **Re-rolls update the same card:** a Karma re-roll, an avoided disaster or a bought success changes the card itself; the re-rolled dice stay on it greyed and struck through, followed by the new ones. A re-rolled attack prompts the targets that haven't defended yet. Once a target has defended or resisted, the card's result can't be changed with Karma any more. The GM's setting *Re-rolls update the same card* switches back to a new card each time; contest and street cards still make a new card.
- **Type your physical dice:** the skill, attribute, attack and spell windows have *I rolled the dice myself*: type the successes (and tick *every die came up 1* for a disaster). The card says *Typed*, nothing on it applies by itself, and the GM applies it. Setting *Typed physical-dice results*: everyone (default), the GM only, or no one.
- **One Automation window** (Configure Settings) gathers everything the system does by itself, apart from the rules, with **Manual table** at the top: it switches all of that off (no auto-applied cards, no NPC auto-resist, no Defend window popping up, no floating damage, detection rolls and IC launches by hand) while rolls and buttons keep working. Stored settings aren't changed, so switching it off puts everything back.
- **Ruleset presets** at the top of the house-rules window: *Book rules*, *Revamp* and *Light automation*, each listing what it will change before it does.
- **Imports:** a refused file no longer makes and deletes an empty character, its preview no longer says where it was read from first, and a contact written "Doe, Jane" comes in as "Jane Doe".
- API changes: nothing removed; the inline-test grammar (and so `rollTest()`) takes `secret`.

## v0.94.0 — Imports (26 Nov 2026)
- **Bring your character from Nullsheen:** the character import window (a character's Bio tab, or the GM's *New character from a stat block*) has a **Choose a file…** button. A Nullsheen generator file brings in the name, metatype, attributes (natural and augmented), skills with concentrations and specializations, cyberware and bioware with grades, spells, adept powers, weapons, armor, gear, foci, contacts, nuyen, Karma, lifestyle and notes. SR3 files are read too, with a warning that their values may not match SR2.
- **Bring your character from the futurekill SR2 system:** a character exported there with Foundry's *Export Data* is read the same way, its item types mapped to SR2e's (metavariants become their base metatype; programs, vehicle mods and other things SR2e's import can't carry are listed in a warning).
- **The preview shows what will come in** before you import, with every guess and everything skipped listed. Nothing is uploaded: the file is read in your browser. SR2e ships nothing from either tool; only your own files are read.
- **Importing the same file again updates the same character:** items with the same name are updated, not doubled, and the GM is asked whether to update the character imported before or make a new one.
- API changes: `importCharacter()` also takes a Nullsheen or futurekill file's text; nothing was changed or removed.

## v0.93.5 — Interface polish (26 Nov 2026)
- **The next step stands out on chat cards:** the button you should press next is highlighted for you (your character's Defend or Resist; for the GM, an Apply (GM) button or the NPCs' rows), and each target's row reads "✓ Raptor defended" once it is done. The attack card's banner now says where things stand: "Hit (2): awaiting defense", then "1 of 2 defended", then "every target defended".
- **Cards say the result once:** under the banner, the big success count gives way to one line such as "4 successes · 5 dice vs TN 3", in the normal text colour, so red and green no longer clash on one card.
- **The attack window shows only what applies:** the full-auto rounds and the spray list appear only while FA is the firing mode (what you typed in them is kept). **The Perception modifiers** in the sneak and perceive windows are grouped by sense (observer and surroundings; sound, smell, touch and taste folded until you need them).
- **Actions greyed with a reason instead of hidden:** Full defense, Hold and Delay outside combat, Initiative with no encounter, Reload with nothing to reload, a magician's Cast, Summon or Assense without spells or the skill, Jack in with no deck in use, Drive with no vehicle, the Matrix buttons before you jack in, Jump in without the control rig the rules need. Hover a greyed button to see why.
- **The action bar keeps its order:** the buttons no longer move when a combat starts. In a window narrower than about 1100 px the bar shows the main actions in one row and the rest behind **More…** (arrow keys inside it; Esc or a click outside closes it).
- **Firing-mode chips** on weapon rows show which mode is active (the one you last fired), filled and bold.
- **Pin by dragging:** drag a skill, weapon, spell, power or active effect onto the pinned bar to pin it, drag pins to reorder them (or Alt+← / →), and unpin with the ✕. Only the sheet's owners can change pins. The pin buttons still work.
- **The vehicle sheet has a status strip:** damage as text with its modifier, speed and handling, the pilot or autonav and sensor ratings, who is driving (and whether they are jumped in), the mounted gun lowest on ammunition, people aboard, and a jammed link or shot-out systems.
- **A party view for players** (SR2e tools, the button at the bottom of the Actors sidebar, or Alt+P): your own characters in full (monitor, pools, initiative), the rest of the party by name and picture, with a coarse wound state (unhurt, hurt, badly hurt, down) if the GM's new setting *Players see party members' wounds* allows it (on by default). It never shows more than you could see on that character's sheet. The GM sees everyone.
- **Progress bars on long jobs:** loading the catalogue and building a scene show a bar with "n of N".
- **The GM panel has 6 tabs instead of 9:** Scene, Combat, Party, NPCs, World and Requests. The Log (now **History**), **Setup** and **Tools** are buttons in the top row beside Undo, and the calculator and NPC generator moved to the NPCs tab. Old links and macros that open a tab by its old name still work.
- **Spend Karma with no Good Karma** shows one line saying nothing can be bought yet, greys the rows, and shows each buy button disabled with the reason on hover.
- The sheet no longer repeats the metatype as a chip above the action bar (the Metatype field shows it).
- API changes: `partyView()` was added, and `gmPanel()` takes an optional tab; nothing was changed or removed.

## v0.93.4 — Readability (26 Nov 2026)
- **Checkboxes and radio buttons you can see:** an unticked box now has a clear edge in every theme (white on High contrast), a ticked one a filled box with a tick. Before, unticked boxes almost disappeared, so many options looked like plain labels.
- **High contrast is really high contrast:** labels, hints, help marks and the monitor's labels are near-white; fields and sections have 2 px edges; the selected tab is filled. **Corp** has a light title bar like its body, and its grey secondary text is darker.
- **Follow Foundry** is the new default theme for players who haven't picked one: Corp when Foundry is set to light, Street when dark (and the browser's own setting when Foundry follows it). A player who already chose a theme keeps it.
- **Easier to read and to hit:** the strip at the top of the sheet shows the monitor as text ("P 3/10 (+2) · S 0/10"); − / + buttons, row icons and the GM panel's damage buttons are at least 24 px; small text is at least about 12–13 px; the Overflow box no longer looks switched off. The combat tracker's wound dot is a labelled chip ("Light +1"), and its pool line is in words.
- **Fits a 1024×768 screen:** on a small screen the sheet's top is more compact and the tab bar scrolls sideways; dialogs keep their Roll / OK button in view while the rest scrolls; windows start no taller than about 80% of the screen. The creation wizard's priorities become one row of A–E buttons per row in a narrow window, its first step says "Pick one letter for each row; use each letter A–E once", and steps that need the priorities first are marked as not ready instead of done.
- **Edit and Play:** the switch at the top of the sheet now shows both modes (Edit | Play), the current one filled, and stays in view while you scroll. A character whose creation is finished opens in Play. Locked fields say why when you hover them. Item sheets have the switch too: Play hides the template bar and keeps the fields you change in play (carried, ammo, quantity, notes and the like).
- **Sort and filter lists:** a button on each list heading sorts it A–Z, Z–A or highest rating first (and back to the sheet's order); long lists get their own filter box.
- **Foundry's tooltips** replace the browser's in SR2e's windows and cards. In a window popped out into its own browser window, the wheel on numbers, keyboard focus and the page-wide buttons now work, and the window keeps its theme.
- **One roll window at a time** (a new setting of your own, on by default): opening a roll window closes the one already open, as if you had cancelled it.
- **Clearer words:** the defend/resist prompt asks "Soot: Resist the spell?" and says the button stays on the chat card; the spell window's drain line has no formula notation; the Defend window explains what not dodging means; shorter labels in the attack, spell and defend windows; the sneak window's observers are called that.
- API changes: none.

## v0.93.3 — Table speed (26 Nov 2026)
- **Ask the table to roll:** the GM panel's new **Roll request** (also `game.sr2e.api.requestRoll()`) asks chosen characters for a skill or attribute test at a TN, shown or hidden. One card lists everyone; each player clicks **Roll** on their own row and rolls in their normal window, and the card keeps a live tally (who has rolled, successes, the best). The GM can **Roll for them** on any row or **Roll the NPCs** at once. Hidden requests show players who has rolled, not the TN or the results.
- **Roll at once:** a new setting of your own (it follows you to any browser). With it on, a roll button rolls straight away with the window's defaults, and Shift-click opens the window for that one roll. Defend and Resist still open their windows.
- **Defend and Resist show what you will roll** before you roll: Power − armor = TN and your dice. In the book's rules the Defend window is the resistance test, so it shows the line there; the Resist window (spells, blasts, the older defence rules) also has a box to count no armor this one time (the card says so).
- **Karma Pool dice in attack and spell windows** too, not only skill and attribute tests.
- **Pool dice in their own colours** on the card (and in Dice So Nice): Combat, Spell, Hacking and Control Pool dice and Karma Pool dice each look different, and hovering a die says where it came from.
- **A shared Team Karma tracker** (optional, Configure Settings): a count the whole table can see in SR2e tools → Team Karma. The GM sets it, a player spends one, and the chat says who. Characters' own Karma Pools are not affected.
- **Your own skill and attribute lists:** Configure Settings → *Skill and attribute lists* lets the GM add custom skills (they appear in the pickers and the creation wizard), hide book skills from the pickers, and rename how attributes are labelled. Nothing on existing characters changes, and the rules keep working on the same attributes. See `docs/CUSTOM-LISTS.md`.
- **The book's Skill Web is the default** (SR2 Core p. 69, as links and circle counts): an untrained skill defaults to a related skill at +2 per circle on the shortest path, and to an attribute along its lines, the book's arrows one way. A world that saved its own web keeps it; an empty web still means any related skill at +2. The Skill Web window's **Add the book's links** puts back any of the book's links missing from the text.
- Fixed: the spell window's area targets listed every actor in the world (the Cast button went off screen). It now lists the scene's tokens, those in the area first, with the rest folded away.
- Fixed: a Defend or Resist button stayed live after it was used when a player defended against the GM's card. It now reads as done (✓) everywhere; the GM can still click it to roll again, after a question.
- Fixed: the NPC generator could describe a human with an ork's tusks or an ork with a troll's horns; descriptions now fit the metatype. A new spirit named as an elemental (or given an element) is filed as an elemental, and the spirit sheet warns about a mismatch.
- API changes: `requestRoll()`, `postRollRequest()` and `teamKarma()` were added (see `docs/API.md`); nothing was changed or removed.

## v0.93.2 — Docs, policy and CI (25 Nov 2026)
- **Which Foundry versions work:** a table in the README. Foundry 14 is supported, and `system.json` now names 14 as the highest version, so Foundry v15 marks SR2e as not compatible rather than letting a world half-work; a release raises the limit after SR2e has run on v15. The README also says how to stay on an older release.
- **What SR2e does for you:** a new page, `docs/AUTOMATION.md`, lists per area what is automatic, what is partly automatic and what stays by hand, and which optional modules add what. Outside testers can use it as a checklist.
- **Troubleshooting:** `docs/TROUBLESHOOTING.md` and a *Troubleshooting* topic in the in-game guide. **Data formats:** `docs/DATA-FORMATS.md` describes every paste and import format (catalogue rows, write-ups, stat lines, templates, kits).
- **Rolling physical dice:** a new guide topic. Every SR2e die goes through Foundry's dice, so Foundry's own manual dice entry (Dice Configuration) works for every test, the Rule of Six re-rolls included.
- **If you hold rights in Shadowrun:** a take-down statement in the README, `LICENSE.md` and the guide's credits. The AI statement now names which decisions were the owner's and which were Claude's.
- **The pools topic** in the guide now says the Combat Pool refills at each of your actions (the book's way since v0.92.3).
- **API changes:** none. The scripting interface (`docs/API.md`) now has stability rules: a fix release never removes or changes a call, a feature release only after a deprecation, and every change is listed under "API changes". The calls added in v0.87.0–v0.92.1 are listed there for the first time.
- For developers: the tests, type-check and build run on GitHub for every push and pull request, on Linux and Windows; a new in-Foundry test batch (Quench) runs an attack through Defend and Resist to the monitor and checks the dice path. Moving a world no longer counts a document whose old flags were empty as changed.

## v0.93.1 — The new system id (25 Nov 2026)
- **The system id is now `shadowrun2e_unified`** (it was `sr2e`). Another Shadowrun 2e system for Foundry uses `sr2e` too, so the two could replace each other's install folder and open each other's worlds. Now they can be installed side by side.
- **Moving a world:** install this version from the new manifest address (it goes in beside the old one), back up the world, change one line in its `world.json`, and open it. SR2e asks the GM, then copies the world's flags, settings and file paths (token art, backdrops, links, chosen sheets) to the new id and reports what it moved; each player's own settings come across when they next log in. Nothing old is deleted, so the world still opens with v0.93.0 if you point it back. The steps are in `docs/MOVING.md`.
- The names macros use stay the same: `game.sr2e`, the `sr2e.*` hooks. The release's manifest is now `shadowrun2e_unified.json`, so an install of the old id sees no update rather than one with a different id.

## v0.93.0 — Safety and the table's requests (25 Nov 2026)
- **Other systems' worlds are left alone.** Another Shadowrun 2e system for Foundry uses the same id (`sr2e`), so its worlds open with this one. SR2e now recognises them (that system's update marker, or document types only it has) and changes nothing: no world updates, no session-start Karma refresh, no timer sweep. The GM gets a message saying why. The id changes in 0.93.1, which ends the clash for good.
- **Back up first.** Before an update changes a world's data, the GM is asked to make a backup, with **Continue** or **Not now** (asked again next time). Afterwards a short message lists what ran and what failed.
- **SR2e's look only on SR2e's own chat cards.** Typed chat, Foundry's own rolls and other modules' cards keep their own appearance, and two dialog layout rules now reach only SR2e's dialogs.
- **The outcome banner is back on top** of a roll card, so the verdict is the first line, also in Foundry's chat pop-up.
- **Right-click lowers a value by one:** condition monitor boxes, pool pips, the − / + pairs (also in the GM panel), number fields such as quantity, and a weapon's rounds (on the status strip and in the Combat column). The click and the − / + buttons still work. Shift + right-click leaves the value alone.
- **"How many?"** when a stack (quantity over 1) is dragged from one character to another: the rest stays with the giver, and the moved ones join a matching stack the receiver already has.

## v0.92.5 — First Rules Audit (12 Nov 2026)
The rules checked against the SR2 books, and everything else since the last GitHub build (v0.91.6). Not yet play-tested at a table; built with AI (Anthropic's Claude) under human direction.

**The rules audit (v0.92.3–v0.92.4)**
- **The book's way is now the default.** Every rule the system models was compared with the SR2 books (Core Rulebook, Companion, Grimoire, Awakenings, Virtual Realities 2.0, Rigger 2, Shadowtech, Cybertechnology, Fields of Fire, the Corporate Security Handbook and others): about 270 rules that came from memory or from SR3 now follow the book, and about 50 rules that were missing are built. `docs/VERIFY.md` lists each with its book and page.
- **Characters:** the SR2 priority table, Force Points by Resources, dwarf Quickness −1 and troll Willpower −1, attributes at new rating × 1 Karma, Karma Pool dice, starting cash, perception as Intelligence vs 4, Threat dice on every test.
- **Combat:** one ranged test with clean misses, staging on every 2 net successes, the Combat Pool refreshing at each action, the melee tie to the attacker, heavy armor costing pool dice, the missing ranged modifiers, short bursts, knockdown, flechette and shotguns; the anti-vehicle rocket's blast at the book's −8 Power per metre.
- **Health:** Stun overflow box for box, first aid lowering a wound one level, bleeding every 10 minutes, death past natural Body, shock-weapon disorientation, permanent damage, Shadowtech addiction, falling.
- **Magic:** Magic falls with every Essence lost, the first initiation is Grade 0, conjuring Drain by Charisma, banishing, spirits immune only to firearms and explosions, the Astral Combat Pool, dispelling, wards, geasa, area spells resisted per target.
- **The Matrix follows Virtual Realities 2.0** (opposed system tests, cybercombat by security code, dump shock, black IC, trace); **vehicles follow Rigger 2** (anti-vehicle weapons, the Control Pool on damage resistance, rigger feedback, ramming, Autonav).
- **Gear:** dermal plating adds to Body, ware grades, cyberlimbs, bone lacing, bioware for magicians, carrying, and Concealability, weight, Availability and Street Index on the starter items.
- **Your table, your call:** every change has a house rule that puts the old way back; the first load after updating shows the GM which characters' numbers change, and why. The Unified Rules Revamp keeps its own rules and gets the book fixes where it is silent.

**Also since v0.91.6**
- **The Scene builder** (v0.91.7): a step-by-step GM window that builds a whole scene: a backdrop with matching walls, doors and lamps, time and weather, magic and wards, the player characters and NPCs, a security site and its host, a journal and music.
- **Spell formulas and teachers** (v0.91.8): out of creation a spell is learned from a formula (bought like gear), a teacher, the group's grimoire or the magician's own design.
- **Rules interpretations and the layered Magic Pool** (v0.92.0): a † marks where the rules leave something unclear, with a window explaining each reading; Sorcery's concentration and specialization add Spell Pool dice only inside them.
- **The flexible record sheet** (v0.92.1): custom tweaks on any item, a Carried tick, weapon accessories read from the description, a creation wizard that advises instead of refusing, a reference pane beside the sheet, the Armory tab.
- **Release testing and the clock** (v0.92.2): in-Foundry test batches (Quench), upgrade tests from old worlds, module checks; a big jump of world time asks the GM whether it counts as time passed.

## v0.92.4 — The anti-vehicle rocket (12 Nov 2026)
- **Anti-vehicle rockets and missiles** now lose 8 Power per metre from the blast point, as the book's rocket table gives (Core p. 99): they hit what they're aimed at, not everything within 60 m. The GM can put the old −1 per 4 m back in the house rules (*Ranged combat*).
- The passkey keeps the Core price (¥10,000 × Rating).

## v0.92.3 — The rules checked against the books (12 Nov 2026)
- **The book's way is now the default.** Every rule the system models was compared with the SR2 books themselves (Core Rulebook, Companion, Grimoire, Awakenings, Virtual Realities 2.0, Rigger 2, Shadowtech, Cybertechnology, Fields of Fire, the Corporate Security Handbook and others), and about 270 rules that the system had from memory or from SR3 now follow the book; about 50 rules the system lacked are now modelled. Each rule's book and page is listed in `docs/VERIFY.md` ("Checked against the books (v0.92.3)").
- **Characters:** the SR2 priority table (attributes 30/24/20/17/15, skills 40/30/24/20/17, Resources 1,000,000 to 500¥; any metahuman is Race A; a metahuman magician is Magic B), Force Points by Resources, dwarves Quickness −1 and trolls Willpower −1, attributes at new rating × 1 Karma, Karma Pool dice, starting cash 3D6 × 1,000¥, perception as Intelligence vs 4, Threat dice on every test.
- **Combat:** one ranged test (Body + Combat Pool against the attack; every 2 net successes move one level either way), the Combat Pool refreshing at each of your actions, a melee tie going to the attacker, heavy armor costing Combat Pool dice, the missing ranged modifiers, short bursts, knockdown, flechette and shotgun rules.
- **Health:** Stun overflow box for box, first aid lowering the wound one level, bleeding 1 box every 10 minutes, Stun recovery, death past natural Body, shock weapons disorienting, permanent damage after Deadly wounds, addiction as in Shadowtech, falling.
- **Magic:** Magic falls with every Essence lost, the first initiation is Grade 0, conjuring Drain by Charisma, banishing, spirits immune only to firearms and explosions, the Astral Combat Pool, dispelling, wards, geasa, centering, area spells resisted per target, exclusive and fetish spells.
- **The Matrix follows Virtual Realities 2.0:** opposed system tests, cybercombat by security code, IC rolling the Security Value, dump shock by code, black IC resisted with Body, trace by Trace Factor, paydata 5,000¥ a point.
- **Vehicles follow Rigger 2:** anti-vehicle weapons take off half the armor, the Control Pool on damage resistance (never on gunnery), rigger feedback only at Serious and Destroyed, ramming by speed difference, Autonav dice, damage slowing vehicles and drivers.
- **Gear:** dermal plating adds to Body, ware grades (beta × 0.6 Essence; costs × 3, × 7, × 10), cyberlimbs, bone lacing, bioware for magicians, carrying Strength × 5 kg free, and Concealability, weight, Availability and Street Index on the starter items.
- **Your table, your call:** every change has a house rule (*house-rules window*, the sections named in VERIFY.md) that puts the v0.92.2 way back. On the first load after updating, the GM gets one card listing the characters whose numbers change (and why), with the house rule for each; nothing in the world is changed by it.
- **The Unified Rules Revamp** keeps its own rules; where it has none, the corrected book rule applies there too.
- **Kept as the creator's decisions:** the shop (finding before buying, legality, permits, contacts and fixers), spell formulas and teachers, the layered Magic Pool with casting by the skill's rating, timed training, the passkey price, and the grenade long-range TN 6.

## v0.92.2 — Release testing (12 Nov 2026)
- **In-Foundry tests:** with the Quench module active, a GM can run the system's own test batches inside Foundry: every actor and item type and its sheet (no errors, no untranslated text in any tab), tests and chat cards, a combat, the record sheet's tweaks, Carried and accessories, the translation, and the world's migrations and data. An opt-in batch times a busy table (50 tokens, a long combat, 300 chat cards). Each batch removes what it made.
- **Weapon accessories read in more ways:** "gas vents (2)", "gas vent (rating 3)", "gas vent system, rating 2", "recoil compensation (3)", "scope (2)" (magnification 2) and "scope (low-light, magnification 2)" now give their ratings.
- **Calendars and big jumps of world time:** when world time jumps a week or more outside combat (a calendar module setting the date when it is turned on, or the GM setting the campaign's date), the GM is asked: **Count it as time passed** (drugs, recovery, upkeep, training and other timers run for it, as before) or **Only the date** (everything keeps the time it had left; the time of day stays the calendar's). Putting the date back the same way undoes it; the Scene tab's own time buttons always count. The size of a big jump, or always counting, is a house rule (*GM tools*).
- **Left behind means left out:** a weapon that isn't carried no longer shows in the Token Action HUD (or its Reload and Clear jam), as the status strip's readied weapon, or in a grunt group's stat line.
- **Tested:** worlds saved with v0.50 and v0.72 open and migrate cleanly; Dice So Nice, Token Action HUD Core, Simple Calendar Reborn, Item Piles, Health Estimate, Monk's Enhanced Journal and PopOut! work with the system; a busy table (50 tokens, a long combat, 300 cards) stays quick.
- Rules values are unchanged; the old way of counting every change of world time is a house rule.

## v0.92.1 — The flexible record sheet (12 Nov 2026)
- **Custom tweaks on any item:** for bespoke gear and modifications the rules don't cover, an item sheet's **Custom tweaks** (+) adds labelled modifiers: an attribute, Reaction, initiative dice, a dice pool, a skill's dice or TN, damage Power (this weapon, every melee or ranged attack, or every attack), armor, or a plain note. They count while the item does (ware installed, armor worn, weapons and gear carried, foci bonded, powers active, programs loaded), and the Effects tab lists the ones in force.
- **Carried:** weapons, armor and gear have a suitcase on their rows (and a Carried box on their sheets). Left behind, a thing weighs nothing, a search or frisk doesn't find it, and it can't be used, drawn or worn until you carry it again; armor comes off and a weapon is holstered as you leave it. The combat column shows only what you carry.
- **Accessories read from the description:** when a weapon arrives (the shop, the Catalogue, a new entry, a catalogue file, a drop) or its description is edited, the description is read for gas vents, a silencer or suppressor, a laser sight, a scope, a shock pad, a bipod or tripod, a gyro mount, a smartgun link and a quick-draw holster. Only fields still at their default are filled ("no silencer", "sold separately" and "smartgun version available" are skipped); accessories with no field become notes. The weapon's sheet says what was filled, with **Undo**.
- **The creation wizard advises, never refuses:** a metatype or magic the priorities don't pay for, an attribute above the creation maximum, or gear over the Resources budget are allowed; the totals and Finish say what isn't met.
- **Editable after creation:** players can type higher ratings after creation (a notice says no Karma was spent). While the GM runs the approval queue, the lock is back, and new or stronger custom tweaks need the GM too.
- **Reference beside the sheet:** the open book in a character or NPC sheet's title bar opens a pane that searches the Catalogue, the guide and the rules interpretations at once. Drag a Catalogue entry onto the sheet to open the shop with it ticked.
- **Smaller changes:** the Combat tab is now **Armory**; a cyberware item shows its Essence and price at its grade; hovering over the Essence line shows the ware that makes up the loss.
- The GM can put the old ways back in the house rules (*Characters*).

## v0.92.0 — Rules interpretations and the layered Magic Pool (12 Nov 2026)
- **Rules interpretations (†):** where the rules as written leave something unclear, the system uses the creator's reading and now marks it with a small †: beside the narrow Spell Pool dice on the sheet's strip, on the formula price, and as a line of links at the foot of a chat card (learning from a formula or teacher, the other tradition, a cast inside Sorcery's concentration or specialization, a find where legality counts, a contact's help or a fixer, a failed find to retry). Hover for a one-line summary; click to open **Rules interpretations** at that entry: what is unclear, how it is resolved, the sources, and the house rule that changes it. The whole list is in the SR2e tools window.
- **The layered Magic Pool:** the Spell Pool is Sorcery's rating for any magical action; Sorcery's concentration adds its extra dice only for actions inside it, and the specialization its extra dice only inside that. Sorcery 4, Spellcasting 6, Combat spells 8: a combat spell can use up to 8 pool dice (still at most your Magic on one test), a health spell 6, anything else 4. Narrow dice are spent first and can pay for that casting's Drain. The strip shows them beside the pool.
- **Casting with a concentration or specialization:** a spell (or dispelling) inside Sorcery's concentration or specialization rolls its rating, like other skills; the card says which.
- The GM can put the old flat pool and plain Sorcery back in the house rules (*Magic and critters*).

## v0.91.8 — Spell formulas (11 Nov 2026)
- **Spell formulas:** out of character creation a magician learns a new spell from a formula they hold, from a teacher, from their group's grimoire, or from a spell they designed. A formula is gear: the scroll on a spell's row in the shop or the Add window opens **Buy a formula…** (the Force and the tradition), and it is found, haggled, bought, approved and delivered like anything else. It can be given, traded or sold.
- **Learn this spell…** on a formula learns it (or raises a spell you know to a higher Force) with the usual learning test and Good Karma. Learn in the Add window uses a formula you hold by itself. Raising a Force needs a formula of the new Force.
- **Learn from a teacher…** (the teacher icon by the *Spells* heading): anyone in the world who knows the spell at that Force can teach it. They roll Instruction, and their successes, up to their Sorcery, are extra dice for your learning test, rolled from the button on their card. A teacher no player plays charges a fee.
- **The other tradition:** a shamanic formula or teacher for a hermetic magician (or the reverse) works, but the learning test is harder and the study takes longer.
- All the new numbers are placeholders to check against your book (`docs/VERIFY.md`); the GM can change them, or turn any part off, in the house rules (*Magic and critters*).

## v0.91.7 — The Scene builder (11 Nov 2026)
- **New: the Scene builder**, a step-by-step window for the GM that builds a whole scene in one go: basics (name, folder, size, grid, and the kind of place: real world, astral or a Matrix host), the map, time and conditions, magic, who's there, security and the Matrix, and a summary before anything is made. Open it from the SR2e tools window, the toolbar, the Scenes sidebar, or **New scene…** in the GM panel's Scene tab.
- **Backdrops drawn for the system:** a night street, an alley, a rooftop, a warehouse, an office floor, a club, sewers, a parking garage, docks, a forest, the astral plane, the astral city, a host and the grid. The real-world maps come with walls, doors and lamps that match the picture. Or use a plain colour or your own picture.
- **Time of day** sets the darkness (and, if you like, moves world time to that hour); weather, terrain, background count, environment tags and a ward are set in the same place.
- **Who's there:** player characters in one start area and everyone else in another; NPCs from your actors (pick or drag them in) or made on the spot by the NPC generator, each row hidden or not, hostile, neutral or friendly, and a morale group. A new security site puts maglocks on the map's secure doors, with cameras and an alarm, and its host; a Matrix scene places the host's token.
- **Finish:** a GM journal with your notes and links to everything made, music, the combat tracker (and the NPCs' initiative), then view the scene or show it to the players. **Save as a template** keeps every choice for next time; **Change this scene…** opens it on an existing scene (it only adds, never deletes); **Remove this scene** deletes exactly what the builder made.
- **One look for module windows:** with Foundry's dark colour scheme, Monk's Enhanced Journal no longer shows light bars next to dark pages: each user's Monk's backgrounds are set once to its own dark choices, only where they are still Monk's default (a GM switch in the settings, *One look for module windows*).
- Rules values are unchanged.

## v0.91.6 — Contacts and fixers (2 Nov 2026)
- **Find things through your contacts:** when a character with contacts finds something (*Find & buy* in the shop, *Find…* or *Buy* on an item), they are asked how: on their own, **helped by a contact**, or, for a contact ticked as a fixer, **let the fixer find it**.
- **A contact's help** works like legwork: a buddy or a friend for life adds dice, you can pay for more dice (up to their Loyalty) or call in a favour, a contact with dice of their own looks too (the better result counts), and their fee is paid when you ask. A restricted or forbidden item is easier to find this way than openly (half the legality TN).
- **A fixer's find** is the fixer's own roll (their dice, or two per level): legality doesn't count, but the price includes their 10% cut, it takes half as long again, and there is no haggling. A favour waives the cut.
- **Contacts** have a new *fixer* tick, and a new contact now keeps everything typed in the form (Loyalty, fee, dice and favours were lost before).
- All the new numbers are placeholders to check against your book (`docs/VERIFY.md`); the GM can change them, or turn this off, in the house rules (*Time to get things*).

## v0.91.5 — Legality and permits (26 Oct 2026)
- **Legality counts when you find things:** found openly, a *Restricted* item is harder to find (TN +2) and a *Forbidden* one, when the GM sells them, harder and slower (TN +4, twice the time). Hover the shop's Legal column, or see the Catalogue page, for what an item's legality means.
- **Warnings:** the find card, the item sheet and the vehicle sheet say what carrying it without a permit risks (the fine).
- **Get a permit…** on an item (or a vehicle or drone you bought) that needs a permit or is restricted: it costs a share of its cost (10%, at least ¥100; restricted 25%, at least ¥500) and comes through after 7 days (restricted 30) of game time, under *Under way*. With the approval queue on, it goes to the GM first. The *Permit* box is now the GM's to tick.
- All the new numbers are placeholders to check against your book (`docs/VERIFY.md`); the GM can change them, or put the old ways back, in the house rules (*Time to get things*).

## v0.91.4 — Vehicles and drones in the shop (26 Oct 2026)
- **A Vehicles tab** in the shop and the Catalogue: the GM's catalogue vehicles and drones (the *Catalogue (SR2e)* actor folder, or any vehicle the GM marks *In the shop*) and vehicle compendiums, sorted into cars, bikes, trucks, boats, aircraft and drones by where they go.
- **Find and buy** a vehicle like anything else (haggling and the approval queue too). It becomes a new vehicle of your own, owned by your player, in the *Owned vehicles* folder; it arrives when the time to get it has passed. The GM's client makes it, so the GM must be logged in.
- Vehicles now have a **cost, Availability, Street Index and legality** (*Cost and legality* on the vehicle sheet). A vehicle with no price set can't be bought by players; the GM can still give it.
- The **Rigging tab** lists the vehicles and drones you bought or were given.
- **New entry…** makes vehicles and drones too: the GM's go into the catalogue folder; a player's go to the GM to review.

## v0.91.3 — The Catalogue (25 Oct 2026)
- **New: the Catalogue**, a book of everything you can get: weapons, armor, gear, ware, foci, programs, decks, spells and adept powers, with a page for each (its kind and category, price, Availability, Street Index, legality, stats and description). It has the shop's tabs, categories and search.
- Open it from the SR2e tools window, the left toolbar, the **Catalogue** button in the shop, or the **i** beside any row in the shop (that row's page). A page's **Buy…** opens the shop at that entry (**Learn…** for spells and adept powers).
- Players see what the GM's shop shows them. The GM can open the item from its page and put it in the shop.

## v0.91.2 — A tidier shop (25 Oct 2026)
- **Categories:** check boxes above the list show only what you tick: Melee, Pistols, SMGs, Rifles, Shotguns, Heavy weapons, Launchers, Grenades & explosives, Thrown, Bows; body armor, helmets, shields; ammunition, medical, electronics, vision, surveillance, chips, explosives, magical supplies; headware, bodyware, cyberlimbs, cyberweapons, bioware; foci, programs and decks by kind; spells by category. With none ticked, everything shows; the list is sorted by category, then name.
- The **Shop** button opens only the tabs that sell things, set to buy (the + on a sheet's heading still opens every tab).
- A tidier list: shorter source names (Catalogue, Built-in; long compendium names are cut short, with the full name on hover), and the Legal column only where something on the tab has a legality.
- In character creation the Shop button still offers Free.

## v0.91.1 — New entries and a Shop button (25 Oct 2026)
- **A Shop button:** in the SR2e tools window, the SR2e group of the left toolbar, and the title bar of your character sheet. It opens the shop ready to buy (for the GM: for the selected token).
- **New entry…** (in the shop, the tools window and the GM panel's Setup tab): make an item, spell, adept power, focus, program or cyberdeck the catalogue lacks, from your own book. Paste the stat line and press **Read it**: the name, numbers and codes fill the form (anything else is shown, never kept); check them, add a line in your own words, and save.
- The GM saves it to the catalogue (in the shop or not) and can give it to a character. A player's entry goes to the GM: **Review…** in the Requests tab opens it to check and edit; saving approves it.
- Foci, programs and cyberdecks now have a cost, Availability, Street Index and legality, so they can be bought in the shop.
- Saving a catalogue file reminds you that what you typed from your books is for your own group.

## v0.91.0 — The shop (25 Oct 2026)
- **The Add window is now the shop.** Every row shows its price (with the Street Index; hover to see it), Availability and legality.
- **Find & buy:** out of character creation, a player character buys by finding the item first. Tick rows and press **Find ticked**: each gets a find card (Etiquette, or Charisma, against its Availability, with the lifestyle, Street Cred and the Karma Pool). The card has **Buy** and **Haggle**; what you buy arrives when the time it took to find has passed (Under way). An item sheet's **Buy** finds first too. The GM, NPCs and characters in the creation wizard still buy at once; the GM can give everyone Buy now back in the house rules.
- **Not found?** Try again once the item's base time has passed in game time (the row shows the wait; a house rule turns the wait off).
- **With the approval queue on**, Buy on a find card sends the purchase, with its price and the wait, to the GM.
- **For the GM:** two new settings choose what players see in the shop (everything, only your catalogue and kits, or only what you mark "in the shop") and whether forbidden items are on sale; a **Shop** column in the window ticks your templates and world items into the shop (the mark travels with catalogue files); the GM panel's Requests tab lists the **open orders** (change the time, deliver now, or cancel with a refund).
- Rules values are unchanged; the new rules are house-rule switches (Time to get things).

## v0.90.2 — The catalogue sorts itself (25 Oct 2026)
- Loading a catalogue file now sorts its actors into subfolders of *Catalogue (SR2e)*: vehicles and drones by kind, spirits, critters and NPCs. Actors an earlier load left at the top of the folder are sorted too; anything you moved elsewhere stays where it is.

## v0.90.1 — Screenshots (25 Oct 2026)
- Two screenshots on the GitHub page and in the system's listing: a character sheet beside an attack in chat, and the SR2e tools window.

## v0.90.0 — Release polish (25 Oct 2026)
- A cover picture: a runner team in a neon alley. New worlds made with the system use it as their background on Foundry's setup screen.
- The author, Spaceisbig, is now listed.
- A smaller download, because the code is now minified.
- This changelog.

## v0.89.8 — Every tool in one place (25 Oct 2026)
- **New: the SR2e tools window.** It lists every tool you can use, with a line on what each does and its hotkey: the guide, your sheet, Defend, Resist, initiative, ending your turn, roll privacy, your look and settings, the tours and Report a bug. The GM also sees the GM panel and its tabs, the NPC generator, awards, the house rules, the Skill Web and the macros.
- Open it with **Alt+T**, the **SR2e tools** button in the Actors sidebar (players have it too), the button at the top of the guide, or the new **toolbox in the left toolbar**, which also has buttons for the most used tools.
- The GM panel's tab names can now be translated.
- Fixed: settings windows no longer open twice, the toolbar group stays open, and the window fits small screens.

## v0.89.7 — Translation, last part: the in-game guide (25 Oct 2026)
- **Ready for other languages:** the in-game guide (every topic and category) can now be translated too, so a translation covers everything people see.
- The "?" beside a heading now also works in other languages on the combat column (Defense, Weapons, Spells, Actions), Conjuring, the remote control deck, magical groups and the GM's session checklist.
- The English guide reads exactly as before.

## v0.89.6 — Translation, part seven: the rest of the text (25 Oct 2026)
- **Ready for other languages:** the remaining text can now be translated: previews, hints, option lists, tours, the printable sheet, the Token Action HUD, import reports, NPC generator descriptions, Apply (GM) lines, catalogue checks and actor messages (about 2,660 texts).
- A few texts stay in English on purpose because the system reads them back (purchase lines in the ledger, "on order" projects) or because they are meant for the maintainers (the bug report).
- Fixed: two places that could show a raw text code, and a refund that would have failed in another language.

## v0.89.5 — Translation, part six: no more reading English back (25 Oct 2026)
- **Ready for other languages:** the system no longer makes decisions by reading its own English text (target-number modifiers, the outcome banners, the guide's "?" links, folding headings, GM-only marks). Sentences built from pieces are now whole sentences a translator can word freely, and counts and lists follow the language. There is a new guide for translators.
- Small visible changes: a condition monitor status reads "OK" (was "ok"); a dart's or bite's toxin card says where it came from; lists read "a, b, and c"; a Revamp clean miss shows the "Resisted" banner. A section you folded before may open once.
- Fixed: magical groups folding together.

## v0.89.4 — Translation, part five: rule and item labels (25 Oct 2026)
- **Ready for other languages:** the house rules window (all 903 rules), the rules tables' labels and notes, the Add window's types, the catalogue help, the NPC generator's flavour lines, the settings' choices and sound names, and the sheet tooltips can now be translated. Names of people, skills and items stay as they are.
- Fixed: the Unified Rules Revamp's own labels went back to the book's when the world loaded.

## v0.89.3 — Translation, part four: the chat cards (25 Oct 2026)
- **Ready for other languages:** every chat card (tests, attacks, damage, spells, healing, the Matrix, vehicles, security, the GM tools on a card) can now be translated, with plural forms ("1 success", "2 successes"). So can the combat tracker's Delay / Act now / Done buttons, the chat sidebar's buttons and the "Replaced" notice. Cards already in the chat stay as they were.
- Fixed: a few rules that would have broken in other languages, and three that could have broken in English too.

## v0.89.2 — Translation, part three: dialogs and window titles (25 Oct 2026)
- **Ready for other languages:** every dialog (title, text, fields and buttons) and every window title can now be translated.
- Fixed: two dialogs (Assense and a healing spell) would have broken in another language.

## v0.89.1 — Translation, part two: notifications (25 Oct 2026)
- **Ready for other languages:** every pop-up notification can now be translated, with plural forms ("1 round", "2 rounds"). In English they read as before.

## v0.89.0 — Translation, part one (24 Oct 2026)
- **Ready for other languages:** all the text on the sheets and windows, the settings and the hotkeys can now be translated. In English everything reads as before.

## v0.88.0 — The starter demo (24 Oct 2026)
- **Create the demo** (GM panel, Setup tab) makes a small world to try the system in: four runners (street samurai, mage, decker, rigger), a gang, the rigger's vehicle and drone, a corporate host, a secured building with a locked maglock door, a camera and an alarm, a safehouse and a night scene.
- The journal "SR2e demo: try this" walks you through a fight, a spell, the Matrix, rigging and a chase, security, and printing.
- **Remove the demo** takes it all out again.

## v0.87.0 — Printable character sheet and "Report a bug" (24 Oct 2026)
- **Print a sheet:** a printer button on character, NPC and spirit sheets prints black on white with little ink, covering everything from attributes and the condition monitor to gear, contacts and notes. Options: an empty monitor for play at the table, or no notes; secret notes are left out unless an owner ticks them in. Print from the browser (which can also save a PDF), open it as a page, or save it as a file.
- **Report a bug:** a button in the guide (and in Configure Settings) shows a text to paste into a GitHub issue: versions, your modules, the rules source, the house rules your GM changed and recent errors. Nothing is sent anywhere.

## v0.86.0 — Keyboard shortcuts and accessibility (24 Oct 2026)
- **Use the system from the keyboard:** Tab reaches every button, link and box on sheets, dialogs, chat cards and the GM panel; Enter or Space presses it, Shift+Enter skips the dialog; tab rows, monitor tracks and pool pips move with the arrow keys; the focus stays sensible when sheets change and dialogs open or close.
- **New hotkeys:** Alt+S opens your sheet, Alt+C goes to the newest chat card, Alt+H opens the guide (plus Alt+D, R, E, I and G; all in Configure Controls).
- **Screen readers and contrast:** every icon button has a name, the condition monitor reads out as "Physical: 3 of 10 boxes", a clear focus ring shows where you are, and Windows' high-contrast mode is supported.
- Licence notices: "Shadowrun" and "Matrix" are trademarks of The Topps Company; the licence covers only the contributors' own work; the description names Topps, Catalyst Game Labs and Black Book Editions.

## v0.85.0 — Open bugs and security leftovers (24 Oct 2026)
- **One GM, two windows:** with the same GM account logged in twice, everything automatic (status cards, timers, answers to players' requests, follow-ups) now happens once. Defend/Resist prompts open in the window used last, and a closed window is taken over within seconds.
- Barriers, Spell wall, Start fire, Jam weapon, Evict, Confirm deed, Region detect, Remove bug and the GM's own Defend and Resist now run one at a time with the GM's other automatic work.
- Names and values in notifications show exactly as typed.

## v0.84.1 — Token art colour pass (24 Oct 2026)
- **One colour per area, everywhere:** a token's rim now uses the same area colour as the sheets and chat cards. People take their archetype's colour; security is blue; plain portraits are neutral steel and critters tan grey; spirits are magic violet, IC and hosts Matrix green, vehicles and drones rigging orange, barriers magic and safehouses street gold.
- **Colour-blind-safe colours:** the area colours of all three themes, and the token rims, were tuned so every pair stays distinct with each kind of colour blindness, while still meeting the contrast minimums.
- A colour legend in the guide ("Pictures and tokens"); the barrier's ward region on the map uses the magic colour.

## v0.84.0 — One-file data import (24 Oct 2026)
- **Catalogue files, version 2:** besides item templates and kits, a catalogue file can now carry vehicles and drones, NPCs and critters, spirits, and NPC stat blocks. New actors go into the folder "Catalogue (SR2e)", and loading the same file again adds nothing twice. Version 1 files still load.
- **Fill in missing values** (on by default): items already in the world with the same type and name get the file's descriptive values (cost, Availability, damage code, ranges, Essence…), but only where theirs are still empty or zero. Values someone set, ratings, quantities, ammo, accessories and switches are never changed, and existing actors are never changed.
- The dialog shows what the file has and asks first; refused values are reported.
- Fixed: focus items could not be created since v0.78.0.

## v0.83.0 — Default token art (24 Oct 2026)
- **202 original pictures and tokens**, drawn by Claude (AI) for the system in one "neon noir" style: people (5 metatypes, 2 figures, 15 archetype badges), critters, spirits, vehicles and drones, IC, hosts, barriers, sites and safehouses. No book art, logos or existing characters.
- **Picked automatically:** new actors with Foundry's stand-in picture get the art, and it follows the actor's changes (metatype, figure, archetype, a control rig or cyberdeck added, tradition, vehicle category, spirit kind). Pictures you set by hand, and portraits found by name, are never replaced.
- **On the sheet:** "Picture and token" on the character's Bio tab and the NPC sheet, with Figure, Archetype, a preview and **Use the default art**.
- **For the GM:** the Setup tab shows how many actors still have the stand-in and can give them the default art (asks first). A world setting turns the feature off.

## v0.82.1 — Adepts, edges and contacts (24 Oct 2026)
- Adepts: the Magic tab now shows Initiate, the initiate grade and the metamagic an adept can learn.
- Edges and flaws added, changed or deleted by hand after creation now go through the approval queue when it is on.
- The contacts topic in the guide explains "Mr. Johnson".

## v0.82.0 — Player and GM documentation (24 Oct 2026)
- The in-game guide was checked against the system line by line: about 47 errors fixed and 100 gaps filled (security, auto-apply and auto-resist, item sheets, the tours, the macros compendium, player settings, rigging, the spirit, IC and barrier sheets, and more).
- The "?" links now work on folded sections; players are never sent to a GM topic; a **Guide** button on every sheet opens the whole guide.
- Setting hints corrected; README updated.
- Small fixes: the dying line, the Effects tab and the Karma tooltip follow the rules in force; Spend Karma's Buy off asks first; the security-door field shows on every wall.

## v0.81.1 — Second review pass, security included (24 Oct 2026)
- More security holes closed, among them: rich text (such as a biography) could run script on the GM's screen; GM re-rolls on a forged card ran with GM rights; forged surgery and mod-install cards could move nuyen; another character's spell defense could be borrowed.
- A GM re-running a player's card now acts as that player. Player chat keeps colours and text styles but loses positioning. Refused house rules and dropped values are reported to the GM.
- New: a **Cover targets** button lets a mage cover allies with spell defense.
- Fixed: surgery, vehicle jobs on someone else's vehicle, slow toxins and timers, summoning re-rolls, Detonate, character import weapon names, availability dashes and Token Action HUD names.

## v0.81.0 — Whole-system review and security audit (24 Oct 2026)
- About 140 bugs fixed, plus security holes: a forged chat card could make a player a GM or hand out nuyen on one GM click; character names could run script on the GM's screen; requests could pose as the GM.
- GM clicks on Apply (GM) cards now show a confirm built from the card's data. "Apply players' GM-only changes by themselves" is now off by default.
- Fixed: spirit drain and Spell Pool, surgery after a TN change, morale, Essence drain re-rolls, round timers across combats, skill-gear penalties, reload action cost, exclusive spells, character import parsing, dismissing spirits, and more.
- Note: Foundry sends every message and actor to every player's browser, so hidden information is hidden in the interface only.

## v0.80.0 — The "SR2E Unified Rules Revamp" rules source (24 Oct 2026)
- A new world setting, **Rules source**: "SR2E Book Rules" (the default, unchanged) or "SR2E Unified Rules Revamp", an alternate ruleset. Switch it in Game Settings or the GM panel's Setup tab; the GM's house rules still win, and the House rules window marks every row the Revamp changes.
- The Revamp changes about 150 rules: no dodging gunfire, knockdown, Strength against recoil, Stun overflow, bleeding, first aid, critical successes, Karma costs, casting and drain, Control Pool limits, vehicle damage, rigger feedback, drone-link interception, locks and detectors, and more. Some larger subsystems are listed but not built.
- The Book Rules behave exactly as in v0.79.0.

## v0.79.0 — Rules checked against the book (23 Oct 2026)
- About 40 rules now follow the book where an official source backs them, each with a switch back: weapon and Strength ranges, recoil, Smartlink II, flechette, grenade scatter, reloads, the Combat Pool cap, surprise order, the Visibility Table, reach, Perception, healing in stages, social attitudes, skill Karma, vehicle speed, crashes and rams, sensors, repair time, dump shock, jamming, Spell Pool and spell defense.
- Fixed: spell defense from another player's protector, a stale self-recovery result after a Karma re-roll, the rest dialog's Stun care rows, weather on vehicle sensors, and more.

## v0.78.0 — Rules changes from the book check (23 Oct 2026)
- About 20 rules now work as the book does, each with a house-rule switch back: legwork, flash grenades, the monowhip, stim and tranq patches, the toxin extractor and tracheal filter, symbiotes, the encephalon, mana barriers, invisibility, focus bonding, power foci, insect forms, critter immunities, Paralyzing Touch, Combat Sense, spell resistance, tamper alarms and barrier damage.
- Also: allergy levels, voice locks needing a voice-deception device, no parry with a riot shield, Hibernate, club reach 1 and the cybereye/cyberear Essence allowance.
- Fixed: paralysis drain, barrier Power, ammunition against barriers, immunity on disease, flash and the already-blind, and the whip check double click.

## v0.77.0 — Rules values corrected (23 Oct 2026)
- About 40 wrong rules values corrected (social tests, grenades, drones and remote decks, locks, spirits and critter powers, adepts, Killing Hands, area spells, starter templates and more).
- Fixed: importer letters, astral spirit initiative, flash falloff, casing time; existing Killing Hands powers are updated automatically.

## v0.76.0 — Player guide and licence (23 Oct 2026)
- The player guide (in-game "?" help) covers everything since v0.66.0 and is organised in categories; searching hides empty ones.
- A clear licence (CC BY-SA 4.0, SRA2 credited, unofficial and trademark notices, no rulebook text) and a release-ready README.
- The README, licence, system description and guide say up front that the system was written by Anthropic's Claude under human direction, with rules numbers from memory.
- Placeholder names without setting names (DocWagon kept).

## v0.75.0 — Cleared values stay cleared (23 Oct 2026)
- Values cleared on an unlinked token's actor now stay cleared on every open client. Before, a released hold, a used delay, an ended quest or a given-up project could still count until a reload.
- Fixed: two Act now clicks at once both went through.

## v0.74.0 — Chat-card cleanup (23 Oct 2026)
- Every chat message gets the SR2e card look, including the system's plain notices, typed chat and Foundry rolls.
- Outcomes read at a glance: green ✔ for success, red ✖ for failure, black ⚠ for disaster, purple ⇄ for a counterattack, amber outline for an attack waiting for the defense; contests show the winner, loser or tie. The colourblind dice setting uses its blue/orange set throughout.
- Fixed: damage taken and hits shown as successes; colourblind contrast on the light palette.

## v0.73.0 — Rare rules items, second half (23 Oct 2026)
- Matrix: players see only hosts they have found, and a host's codes only after Analyze; black IC blocks Graceful Logoff; persona damage lowers Matrix initiative.
- Vehicles and drones: rammer damage after the defense, passengers get hurt, the control rig bonus on gunnery and dodging, sensor locks run out, drone links can be intercepted and spoofed, firmpoints and hardpoints, missiles lock on to Signature.
- Characters and NPCs: Negotiation uses the opposed attribute, lifestyles can be owned outright, training keeps the specialization, NPCs get Threat and Professional Ratings and a Karma Pool, house-rule metatypes allowed; house rules for Exceptional Attribute, surplus flaws and a dearer Karma band. Undo covers map regions; vehicle mod installs are paid up front.
- Fixed: an unnamed vehicle mod never finished installing; unlinked grunts never lost "broken"; ended timed statuses kept repeating their message.

## v0.72.0 — Rare rules items, first half (23 Oct 2026)
- Combat and gear: blasts through walls, Take Aim, armor from its parts, smoke in melee, an ammo table (Stick-n-Shock, AV), indirect fire with a spotter.
- Health: drug doses and overdose, bioware vitals, reflex boosters that don't mix, Will to Live, Pain Tolerance, Toughness, Sensitive System, heat and electric shock.
- Magic: bound spirits when the master dies, astral combat, allowed metamagic, Spell Pool for dispel drain, Mana and Physical Barrier, wards stopping movers, wounds while projecting, innate spells, anchoring and ally Karma.
- Fixed: Will to Live on the GM's card; a critter's innate drain turning Physical.

## v0.71.0 — 21 common rules holes (23 Oct 2026)
- Fixes from the rules review: Karma on street contest cards, specializations on Stealth and Perception, creation foci, a rigger's dodge, MPCP caps on programs, generated sheaves for hosts, counterattack extras, dispel that shrinks a spell, invisibility everywhere, holds, astral switching costs, conjuring drain at the end, vehicle repair with a shop.
- Riggers now need the rigger adaptation to jump into their own non-drone vehicles (drones count as adapted).
- Fixed: a hold released several times at once.

## v0.70.0 — 22 bugs and exploits (23 Oct 2026)
- Fixes from the rules review: re-rolled cards go dead everywhere and Defend is remembered like Resist; one source for wound modifiers; drug TNs on tests; helpless and astral-only characters can't act physically; dying, smoke clouds and site responses run on world time; stun overflow carried box by box.
- Fixed: an attacker could re-roll after the target defended; two fast GM clicks applied a patch twice.

## v0.69.0 — Final rules review (23 Oct 2026)
- No changes in the game: a full rules review area by area. Its findings were fixed in v0.70.0–v0.73.0.

## v0.68.0 — Second interface pass (23 Oct 2026)
- Each player picks a sheet layout: Tabs (default), Combat column or Compact.
- An always-visible status strip (monitor, wound TN, initiative, pools, readied weapon, "Your turn") and a your-turn helper that greys out actions that no longer fit.
- Roll dialogs in two columns with one big Roll button and remembered choices; − / + steppers and the scroll wheel; a clickable condition monitor.
- For the GM: party cards and mook stat cards, a restyled combat tracker, GM-only parts marked with a striped edge, settings in sections, a searchable house rules window, grouped notifications, remembered window size and place.

## v0.67.0 — The look (23 Oct 2026)
- A new look on SR2e's own windows and chat cards.
- Per-player theme (Street dark, Corp light, High contrast), colour preset (Gunmetal cyan, Phosphor green, Magenta, Amber), window opacity, text size and reduced motion. Bundled fonts; every text colour meets WCAG AA contrast.
- Chat cards with an area-coloured header, a big success count and dice tiles; the condition monitor in wound groups with an Overflow row; portraits found by the character's name.

## v0.66.0 — GM setup tools and module support (22 Oct 2026)
- The GM panel's Setup tab: session checklist, players and characters, one-click token setup, starter kits, an item catalogue from pasted rows, CSV or catalogue files, and character stat-block import.
- A Kits tab in the Add window; Item Piles and Health Estimate support.
- The player guide (in-game "?" help) and three guided tours.
- Fixed: weapons and armor vanishing on an Item Piles pick-up.

## v0.65.0 — Things that take time wait for it (22 Oct 2026)
- Karma raises (training), orders with an Availability, spell learning and other timed work now wait for their time instead of happening at once. The GM can change the wait or finish it at once; players can give up and get their Karma or nuyen back.

## v0.64.0 — Creation wizard and advancement (22 Oct 2026)
- A step-by-step creation wizard (priorities, metatype, attributes, skills, magic, shopping, contacts); Finish creation keeps a Creation tab record.
- An advancement log, a read-only Current tab, a Spend Karma window and an optional approval queue (off by default) for player purchases and Karma spending.

## v0.63.0 — Adding things and sheet tidy-ups (22 Oct 2026)
- A + on every list heading opens one Add window (search, templates, compendium and world items; Free, Buy or Learn with Karma), and a simpler skill picker.
- Ratings and quantities edited on the row, duplicate, an Edit / Play switch, folding sections, sheet search, pinned quick actions and a setup warnings banner.
- Fixed: gear not stacking with the same item; the search box losing focus.

## v0.62.0 — The interface pass (20 Oct 2026)
- Every sheet and window scrolls and keeps its place; the tab bar stays at the top.
- Compact fields, NPC and spirit stat lines as small cells, a resizable item sheet grouped under headings, one look for lists, headings, buttons and warnings.
- Fixed: biographies, notes and descriptions showed an empty box (since v0.59.0); pool pips drawn as ammo bars.

## v0.61.0 — Rules gaps
- Health: DocWagon contracts, slow toxins, more drug effects, fire and poison immunity, healing via Apply (GM).
- Magic: seeing through invisibility, spirit initiative, totem drawbacks, paralysis and binding holds, magical links, exclusive spells, wards drawn on the map, bound spirits freed on the master's death, insect hosts.
- Gear, combat and more: skill gear, cyberears, smoke grenades, stun batons, monowhips, superior position, radios, fake SINs and licences, sheaf IC, gas devices; the NPC generator adds totems and riggers' vehicles.

## v0.60.0 — Foundry quality of life
- Scene regions with SR2 environments (background count, wards, smoke, darkness, cameras).
- Token Action HUD support, inline tests (`@SR2Test`, `/sr2`), tracker shortcuts, drag to and from chat, hover cards, NPC auto-resist, roll privacy per kind, sound cues and support for module makers.
- An SR2e Macros compendium.

## v0.59.0 — Foundry integration and play-breaking bugs
- A player can end their turn at the end of a pass, and Apply (GM) cards go through by themselves.
- The tracker's Next/Previous buttons follow SR2 passes; a Combat Turn is 3 seconds.
- Dropped items arrive not installed, bonded or loaded; deckers and riggers are dumped when they go down; spirits are disrupted, not killed.
- Token statuses, an Effects tab, rich text, area templates, a movement ruler, floating damage numbers, Shift-click quick rolls and hotkeys.

## v0.58.0 — Characters, gear and integration
- Plain Perception, time divided by successes, Build/Repair tools and gear repair, creation costs, languages, training time (house rule), pay negotiation, Karma award rows, recognition.
- Essence holes, filtration, bone lacing, surveillance and vision gear, legality, invisible and astral tokens; vehicle skills linked to Reaction.

## v0.57.0 — Matrix, vehicles and security
- Matrix: a security tally per intruder, loading utilities over time, Matrix damage modifiers, black IC holding a decker, shutdowns, Matrix perception and maneuvers, Slow/Restore/Validate, data bombs, comcalls, reality filters, hitcher jacks, BTL chips.
- Vehicles and security: Acceleration, crash tests after damage, called shots at vehicle parts, the driver's evasion, Rigger 2 maneuver scores (house rule), a vehicle design dialog, maglock types, casings, bypass tools.
- Fixed: every sheet edit failing on characters with Good Karma; jacking into a shut-down host.

## v0.56.0 — Magic and critters
- Sustained stat-changing spells, permanent spells, healing drain by the wound, touch spells, detection range, learning tests, ward rituals, manifesting, assensing by successes, centering.
- Totem spirits, nature spirits leaving at sunrise or sunset, taking control of spirits, binding by true name, the adept power-point budget and four adept powers; critter immunities and powers that change TNs and movement.

## v0.55.0 — Combat and health holes
- Take Aim, several targets in a phase, unaware targets, reloading, drawing weapons, armor per weapon, toxin weapons, slap patches, burning, holds, combined blasts, suppressive fire, cyberguns, first aid after magic, surgical trauma (house rule).

## v0.54.0 — Review fixes
- Wounds lower Initiative; physical adepts have no Spell Pool (house rule to give one); damage staging and the elemental rule became house rules; Essence goes at surgery while effects wait for recovery; one ware price everywhere.
- Fixed: Initiative dropping more than once per Combat Turn; a timed charge going off twice; rigged vehicles ignoring the rigger's wounds; bioware priced by grade.

## v0.53.0 — Safehouse construction sheet
- A new safehouse actor: location, size and 54 options in 9 categories, with build cost, upkeep, security, ward and more. It can make a security site, ward, home host and library or lodge.

## v0.52.0 — NPC generator
- Random people, groups, organisations, contacts, spirits, critters, fixers' jobs and street names at Threat Level 0–5, with a preview before anything is created.

## v0.51.0 — GM tools
- A tabbed GM panel (Scene, Combat, Party, NPCs, World, Tools, Log), world-time steps up to a year, and a dice and TN calculator.
- An undo log that takes the system's changes back one step at a time (Ctrl+Z on the canvas too).

## v0.50.0 — Target-number automation
- Modifiers from the scene and the actors (light, smoke, weather, cover, range, movement, background count, wounds…) are found automatically on every kind of test. Each can be switched off in the roll dialog, and the GM's "Change target number…" re-scores a rolled card.

## v0.49.0 — Street, Matrix, rigging and security leftovers
- Skills and gear in the builder, edges and flaws with Karma, contacts' own dice and favours, Heat, otaku channels and complex forms, jamming, programming, deck parts, turret traverse, mod installs, cargo by volume, site guards, tamper alarms, and stat-block import of cyberware, spells and powers.
- Fixed: a wired door re-tripping its alarm; players editing Heat; a fence offering ¥0.

## v0.48.0 — Health, magic and critters leftovers
- Fire through walls and along fuel, smoke from fires, reflecting powers, a possessed body's skills, allies by ritual, more ordeals and spell design options, contagion, radiation sickness, weather on driving, care after surgery.

## v0.47.0 — Combat and gear
- Wall cover from the whole token, melee defaulting to the linked attribute, scatter along the throw, confined blasts, group searches, scope vision, laser range, spells against objects, shields against ranged attacks, disarm tests, cyberware hurt by non-attack damage.

## v0.46.0 — Matrix and rigging
- Party and construct IC, programming and deck building, frames and agents in the turn order, optional otaku; chase tokens on the canvas, signal range and jamming, sensors, firing arcs, cargo, autosofts and vehicle mods; tamper alarms and device senses.

## v0.45.0 — Magic and critters
- Cleansing, divining, invoking, possessing, reflecting; initiation ordeals and group initiation; spell design; magical groups; toxic and insect shamans (optional); fire spreading.
- Bioware recovery and rejection, encephalons, chips, Availability by grade; sustained critter powers, great form spirits, ghoul and vampire diet.

## v0.44.0 — Characters and the street
- A builder that fills the sheet, edges and flaws, reputation, running and athletics, open, complementary and teamwork tests.
- Perception and social tables, rallying, grunts on their own tokens, Threat Rating; contacts' Loyalty, legwork, haggling and fencing.

## v0.43.0 — Gear and combat
- Concealability and searches, laser sights, imaging scopes, bipods and tripods, spells against vehicles, parrying with shields, smart and airburst grenades, timed charges, blasts catching vehicles, wall repair, cyberware damaged by heavy hits, cyberlimb details.
- Fixed: blasts never caught vehicle tokens (since v0.21.0).

## v0.42.0 — Health and environment
- Addiction, tolerance and withdrawal, disease over days, radiation, suffocation, hospital costs, lifestyle healing, protective gear and weather.

## v0.41.0 — Interface polish and GM tools
- Item templates, item layouts per type with warnings, field tooltips, the first GM panel, quick NPC rolls and group damage, drag a weapon onto a token to attack, colourblind-safe dice, Dice So Nice support.
- Fixed: a weapon dropped on its owner's own token attacked itself.

## v0.40.0 — Matrix leftovers
- Psychotropic IC, Shield / Armor / Mirrors / Smoke, agents, grid travel time, security deckers.

## v0.39.0 — Magic and critters
- Elemental secondary effects and the sustain limit, nature spirit domains, focus addiction, circles, libraries and lodges, ritual sending, signatures, the astral perception penalty, adept powers with effects, background count sources, dual-natured critters, weaknesses, Essence drain, shapeshifters.

## v0.38.0 — Skills and character creation
- Knowledge and language skills, concentrations, Build/Repair skills, Parry (house rule), a Skill Web, martial arts, a priority builder with build checks.
- Changed: with Skill Web links, unlinked skills no longer default (a house rule puts the old way back).

## v0.37.0 — Gear and combat leftovers
- Armor layering and shields, encumbrance, armor degrading (house rule), silencers, tracers, full cover, grenades thrown back, flamethrowers and rockets, demolitions, barrier damage, weapon rows with ammo pips and mode buttons.

## v0.36.0 — Tokens and the canvas
- Token vision from the character's eyes, Physical and Stun bars, wound icons, the pass and pools in the tracker, hotbar macros, token HUD buttons, links that pan to the target, roll privacy modes.

## v0.35.0 — Combat flow at the table
- Delaying, full defense as an interrupt, Karma Pool buying successes and refresh timing, Rule of One prompts and weapon jams.
- Outcome banners, folded dice with the TN on hover, GM apply / undo / adjust damage, one-click Resist all for blasts.

## v0.34.0 — Player-side test pass
- GM-only cards posted from a player's client are now hidden from that player.

## v0.33.0 — Upkeep
- Lifestyle with paid-until dates, Karma awards growing the Karma Pool, Karma costs for raises, a nuyen and Karma ledger, contacts and legwork, availability tests and buying, a GM award tool.

## v0.32.0 — Perception, social, grunts and morale
- Opposed perception against Stealth, opposed social tests with pheromones, grunt groups on one sheet, morale tests from Professional Rating.

## v0.31.0 — Toxins, drugs and hazards
- Toxins, drugs (doses, timed bonuses, crashes) and disease; falling, fire, drowning, cold and fatigue; stun weapons; timed blindness and standing up from prone.

## v0.30.0 — Bioware depth
- Bioware kinds (muscle augmentation, cerebral booster, synaptic accelerator and more), cultured bioware, conflicts with cyberware, Body Index side effects, surgery with recovery time.

## v0.29.0 — Cyberware depth
- Cyberlimbs, cyberweapons, stacking and the initiative cap, smartlink levels, vision and ear extras, datajack checks, damage and repair, grade costs, skillsofts and skillwires, Magic from Essence.

## v0.28.0 — The grid, sims, frames and connections
- LTGs and RTGs and logging on through them, hot and cold sim with overload, frames, connection modifiers (cellular, satellite, vehicle, remote).

## v0.27.0 — Matrix IC, operations and paydata
- The IC list (trace, tar, crippler, ripper, blaster and more), persona and IC defense, an operations catalogue, data stores and paydata, deck damage and repair, Medic.

## v0.26.0 — Building security
- A site actor with devices tied to tokens and doors, tally steps, alerts, response and lockdown; detection against Stealth, lock bypassing, security riggers, a Matrix host link.

## v0.25.0 — Vehicle combat
- Gunnery and weapon mounts, firing from and at moving vehicles, sensors, ECM/ECCM/ECD and sensor locks, passenger damage, ramming, remote control decks and drone groups, chases.

## v0.24.0 — Vehicles and rigging
- A vehicle actor with its damage track, driving tests (manual, jumped in, autopilot), crashes, control rigs, the Control Pool, rigged initiative, feedback and dump shock, anti-vehicle weapons.

## v0.23.0 — Sheets and settings
- House rules in Foundry's settings, tabbed character sheets with a summary header and quick-action bar, Defend/Resist prompts, an Attack dialog with a live TN preview and Shift-click quick attack.

## v0.22.0 — Core character rules
- Metatypes, non-magical healing, unconscious / dying / dead, the action economy, initiative ties and surprise.

## v0.21.0 — Combat additions
- Full defense, subduing, prone, friends in melee, charging, barriers, encumbrance, smoke, light sources, gyro mounts, clips, grenade kinds, walls and confined spaces, shotgun cones, walking fire.

## v0.20.0 — Melee and ranged additions
- Opposed melee with counterattacks, reach, unarmed, Strength-based damage, thrown and bow ranges, heavy recoil, ammunition, called shots, grenade scatter, shotgun spread, full auto over several targets, wall cover, light and vision, movement, knockdown.
- Bioware with Body Index, smartlink implants, cyber-vision and dermal armor.

## v0.19.0 — Measured combat distance
- Range bands from the canvas, elevation, scene units, melee reach and out-of-range blocking.

## v0.18.0 — The rest of magic
- Elemental spells and elementals' aid, projection limits and the empty body, area radius and line of sight, masking and anchoring, domains, elemental binding, totem environments, focus bonding and addiction, magic weapons, spells through wards, Karma for spells and initiation, ritual spotters, enchanting materials.

## v0.17.0 — The Matrix
- Cyberdeck and program items, the Hacking Pool, Matrix initiative, a host actor with subsystems, the security tally, sheaf and alerts, system tests, an IC actor, cybercombat, black IC, dump shock.

## v0.16.0 — More spellcraft
- Resisted non-combat spells, healing spells, background count, exclusive and fetish spells, ritual sorcery, magic loss, enchanting, allies, free spirits, watchers, astral quests.

## v0.15.0 — Astral signatures, tracking and geasa
- Signatures that fade with world time, astral tracking, geasa protecting Magic.

## v0.14.0 — Initiation and area magic
- Initiation and metamagic, aspected magicians, area and repeating effects, protective spell defense, barriers (wards).

## v0.13.0 — Sustained spells, foci and adepts
- Sustained spells, spell defense, foci, traditions and totems, adepts, materialization, assensing.

## v0.12.0 — Critter and spirit powers
- A configurable Power item for critters and spirits.

## v0.11.0 — The astral plane
- Astral perception and projection, astral form attributes and initiative, astral combat.

## v0.10.0 — Conjuring
- A spirit actor type, summoning with services, conjuring drain, banishing, immunity to normal weapons.

## v0.9.0 — Skills
- Specialization ratings and defaulting to a related skill at +2.

## v0.8.0 — Karma Pool
- Re-roll failures (rising cost), avoid disaster, refresh.

## v0.7.0 — Firing modes
- SS / SA / BF / FA, recoil and recoil compensation, burst and full-auto damage, magazines and reload, situational modifiers.

## v0.6.0 — Spellcasting
- Casting, drain, resisting spells, the Spell Pool.

## v0.5.0 — NPC sheet
- A compact NPC and critter sheet, stat-block import, clickable condition monitors.

## v0.4.0 — Cyberware
- Essence by grade, attribute, Reaction and initiative bonuses, Magic capped by Essence.

## v0.3.0 — Attacks
- The attack flow: an Attack button with target and range, Defend and Resist buttons on the cards, opposed net successes staging damage, armor by attack type.

## v0.1.0–v0.2.0 — First builds
- Not recorded in detail. The basics (attributes, success tests, damage and the condition monitor, initiative passes) were in place before v0.3.0.
