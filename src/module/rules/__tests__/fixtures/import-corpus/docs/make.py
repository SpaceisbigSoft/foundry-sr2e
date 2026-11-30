#!/usr/bin/env python3
"""
Generator for the "docs" group of the import corpus: JSON, JSON Lines, Markdown and .zip files written the way
other people's tools and notes write them. Every name and number is invented.

Run from anywhere:  python3 make.py
It rewrites every file of the group beside this script (expected.json is written by hand and left alone).
"""
import io
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
# A fixed time for zip entries, so the zips come out the same each run.
ZIP_TIME = (2026, 3, 14, 20, 15, 0)


def dump(obj, indent=2):
    return json.dumps(obj, indent=indent, ensure_ascii=False) + "\n"


def write(name, text):
    with open(os.path.join(HERE, name), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def write_zip(name, entries):
    """entries: list of (path, str | bytes). Directories are implied by the paths, as most zip tools write them."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        dirs = []
        for path, _ in entries:
            parts = path.split("/")[:-1]
            for i in range(1, len(parts) + 1):
                d = "/".join(parts[:i]) + "/"
                if d not in dirs:
                    dirs.append(d)
        for d in dirs:
            z.writestr(zipfile.ZipInfo(d, ZIP_TIME), b"")
        for path, data in entries:
            info = zipfile.ZipInfo(path, ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data.encode("utf-8") if isinstance(data, str) else data)
    with open(os.path.join(HERE, name), "wb") as f:
        f.write(buf.getvalue())


def apple_double(name):
    """A small AppleDouble resource-fork file, as macOS's Archive Utility puts under __MACOSX/."""
    head = bytes.fromhex("00051607" "00020000") + b"Mac OS X        " + bytes.fromhex("0002")
    head += bytes.fromhex("00000009" "00000032" "00000020") + bytes.fromhex("00000002" "00000052" "00000000")
    return head + b"TEXTMDOWN" + bytes(32) + name.encode("utf-8")[:20]


# ------------------------------------------------------------------ 1. A tidy GM: the system's own field names

GM_TIDY = [
    {"name": "Wrenfield Compact", "type": "weapon", "skill": "Firearms", "specialization": "Light Pistols",
     "damagePower": 6, "damageLevel": "L", "damageType": "physical", "ammoMax": 10, "feed": "clip", "modes": "SA",
     "range": {"short": 5, "medium": 15, "long": 30, "extreme": 50},
     "concealability": 6, "weight": 1, "availability": "2/12 hrs", "streetIndex": 0.9, "cost": 325,
     "description": "A flat little pistol that rides in a jacket pocket."},
    {"name": "Halvard Breaker", "type": "weapon", "skill": "Firearms", "specialization": "Shotguns", "shotgun": True,
     "damagePower": 10, "damageLevel": "S", "ammoMax": 8, "feed": "internal", "modes": "SA",
     "range": {"short": 10, "medium": 20, "long": 50, "extreme": 100},
     "concealability": 3, "weight": 3.5, "availability": "3/48 hrs", "streetIndex": 1, "cost": 700},
    {"name": "Lattice Vest", "type": "armor", "ballistic": 3, "impact": 1, "concealability": 9, "weight": 1.5,
     "availability": "3/36 hrs", "streetIndex": 0.8, "cost": 450},
    {"name": "Mosswood Medkit", "type": "gear", "medkitRating": 3, "quantity": 1, "weight": 1.5,
     "availability": "2/24 hrs", "streetIndex": 1, "cost": 300},
    {"name": "Pellucid Eyes", "type": "cyberware", "essenceCost": 0.3, "lowLight": True, "thermographic": True,
     "grade": "standard", "availability": "5/4 days", "streetIndex": 1.25, "cost": 4200},
    {"name": "Cinder Bolt", "type": "spell", "category": "combat", "spellType": "physical", "range": "los",
     "duration": "instant", "damageLevel": "M", "damageType": "physical", "drainModifier": 1, "drainLevel": "S"},
    {"name": "Stillwater Token", "type": "focus", "focusType": "spell", "rating": 2, "category": "health",
     "availability": "6/10 days", "cost": 30000},
    {"name": "Trace Hound", "type": "program", "kind": "track", "rating": 4, "size": 48, "cost": 4800},
    {"name": "Ironbark Skin", "type": "adeptpower", "cost": 1, "level": 2, "ballistic": 1, "impact": 1},
    {"name": "Kitedeck Mk II", "type": "cyberdeck", "mpcp": 4, "bod": 2, "evasion": 2, "masking": 2, "sensors": 2,
     "activeMemory": 50, "storageMemory": 200, "ioSpeed": 30, "responseIncrease": 0, "cost": 12000},
    {"name": "Trail Reading", "type": "skill", "kind": "active", "attribute": "intelligence", "rating": 1},
    {"name": "Thornhide", "type": "power", "active": False, "description": "The critter's hide is studded with spines."},
]

# ------------------------------------------------------------------ 2. Keyed by kind, snake_case, a duplicate row

BY_KIND = {
    "weapons": [
        {"name": "Pike & Lantern Carbine", "damage_code": "8M", "conceal": 3, "ammo": "30 (c)", "fire_modes": "SA/BF",
         "range_bands": "0-20/21-60/61-150/151-300", "weight_kg": 3, "availability": "4/48 hrs", "street_index": 1.5,
         "cost_nuyen": 1100},
        {"name": "Osprey Needler", "damage_code": "5L", "conceal": 7, "ammo": "20 (c)", "fire_modes": "SA",
         "range_bands": "0-5/6-15/16-30/31-50", "weight_kg": 0.5, "availability": "3/24 hrs", "street_index": 1,
         "cost_nuyen": 260},
        {"name": "Pike & Lantern Carbine", "damage_code": "8M", "conceal": 3, "ammo": "30 (c)", "fire_modes": "SA/BF/FA",
         "range_bands": "0-20/21-60/61-150/151-300", "weight_kg": 3, "availability": "4/48 hrs", "street_index": 1.5,
         "cost_nuyen": 1150, "notes": "Re-entered after the price change; this row is the current one."},
    ],
    "armour": [
        {"name": "Drover Longcoat", "ballistic": 4, "impact": 2, "conceal": 6, "weight_kg": 2, "availability": "2/36 hrs",
         "street_index": 0.75, "cost_nuyen": 650},
        {"name": "Slate Helm", "ballistic": 1, "impact": 1, "stacks": True, "weight_kg": 1, "cost_nuyen": 200},
    ],
    "spells": [
        {"name": "Hollow Voice", "category": "illusion", "spell_type": "M", "duration": "sustained", "target": 4,
         "drain_code": "[(F/2)-1]L"},
        {"name": "Marrow Knit", "category": "health", "spell_type": "M", "duration": "permanent", "drain_code": "[(F/2)+1]M",
         "heals": True},
    ],
    "drones": [
        {"name": "Moth Sentry", "handling": "4/6", "speed": 40, "body": 1, "armor": 0, "sig": 6, "pilot": 2, "sensor": 2,
         "cost_nuyen": 3500},
    ],
    "vehicles": [
        {"name": "Corrie Flatbed", "vehicle_class": "Truck", "handling": "4/8", "speed": 95, "accel": 6, "body": 4,
         "armor": 0, "sig": 2, "autonav": 1, "sensor": 1, "seating": "1+2", "cost_nuyen": 29500},
    ],
}

# ------------------------------------------------------------------ 3. An API-style dump with nested values

API_DUMP = {
    "status": "ok",
    "generated": "2026-02-02T09:00:00Z",
    "page": 1,
    "data": {
        "items": [
            {"id": "itm_0101", "title": "Saltreed Heavy Pistol", "kind": "weapon", "subtype": "Heavy Pistol",
             "damage": {"power": 9, "level": "M", "type": "physical"},
             "stats": {"concealability": 5, "ammo": {"capacity": 12, "feed": "clip"}, "weight": 2},
             "price": {"amount": 575, "currency": "NUY"}, "availability": "3/36 hrs", "street_index": 1.0,
             "tags": ["sidearm", "common"], "created_at": "2025-11-02T18:22:10Z"},
            {"id": "itm_0102", "title": "Gallowglass SMG", "kind": "weapon", "subtype": "SMG",
             "damage": {"power": 6, "level": "M", "type": "physical"},
             "stats": {"concealability": 4, "ammo": {"capacity": 32, "feed": "clip"}, "weight": 3},
             "price": {"amount": 900, "currency": "NUY"}, "availability": "4/48 hrs", "street_index": 1.5,
             "tags": ["automatic"], "created_at": "2025-11-02T18:25:41Z"},
            {"id": "itm_0103", "title": "Shock Prod", "kind": "weapon", "subtype": "Club",
             "damage": {"power": 7, "level": "S", "type": "stun"},
             "stats": {"concealability": 4, "ammo": None, "weight": 1},
             "price": {"amount": 450, "currency": "NUY"}, "availability": "2/24 hrs", "street_index": 1.0,
             "tags": [], "created_at": "2025-11-03T07:01:00Z"},
            {"id": "itm_0201", "title": "Quiltweave Jacket", "kind": "armor", "subtype": "Jacket",
             "armor": {"ballistic": 4, "impact": 2},
             "stats": {"concealability": 7, "weight": 2},
             "price": {"amount": 800, "currency": "NUY"}, "availability": "3/36 hrs", "street_index": 0.9,
             "tags": ["clothing"], "created_at": "2025-11-04T10:10:10Z"},
            {"id": "itm_0202", "title": "Ridgeplate Vest", "kind": "armor", "subtype": "Vest",
             "armor": {"ballistic": 5, "impact": 3},
             "stats": {"concealability": 3, "weight": 4},
             "price": {"amount": 1600, "currency": "NUY"}, "availability": "6/72 hrs", "street_index": 1.25,
             "tags": [], "created_at": "2025-11-04T10:12:00Z"},
            {"id": "itm_0301", "title": "Fieldpatch Kit", "kind": "gear", "subtype": "Medkit",
             "stats": {"rating": 2, "weight": 1},
             "price": {"amount": 200, "currency": "NUY"}, "availability": "2/12 hrs", "street_index": 1.0,
             "tags": ["medical"], "created_at": "2025-11-05T12:00:00Z"},
            {"id": "itm_0302", "title": "Lamplighter Goggles", "kind": "gear", "subtype": "Vision",
             "stats": {"weight": 0.5},
             "price": {"amount": 1500, "currency": "NUY"}, "availability": "4/36 hrs", "street_index": 1.0,
             "tags": ["optics"], "created_at": "2025-11-05T12:05:00Z"},
            {"id": "itm_0401", "title": "Brindle Dermal Lattice", "kind": "cyberware", "subtype": "Dermal",
             "essence": 0.5, "armor": {"ballistic": 1, "impact": 1},
             "price": {"amount": 6000, "currency": "NUY"}, "availability": "4/12 days", "street_index": 1.5,
             "tags": ["implant"], "created_at": "2025-11-06T08:30:00Z"},
        ],
        "total": 8,
    },
    "meta": {"api": "v3", "next": None},
}

# ------------------------------------------------------------------ 4. A Foundry item export (this system's paths)

LONG_TEXT = " ".join([
    "The Quillon Sabre came out of a small workshop that made theatre props before it made anything sharp.",
    "Its guard is a loop of blackened wire, its grip is wrapped in waxed cord, and its blade carries a faint ripple",
    "from the folding the smith insists on even though nobody can see it once the edge is ground.",
] * 22)

def foundry_doc(_id, name, type_, system, img="icons/svg/item-bag.svg", folder=None):
    return {
        "_id": _id, "name": name, "type": type_, "img": img, "system": system, "effects": [], "folder": folder,
        "sort": 0, "ownership": {"default": 0}, "flags": {"core": {"sourceId": f"Compendium.world.gear.Item.{_id}"}},
        "_stats": {"coreVersion": "12.331", "systemId": "sr2e", "systemVersion": "0.99.6",
                   "createdTime": 1767225600000, "modifiedTime": 1767312000000, "lastModifiedBy": "aB3dE5fG7hJ9kL1m"},
    }

FOUNDRY_LIST = [
    foundry_doc("Qn4mT8vR2cXw1LpZ", "Quillon Sabre", "weapon", {
        "skill": "Edged Weapons", "melee": True, "reach": 1, "damagePower": 3, "damageLevel": "M", "strengthPower": True,
        "damageType": "physical", "concealability": 4, "weight": 1.5, "availability": "3/24 hrs", "streetIndex": 1,
        "cost": 450, "description": LONG_TEXT}, img="icons/weapons/swords/sword-guard.webp"),
    foundry_doc("Hs7bK2pQ9mVn3XcY", "Tallow Revolver", "weapon", {
        "skill": "Firearms", "specialization": "Heavy Pistols", "damagePower": 10, "damageLevel": "M",
        "damageType": "physical", "ammoMax": 6, "ammo": 6, "feed": "cylinder", "modes": "SS",
        "range": {"short": 5, "medium": 20, "long": 40, "extreme": 60}, "concealability": 5, "weight": 2.25,
        "availability": "3/36 hrs", "streetIndex": 1.1, "cost": 640, "description": "<p>Six chambers, a long trigger pull.</p>"}),
    foundry_doc("Lm2nB4vC6xZ8aS0d", "Weatherline Poncho", "armor", {
        "ballistic": 2, "impact": 1, "concealability": 8, "weight": 1, "availability": "2/24 hrs", "streetIndex": 0.75,
        "cost": 220, "worn": False}),
    foundry_doc("Pp0oI9uY8tR7eW6q", "Gutterlight Flare", "spell", {
        "category": "illusion", "spellType": "physical", "range": "los", "area": True, "duration": "sustained",
        "drainModifier": 0, "drainLevel": "M", "resist": "intelligence"}),
    foundry_doc("Zx1cV2bN3mA4sD5f", "Fennel Glands", "cyberware", {
        "bioware": True, "bodyIndex": 0.4, "essenceCost": 0, "availability": "6/10 days", "streetIndex": 2,
        "cost": 18000, "description": "<p>Cultured glands that clear toxins faster.</p>", "cultured": True}),
]

# ------------------------------------------------------------------ 5. One item exported from another Foundry system

OTHER_SYSTEM_ITEM = {
    "name": "Thornback Scattergun",
    "type": "weapon",
    "img": "systems/othersys/icons/shotgun.webp",
    "system": {
        "description": {"value": "<p>A pump gun with a cut-down stock, favoured by dock crews.</p>", "chat": ""},
        "category": "shotgun",
        "damage": {"value": "10S", "type": "physical"},
        "conceal": {"value": 4},
        "ammo": {"value": 8, "max": 8, "type": "internal"},
        "modes": {"ss": True, "sa": True, "bf": False, "fa": False},
        "price": {"value": 950},
        "availability": {"value": "4/48 hrs"},
        "streetIndex": {"value": 1.25},
        "weight": {"value": 3.75},
        "equipped": False,
    },
    "effects": [],
    "flags": {"othersys": {"version": 3}},
    "_stats": {"coreVersion": "12.331", "systemId": "othersys", "systemVersion": "4.2.0",
               "createdTime": 1767225600000, "modifiedTime": 1767225600000, "lastModifiedBy": "Qw1Er2Ty3Ui4Op5A"},
}

# ------------------------------------------------------------------ 6. JSON Lines from a note app, camelCase

JSONL_ROWS = [
    {"itemName": "Gutter\nRazor", "itemType": "Melee Weapon", "damageCode": "(STR+1)L", "reach": 0, "conceal": 8,
     "priceNuyen": "90¥", "availabilityCode": "2/6 hrs", "notes": "Folds into the handle."},
    {"itemName": "Larkspur Hold-out", "itemType": "Weapon", "damageCode": "4L", "ammoCount": "4 (c)", "conceal": 9,
     "priceNuyen": "1,050 nuyen", "streetIdx": 1.25, "availabilityCode": "3/12 hrs"},
    {"itemName": "Ashcloak Liner", "itemType": "Armor", "armorRating": "2/1", "conceal": 12, "priceNuyen": "300¥",
     "availabilityCode": "2/24 hrs"},
    {"itemName": "Tidewater Lungs", "itemType": "Bioware", "bodyIndexCost": 0.6, "priceNuyen": "25,000¥",
     "availabilityCode": "8/14 days", "streetIdx": 2},
    {"itemName": "Glimmerdust", "itemType": "Drug", "addiction": 4, "priceNuyen": "75¥", "availabilityCode": "4/48 hrs",
     "notes": "Street name only; nobody admits to making it."},
    {"itemName": "Brass Compass Chip", "itemType": "Gear", "priceNuyen": "~150", "availabilityCode": "n/a",
     "notes": "see p. 12 of the house booklet"},
]

def jsonl():
    lines = [json.dumps(r, ensure_ascii=False) for r in JSONL_ROWS]
    lines.insert(3, "")  # a blank line, as a hand-joined file has
    return "\n".join(lines) + "\n"

# ------------------------------------------------------------------ 7. The system's own catalogue file

CATALOGUE = {
    "format": "sr2e-catalogue",
    "version": 2,
    "systemVersion": "0.99.6",
    "exportedAt": "2026-01-18T21:40:00.000Z",
    "templates": [
        {"id": "tplWeap0001aaaa", "type": "weapon", "name": "Marlin Service Pistol", "shop": True, "system": {
            "skill": "Firearms", "specialization": "Heavy Pistols", "damagePower": 9, "damageLevel": "M",
            "damageType": "physical", "ammoMax": 14, "feed": "clip", "modes": "SA", "concealability": 5,
            "cost": 600, "availability": "3/36 hrs", "streetIndex": 1}},
        {"id": "tplGear0001bbbb", "type": "gear", "name": "Ropecaster Kit", "system": {
            "weight": 2, "cost": 350, "availability": "3/24 hrs", "streetIndex": 1, "quantity": 1}},
        {"id": "tplSpel0001cccc", "type": "spell", "name": "Kindling Touch", "system": {
            "category": "combat", "spellType": "physical", "range": "touch", "duration": "instant",
            "damageLevel": "S", "damageType": "physical", "drainModifier": 0, "drainLevel": "M"}},
        {"id": "tplProg0001dddd", "type": "program", "name": "Mirror Veil", "system": {
            "kind": "mirrors", "rating": 3, "size": 27, "cost": 2700}},
    ],
    "kits": [],
    "actors": [
        {"type": "vehicle", "name": "Heronwing Skiff", "system": {
            "category": "boat", "handling": 3, "speed": 50, "accel": 5, "body": 3, "armor": 0, "signature": 3,
            "autonav": 1, "sensor": 1, "seating": "4", "cost": 21000}, "items": []},
        {"type": "npc", "name": "Gravel Shrike", "critter": True, "system": {},
         "statBlock": "B Q S C I W E R\n3 6x3 2 1 2/4 3 6 5", "items": []},
    ],
}

# ------------------------------------------------------------------ 8-14. Markdown notes

NOTE_LONGRIFLE = """---
type: weapon
weapon_class: Sniper Rifle
manufacturer: "[[Harrow & Vale]]"
damage: 14S
ammo: "6 (m)"
mode: SA
concealability: N/A
range: "1-50/51-350/351-800/801-1300"
weight: 7.5
availability: 8/14 days
street_index: 1.75
cost: "8,200¥"
legality: Restricted
status: done
aliases:
  - Vashti
  - the long one
tags:
  - gear/weapon
  - "#rifle"
sources: "[[House Rules]]"
---
# Vashti Longrifle

Built by [[Harrow & Vale]] for marksmen who walk a long way before they shoot.
Takes the [[Harrow & Vale#Scopes|H&V clamp]] scopes.

> [!note] Cost includes the carry case.
"""

NOTE_REFLEX = """---
Type: Cyberware
Essence Cost: 2
Rating: 1
Initiative Dice: 1
Reaction: 2
Grade: Standard
Availability: 6/8 days
Street Index: 1.5
Cost: 55,000 ¥
Tags: [ware, reflexes]
Created: 2025-12-01
---
Copper-threaded nerve sheathing. Twitchy for a week after the install.
"""

NOTE_PROWLER = """---
sr2e_type: critter
type: "[[Bestiary]]"
Body: 6
Quickness: 4 x 3
Strength: 7
Charisma: 1
Intelligence: 2/4
Willpower: 3
Essence: 6
Reaction: 3
attacks: "8S, +1 Reach"
habitat: Tidal flats and drainage canals
powers:
  - "[[Dual Natured]]"
  - Enhanced Senses (Smell)
  - Concealment
weaknesses:
  - Allergy (Salt, Mild)
tags: [critter, coast]
---
A long, low animal that waits in the reeds at the waterline. Invented for the Saltmarsh campaign.
"""

NOTE_EMBER = """---
Type: spell
Category: Combat
Spell Type: P
Range: LOS
Duration: Instant
Damage: M
Drain: "[(F/2)+1]M"
tags: [magic/combat, fire]
---
# Ember Lance

A line of heat from the caster's hand to the target. #spell #elemental-ish

Players call it "the hairdryer".
"""

NOTE_WASP = """# Burrow Wasp

A palm-sized surveillance drone that lands and burrows its legs into soft ground to wait.

| Stat | Value |
|---|---|
| Type | Drone |
| Handling | 4/6 |
| Speed | 45 |
| Accel | 5 |
| Body | 1 |
| Armor | 0 |
| Signature | 5 |
| Pilot | 3 |
| Sensor | 2 |
| Availability | 6/5 days |
| Cost | 7,500¥ |

Usually bought in pairs.
"""

NOTE_LEDGER = """---
tags: [gear, list]
updated: 2026-01-30
---
# Armory Ledger

What the fixer Ma Vosk has on her shelves this month. Prices are hers; haggle.

## Pistols

| Item | Dmg | Conc | Ammo | Mode | Cost | Notes |
|:--|:-:|:-:|:-:|:-:|--:|:--|
| [[Harrow Vale Mk3\\|Mk3 Pocket]] | 4L | 8 | 6 (c) | SA | 180¥ | tiny, loud |
| **Cobble Snub** | 9M | 6 | 5 (cy) | SS | 420¥ | revolver |
| Saltreed Heavy Pistol | 9M | 5 | 12 (c) | SA | 600¥ | *cheaper than the API price* |

## Rifles

| Item | Dmg | Conc | Ammo | Mode | Cost | Notes |
|:--|:-:|:-:|:-:|:-:|--:|:--|
| Fernhollow Hunting Rifle | 11S | — | 5 (m) | SA | 1,400¥ | bolt, scope extra |
| Gantry Assault Rifle | 8M | 2 | 38 (c) | SA/BF/FA | 1,850¥ | |

## Armour

| Item | Rating | Conc | Cost |
|---|---|---|---|
| Canvas Duster | 3/1 | 7 | 500¥ |
| Gantry Plate Vest | 6/4 | 2 | 2,300¥ |

## House notes

- Ma Vosk doesn't sell ammo by the box, only by the clip.
- Everything is a week late.
"""

NOTE_SESSION = """---
date: 2026-02-07
session: 14
players: ["[[Ruth]]", "[[Okoro]]", "[[Lin]]"]
tags: [session, plan]
---
# Session 14 – The Saltmarsh Job

## Schedule

| Time | Scene | Who |
|---|---|---|
| 19:00 | Recap, shopping | everyone |
| 19:30 | Meet at the boatshed | Lin's contact |
| 20:30 | The canals | prowlers! |

## Loot they might find

| Item | Found where |
|---|---|
| Brass Compass Chip | on the boatman |
| Fieldpatch Kit | in the skiff |

Remember: nobody has a boat licence.
"""

# ------------------------------------------------------------------ 15. An Obsidian vault zipped on a Mac

VAULT_WEAPON = """---
type: weapon
weapon_class: Heavy Pistol
damage: 9M
ammo: "12 (c)"
mode: SA
concealability: 5
cost: 600
availability: 3/36 hrs
---
The note says 600; the shop list in data/ was updated later.
"""

VAULT_ARMOR = """---
type: armor
armor: "4/2"
concealability: 6
cost: "700¥"
---
A long coat with plates sewn into the lining.
"""

VAULT_BIOWARE = """---
type: bioware
body_index: 0.3
cost: "12,000¥"
availability: 5/7 days
street_index: 1.5
---
"""

VAULT_ADEPT = """---
type: adept power
pp: 0.5
level: 1
tags: [adept]
---
# Featherfall Stride

The adept lands soft from a height.
"""

VAULT_RULE = """---
type: rule
tags: [house-rules]
---
# Called Shots

A called shot adds +4 to the target number and moves the damage up one level.
"""

VAULT_DRAFT = """---
type: focus
focus_type: spell
force: 2
status: draft
---
# Mirelight Ring

Not finished: the GM hasn't decided what it does yet.
"""

VAULT_TEMPLATE = """---
type:
cost:
availability:
street_index:
---
# {{title}}
"""

VAULT_README = """# My SR2 vault

Notes for the Saltmarsh campaign. Gear lives in Gear/, critters in Bestiary/.
"""

VAULT_CSV = "Name,Type,Cost,Avail\nRustgate Heavy Pistol,Weapon,650,3/36 hrs\nCanal Waders,Gear,120,1/12 hrs\n"

VAULT_JSON = dump([
    {"name": "Rustgate Heavy Pistol", "type": "weapon", "damage": "9M", "ammo": "12 (c)", "concealability": 5,
     "cost": 625, "availability": "3/36 hrs"},
])

OBSIDIAN_APP = dump({"alwaysUpdateLinks": True, "newFileLocation": "folder", "newFileFolderPath": "Inbox"})
OBSIDIAN_WS = dump({"main": {"id": "a1b2c3", "type": "split", "children": []}, "lastOpenFiles": ["Gear/Rustgate Heavy Pistol.md"]})
OBSIDIAN_PLUGINS = dump(["dataview", "templater-obsidian"])
# A data file of a community plugin: a list of records an import must not take as items.
OBSIDIAN_PLUGIN_DATA = dump({"items": [{"name": "Recent file", "type": "weapon", "path": "Gear/Rustgate Heavy Pistol.md"}]})

INNER_ZIP = io.BytesIO()
with zipfile.ZipFile(INNER_ZIP, "w") as _z:
    _z.writestr(zipfile.ZipInfo("old/Lost Pistol.md", ZIP_TIME), "---\ntype: weapon\ndamage: 6L\n---\n")

VAULT = [
    (".obsidian/app.json", OBSIDIAN_APP),
    (".obsidian/workspace.json", OBSIDIAN_WS),
    (".obsidian/community-plugins.json", OBSIDIAN_PLUGINS),
    (".obsidian/plugins/recent-files/data.json", OBSIDIAN_PLUGIN_DATA),
    ("README.md", VAULT_README),
    ("Gear/Rustgate Heavy Pistol.md", VAULT_WEAPON),
    ("Gear/Tarpaulin Greatcoat.md", VAULT_ARMOR),
    ("Gear/Hollowbone Marrow.md", VAULT_BIOWARE),
    ("Gear/data/shop.csv", VAULT_CSV),
    ("Gear/data/shop-update.json", VAULT_JSON),
    ("Magic/Featherfall Stride.md", VAULT_ADEPT),
    ("Bestiary/Saltmarsh Prowler.md", NOTE_PROWLER),
    ("Rules/Called Shots.md", VAULT_RULE),
    ("Drafts/Mirelight Ring.md", VAULT_DRAFT),
    ("Templates/Item.md", VAULT_TEMPLATE),
    (".trash/Deleted Pistol.md", "---\ntype: weapon\ndamage: 5L\ncost: 100\n---\n"),
    ("Archive/old-backup.zip", INNER_ZIP.getvalue()),
    ("Gear/.DS_Store", b"\x00\x00\x00\x01Bud1" + bytes(60)),
    ("__MACOSX/._README.md", apple_double("README.md")),
    ("__MACOSX/Gear/._Rustgate Heavy Pistol.md", apple_double("Rustgate Heavy Pistol.md")),
    ("__MACOSX/Gear/data/._shop.csv", apple_double("shop.csv")),
]

# ------------------------------------------------------------------ 16. A shared folder of mixed files, zipped

SHARED_README = "Shared gear folder\n\nPut new stuff in incoming/. Ask before editing the catalogue backup.\nLast tidy: Feb 2026\n"

SHARED_CSV = "name;type;cost;conc\nBrackwater Knife;weapon;80;8\nLanyard Light;gear;25;\n"

SHARED_BYKIND = dump({
    "weapons": [
        {"Name": "Brackwater Knife", "Damage": "(STR)L", "Conc": 9, "Cost": 95, "Reach": 0},
        {"Name": "Spindle Crossbow", "Damage": "6M", "Conc": 2, "Cost": 400, "Class": "Crossbow"},
    ],
    "gear": [
        {"Name": "Lanyard Light", "Cost": 30, "Weight": 0.2},
        {"Name": "Bellwether Radio", "Cost": 650, "Radio": 4, "Encryption": 2},
    ],
})

SHARED_JSONL = "\n".join(json.dumps(r) for r in [
    {"name": "Quickstep Booster", "type": "drug", "cost": 60, "addiction": 3},
    {"name": "Tarn Grenade", "type": "weapon", "damage": "10M", "cost": 40, "blast": True},
]) + "\n"

SHARED_CATALOGUE = dump({
    "format": "sr2e-catalogue", "version": 2, "systemVersion": "0.99.6", "exportedAt": "2026-01-02T10:00:00.000Z",
    "templates": [
        {"id": "tplShrd0001eeee", "type": "gear", "name": "Signal Mirror", "system": {"cost": 15, "weight": 0.1}},
        # An old copy: lists/by-kind.json, later in the zip, has the current price (30).
        {"id": "tplShrd0002ffff", "type": "gear", "name": "Lanyard Light", "system": {"cost": 20, "weight": 0.2}},
    ],
    "kits": [],
})

SHARED_NOTE = """# Spindle Crossbow

| Stat | Value |
|---|---|
| Type | Weapon |
| Damage | 6M |
| Concealability | 2 |
| Cost | 425 |
"""

SHARED = [
    ("Gear Share/README.txt", SHARED_README),
    ("Gear Share/catalogue-backup.json", SHARED_CATALOGUE),
    ("Gear Share/lists/quick.csv", SHARED_CSV),
    ("Gear Share/lists/by-kind.json", SHARED_BYKIND),
    ("Gear Share/incoming/new.jsonl", SHARED_JSONL),
    ("Gear Share/incoming/Spindle Crossbow.md", SHARED_NOTE),
    ("Gear Share/incoming/empty.json", "[]\n"),
    ("Gear Share/scans/cover.png", b"\x89PNG\r\n\x1a\n" + bytes(40)),
    ("__MACOSX/Gear Share/lists/._by-kind.json", apple_double("by-kind.json")),
    ("__MACOSX/Gear Share/incoming/._Spindle Crossbow.md", apple_double("Spindle Crossbow.md")),
]

# ------------------------------------------------------------------ 17-18. Empty lists, hand-edited JSON

EMPTY_LISTS = dump({"weapons": [], "armor": [], "notes": "nothing entered yet"})

HAND_EDITED = """{
  "weapons": [
    { "name": "Kettle Flechette Pistol", "damage": "7L", "conc": 6, "ammo": "15 (c)", "cost": 480, },
    { "name": "Rookery Shotgun", "damage": "9S", "conc": 3, "ammo": "6 (m)", "cost": 650 },
  ],
}
"""


def main():
    write("gm-tidy-list.json", dump(GM_TIDY))
    write("by-kind-snake.json", dump(BY_KIND))
    write("api-dump.json", dump(API_DUMP))
    write("foundry-items-export.json", dump(FOUNDRY_LIST))
    write("fvtt-Item-thornback-scattergun-Xr4tY7uI9oP2aS3d.json", dump(OTHER_SYSTEM_ITEM))
    write("player-export.jsonl", jsonl())
    write("sr2e-catalogue-backup.json", dump(CATALOGUE))
    write("Vashti Longrifle.md", NOTE_LONGRIFLE)
    write("Copperline Reflex Wiring.md", NOTE_REFLEX)
    write("Saltmarsh Prowler.md", NOTE_PROWLER)
    write("Ember Lance.md", NOTE_EMBER)
    write("Burrow Wasp.md", NOTE_WASP)
    write("Armory Ledger.md", NOTE_LEDGER)
    write("Session 14 - The Saltmarsh Job.md", NOTE_SESSION)
    write_zip("obsidian-vault.zip", VAULT)
    write_zip("gear-share.zip", SHARED)
    write("empty-lists.json", EMPTY_LISTS)
    write("hand-edited.json", HAND_EDITED)


if __name__ == "__main__":
    main()
