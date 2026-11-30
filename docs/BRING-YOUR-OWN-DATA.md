# Bring your own data

The system ships no book data, but most tables already keep their own: a spreadsheet of gear, a folder of notes, a JSON file from another tool. **Import a file…** (GM panel, **Setup** in the top row, *Item catalogue*: the first button) reads them and makes catalogue entries from them: item templates for the Add windows and the shop, vehicles and drones, and critters.

What you import is your own. If it copies stats or text from a book, keep the result at your table and don't share it.

## What it reads

| File | How it is read |
|:--|:--|
| `.csv`, `.tsv`, `.txt` | One table. Commas, semicolons or tabs, as the spreadsheet paste reads them; the first row is the header. |
| `.xlsx` (Excel, Google Sheets, Numbers' export) | Every sheet is a table, named by its tab. Formulas give their last value. |
| `.ods` (LibreOffice, OpenOffice) | The same. |
| `.xls` (old Excel) | Not read: open it and save it as `.xlsx` or `.csv`. |
| `.json`, `.jsonl` | A catalogue file the system saved loads as it is. Any other JSON with a list of records is a table: a list of objects, `{"weapons": [...], "armor": [...]}` (one table per key), a list under `items`, `data`, `rows`, `records`, `entries`, `results` or `templates`, or one object per line (JSON Lines). Nested values become `parent.child` columns. |
| `.html`, `.htm` | Every table in the page. Google Sheets' *Download → Web page (.html, zipped)* gives one page per tab: choose the zip, and each tab is a table named after it. Pages saved from a wiki or by Excel's *Save as Web page* work too. |
| `.md` | A note with a `type` property is read as [Obsidian notes](OBSIDIAN-IMPORT.md) are. A note whose stats sit in a table instead gives that table (see below). |
| `.zip` | The files inside, by the same rules (one level: a zip inside a zip is skipped). |

You can choose many files at once, or a whole folder. Nothing changes in the world until you choose **Load into this world**; **Save as a catalogue file** gives you one file to load later or in another world.

## Laying out a table

One row per thing, with a header row:

| Name | Type | Damage | Conc | Ammo | Cost |
|:--|:--|:--|:--|:--|:--|
| ZZ Kestrel Sidearm | Weapon | 9M | 5 | 12 (c) | 550 |
| ZZ Street Jacket | Armor | | 6 | | 900 |
| ZZ Courier Van | Vehicle | | | | 30000 |

- **Name** (or *Item*, *Title*) is the one column every table needs. If yours is called something else, the next step lets you say which column it is.
- **Type** (or *Kind*, *Category*) says what each row is: `weapon`, `armor`, `gear`, `cyberware`, `bioware`, `spell`, `adept power`, `focus`, `critter power`, `cyberdeck`, `program`, `skill`, `vehicle`, `drone`, `critter`, and their plurals and usual names (`gun`, `deck`, `utility`…). A table with no Type column gets its kind from the sheet's tab or the file's name (a tab called *Spells*, a file called `cyberware.csv`), or from the window.
- A **Type** column whose values aren't kinds (a spell's *M*/*P*, a focus's kind) is read as that field, for the table's kind.
- **Other columns** fill fields by the names *Paste spreadsheet rows* understands; case, spaces and punctuation don't matter (`Street Index`, `street_index`, `SI`). Shorthands work: `9M`, `12 (c)`, `5/20/40/60`, `5/3`, `[(F/2)+1]S`, `4/6`. Columns named `system.something` write that field as they are (as the system's own CSV export does), except in a table inside a Markdown note, which is read as notes are: those columns are left out there.
- Blank cells and `-`, `—`, `n/a` are left empty. Units and signs in cells are fine (`550¥`, `1,200 nuyen`, `2.5 kg`, `~900`), and so are decimal commas and thousands dots (`0,5`, `1.500`).
- A title row above the header (one cell, like *Pell's gear list*) and blank rows are skipped. A sheet hidden in its workbook is listed but left unticked.
- Headers and kinds may be in German, Spanish, French or Italian for the common ones (*Name/Bezeichnung/Nombre*, *Typ/Art/Tipo*, *Waffe*, *Armadura*…); anything else you point at a field in the window.
- A weapon's class in the Type column (*Heavy Pistol*, *SMG*, *Pistols*) makes a weapon and gives it its skill. A tab or file named *Drones* or *Bioware* makes drones or bioware.
- Text files saved by older Windows programs (Windows-1252, Latin-1) are read with their accents and ¥ signs.

## Matching the columns

After you choose the files, the window lists every table it found, with each column, a few example values, and what the column **reads as**:

- *by itself: cost*: the system knows the header.
- *not used by itself*: it doesn't (your `Dmg Code`, `Conc.`, `Price (¥)`…). Choose the field it holds from the menu, or leave it unused.
- *Don't use this column*: leave out a column the system would otherwise read.

A Type value the system doesn't know (`Hold-out`, `Heavy Pistol`) is listed too: choose the kind those rows are, or leave them out. The summary at the bottom changes as you choose: how many of each kind the files make, the rows left out and why, and the columns still unused.

When the same thing is in two files, the file read later wins (in the order you chose them, and inside a zip in its order), whatever their formats, field by field: a price list with only names and costs updates the costs and keeps the rest. An export from another Foundry system has its `system.…` columns read by their plain names (`system.damage.value` as *damage*), so they match or can be pointed at a field; an HTML description becomes plain text.

Tick **Remember these choices for files with the same columns** (on by default) and the next file with the same headers, in any order, comes up with your choices already made. The choices are kept in the world.

A spreadsheet often turns a value like `4/8` or `2/9` into a date. A cell that is a whole date (in any column but the description) is read back as `4/8` (month/day), as is Excel's `8-Apr` text in a vehicle's *Handling*, and the console says so; a column with dates also gets a ⚠ in the window so you can check the original. A spreadsheet set to day/month turns `4/8` into 4 August, which reads back as `8/4`: check those.

## Markdown notes with a table

A note with no `type` property but a table is read as tables: every table in it, named by the heading above it. A two-column table of stats, like this one, is one thing named after the note's `name` property, its first `# Heading`, or its file name:

```markdown
# ZZ Kestrel Sidearm

| Stat | Value |
|---|---|
| Type | Weapon |
| Damage | 9M |
| Concealability | 5 |
| Cost | 550 |
```

Its kind comes from a *Type* row, or else from the window's *Kind for rows that don't name one*.

## Blank spreadsheets

[`import-templates/`](import-templates/) has a blank sheet for every kind, with every column the import reads by itself:

- `sr2e-blank.xlsx` and `sr2e-blank.ods`: one tab per kind, plus a *Mixed* tab with a Type column;
- one `.csv` per kind (`weapon.csv`, `vehicle.csv`…).

Fill in the rows you need and leave the other columns empty. The sheets are made from the system's own column lists (`scripts/import-templates.mts`), so they always match what it reads.

## Tests

`src/module/rules/__tests__/fixtures/import-corpus/` holds about forty invented files written as different people would write them (tidy and messy spreadsheets, European CSV, other-language headers, multi-tab workbooks, JSON from other tools, Obsidian vaults, stat-table notes, mixed zips), each with what a careful person would expect it to import as. `node --import tsx --import ./src/module/__tests__/helpers/english-lang.ts scripts/import-corpus.mts` prints the report; the tests check it.

## Other imports

- **Paste spreadsheet rows** (same section) takes rows copied straight from a spreadsheet, for a quick handful.
- **[Obsidian notes](OBSIDIAN-IMPORT.md)**, one note per thing with properties, are one case of *Import a file…*: choose the folder.
- **Characters** come in through the character import on the Bio tab ([DATA-FORMATS.md](DATA-FORMATS.md)).
