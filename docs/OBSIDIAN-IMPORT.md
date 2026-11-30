# Importing from Obsidian notes

The GM panel's **Setup** view (a button in the panel's top row) has **Import a file…** under *Item catalogue* ([BRING-YOUR-OWN-DATA.md](BRING-YOUR-OWN-DATA.md) covers the spreadsheets and other files it reads). Given a folder of notes, it reads a folder of Markdown notes (or chosen `.md` files, or a `.zip` of them), one note per thing, and turns them into catalogue entries: item templates for the Add windows and the shop, vehicles and drones, and critters. You see what it found before anything changes. Then you either **load it into the world** (as a catalogue file loads) or **save it as a catalogue file** to load later or in another world.

Obsidian is optional: any folder of Markdown files with YAML front matter (the `---` block at the top) works.

The system ships no book data. What you import is your own. If your notes copy text or stats from a book, keep the result at your table and don't share it.

## A note

```markdown
---
type: weapon
weapon_class: Heavy Pistol
concealability: 5
ammo: "12 (c)"
mode: SA
damage: 9M
weight: 2
availability: "3/24 hrs"
cost: "550¥"
street_index: 1
legality: "4-E"
status: done
---
# Kestrel Sidearm

A made-up heavy pistol. Anything written here becomes the item's description.
```

- **Kind:** the `type` property. If your notes already use `type` for something else, use `sr2e_type` instead; it wins over `type`.
- **Name:** the `name` property, else the first `# Heading`, else the file name.
- **Fields:** every other property is matched to a field by the names the spreadsheet paste understands (*Paste spreadsheet rows* lists them). Case, spaces, `_` and `-` don't matter, so `street_index`, `Street Index` and `streetindex` are the same. Shorthands work too: `damage: 9M`, `ammo: "15 (c)"`, `range: 5/20/40/60`, `armor: 5/3`, `drain: "[(F/2)+1]S"`, `handling: 4/6`.
- **Description:** the note's text (without the properties), with links turned into plain words. Untick *Use each note's text as the description* to leave it out.
- **Left alone:** `books`, `sources`, `tags`, `aliases`, `status`, `edition`, `art`, `versions` and similar bookkeeping properties.

Quote a value that has a `:` or `#` in it, or that starts with `[`, `{`, `*`, `&` or `!`.

## Kinds (`type`)

| `type` | becomes |
|:--|:--|
| `weapon`, `firearm`, `melee weapon` | a weapon |
| `armor` | armor |
| `gear`, `equipment`, `ammunition`, `explosive`, `weapon accessory`, `compound`, `drug`, `toxin`, `biotech` | gear |
| `cyberware` | cyberware |
| `bioware`, `gene tech` | bioware (cyberware marked bioware, paid from Body Index) |
| `spell` | a spell |
| `adept power` | an adept power |
| `focus` | a focus |
| `critter power`, `spirit power`, `power` | a critter power |
| `cyberdeck` | a cyberdeck |
| `program`, `utility`, `matrix software` | a program |
| `skill`, `active skill`, `knowledge skill`, `language` | a skill |
| `vehicle` | a vehicle (an actor in the *Catalogue (SR2e)* folder) |
| `drone` | a drone |
| `critter`, `creature`, `animal` | an NPC marked critter, built from its attributes, powers and weaknesses |

The catalogue's own type words work too (`gun`, `cyber`, `deck`…). A note of any other kind (a rule, a place, a person, a session) is left out and listed.

## How SR2 values are read

- **A number with something after it** keeps its number, and the full value goes into the description: `cost: "20,000¥/level"` costs 20,000 and the description says *Cost: 20,000¥/level*. The same goes for `size: "32 Mp"`.
- **"—", "-", "NA" or "N/A"** means none: the field stays empty.
- **Legality:** `Legal`, `Needs a permit` (or `Permit`), `Restricted` or `Forbidden` sets the field. Anything else, such as a code like `4-E` or `6P-CC`, goes into the description: the code's categories don't map onto the system's four steps.
- **Weapons:** `weapon_class` (or `class`) sets the skill and specialization when the note names no `skill`: pistols, SMGs, assault rifles, shotguns and rifles use Firearms with that specialization; machine guns, assault cannons and mortars use Gunnery; launchers use Launch Weapons; bows and crossbows use Projectile Weapons; and edged weapons, clubs, pole arms and whips use their own skills (and are marked melee). Check the skill on anything unusual.
- **Spells:** `range: "LOS (A)"` means line of sight with an area; `target: "Willpower (R)"` means resisted by Willpower; `target: 4` is a fixed TN; any other target goes into the description. `spell_type` reads `Mana`/`M` or `Physical`/`P`.
- **Programs:** `utility: Read-Write Program` reads as the Read/Write utility (a trailing *Program* or *Utility* is dropped).
- **Vehicles:** `vehicle_class` or `class` (*Car*, *Bikes*, *Trucks*, *Boat*, *Rotorcraft*…) sets the kind of vehicle, and a class with *drone* in it makes a drone. `sig` is Signature.
- **Critters:** the six attributes are read as numbers (`5 x 4` reads as 5; `3/4` as 3; `—` as 1, with a note in the biography), plus Essence and Reaction if given, and `powers` and `weaknesses` as comma-separated lists (they become the critter's power items). `attacks`, `habitat`, `range` and `armor` go into the biography. A critter whose attributes are written from its Force (`F + 2`) is a spirit: it is left out, since the system makes spirits from their Force itself.

A value that can't be read (a word where a number belongs, a choice the field doesn't have) stays out of the field and is kept as a line of the description, so nothing in the note is lost. The note keeps its other fields, and the preview counts the values not read. The browser console (F12) lists every note left out and every value not read.

## Options in the window

- **The same name already here:** replace it, keep mine, or keep both (the same choice as when loading a catalogue file).
- **Fill in missing values:** world items and actors with the same type and name get the values they don't have yet.
- **Leave out notes whose status is:** a comma-separated list, `needs-review, draft` by default. Clear it to read everything.
- **Read these kinds:** untick kinds you don't want this time.

## A blank template

`docs/obsidian-template.md` is an empty note to copy: fill in `type` and the fields that kind has. In Obsidian you can make it a template (Settings → Templates).

## A made-up example

`docs/obsidian-example/` is a small folder of invented notes: two weapons, cyberware and bioware, two spells, an adept power, a truck, a drone, a critter, a note of another kind and a draft. Point the window at it to see what an import does before you try your own notes. Every name and number in it is made up.
