#!/usr/bin/env python3
"""Generate the spreadsheet half of the import corpus (every item, maker and value is invented).

Run from anywhere: python3 make.py   (needs openpyxl; LibreOffice's soffice for the .ods files).
Text files (.csv, .tsv, .txt) are written here too, so the whole folder comes from this one script.
"""
import datetime as dt
import os
import re
import shutil
import subprocess
import tempfile
import zipfile

import openpyxl
from openpyxl.styles import Font

HERE = os.path.dirname(os.path.abspath(__file__))


def out(name):
    return os.path.join(HERE, name)


def write_text(name, text, encoding='utf-8'):
    with open(out(name), 'wb') as f:
        f.write(text.encode(encoding))


def write_csv(name, rows, sep=',', encoding='utf-8', crlf=False):
    def cell(v):
        s = '' if v is None else str(v)
        if any(c in s for c in (sep, '"', '\n', '\r')):
            s = '"' + s.replace('"', '""') + '"'
        return s
    nl = '\r\n' if crlf else '\n'
    write_text(name, nl.join(sep.join(cell(v) for v in r) for r in rows) + nl, encoding)


def cache_formulas(path, cached):
    """openpyxl writes formulas with an empty cached value; put in the value Excel would have saved.
    `cached`: {sheet index (1-based): {cell ref: value}}."""
    tmp = path + '.tmp'
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            m = re.match(r'xl/worksheets/sheet(\d+)\.xml$', item.filename)
            if m and int(m.group(1)) in cached:
                xml = data.decode('utf-8')
                for ref, val in cached[int(m.group(1))].items():
                    xml, n = re.subn(r'(<c r="%s"[^>]*>)<f>(.*?)</f><v\s*/?>(?:</v>)?' % ref,
                                     lambda mm: '%s<f>%s</f><v>%s</v>' % (mm.group(1), mm.group(2), val), xml)
                    assert n == 1, (path, ref)
                data = xml.encode('utf-8')
            zout.writestr(item, data)
    os.replace(tmp, path)


def to_ods(xlsx_path, ods_name):
    d = tempfile.mkdtemp()
    try:
        subprocess.run(['soffice', '--headless', '--convert-to', 'ods', '--outdir', d, xlsx_path],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        produced = os.path.join(d, os.path.splitext(os.path.basename(xlsx_path))[0] + '.ods')
        shutil.move(produced, out(ods_name))
    finally:
        shutil.rmtree(d, ignore_errors=True)


def sheet_rows(ws, rows, start=1):
    for i, r in enumerate(rows):
        for j, v in enumerate(r):
            if v is not None and v != '':
                ws.cell(row=start + i, column=j + 1, value=v)


# ---------------------------------------------------------------- 1. A tidy GM: the system's own column names

def gm_weapons():
    write_csv('gm-weapons.csv', [
        ['Name', 'Damage', 'Ammo', 'Range', 'modes', 'recoilComp', 'concealability', 'weight', 'cost', 'availability', 'streetIndex', 'skill', 'melee', 'reach', 'description'],
        ['Kestrel Sidearm', '9M', '12 (c)', '5/20/40/60', 'SA', '0', '5', '1', '550', '3/48 hrs', '1', 'Pistols', '', '', 'A compact sidearm with a polymer frame.'],
        ['Harrow & Vale Longarm', '8S', '20 (c)', '50/150/350/550', 'SA/BF', '1', '2', '4.5', '1800', '6/72 hrs', '1.5', 'Rifles', '', '', 'Hunting rifle, bolt rail for a scope.'],
        ['Quillback Shotgun', '10S', '8 (m)', '10/20/50/100', 'SA', '0', '3', '3.5', '700', '4/48 hrs', '1', 'Shotguns', '', '', ''],
        ['Gnatling Carbine', '6M', '32 (c)', '10/40/80/150', 'SA/BF/FA', '1', '4', '3', '900', '5/48 hrs', '1.25', 'Submachine Guns', '', '', 'Folding stock.'],
        ['Tidewater Cutlass', '(STR+2)M', '', '', '', '', '4', '1.5', '250', '3/24 hrs', '0.75', 'Edged Weapons', 'yes', '1', 'Basket-hilted blade.'],
        ['Ridgeline Stun Prod', '7S Stun', '', '', '', '', '5', '1', '600', '4/24 hrs', '1', 'Clubs', 'yes', '1', ''],
    ])


def gm_mixed():
    head = ['Name', 'Type', 'Damage', 'Armor', 'Drain', 'Ammo', 'Handling', 'speed', 'body', 'pilot', 'category', 'essenceCost', 'bodyIndex', 'rating', 'focusType', 'medkitRating', 'cost', 'availability', 'streetIndex', 'weight', 'concealability', 'description']
    rows = [
        ['Brindle Holdout', 'weapon', '4L', '', '', '6 (c)', '', '', '', '', '', '', '', '', '', '', '200', '2/24 hrs', '1', '0.5', '8', ''],
        ['Ashfall Jacket', 'armor', '', '5/3', '', '', '', '', '', '', '', '', '', '', '', '', '900', '2/36 hrs', '0.8', '2', '6', 'Lined duster.'],
        ['Lantern Helm', 'armor', '', '1/1', '', '', '', '', '', '', '', '', '', '', '', '', '200', '2/24 hrs', '1', '1', '0', ''],
        ['Copperline Headjack', 'cyberware', '', '', '', '', '', '', '', '', '', '0.2', '', '', '', '', '1000', '4/72 hrs', '1', '', '', ''],
        ['Marrow Weave', 'bioware', '', '', '', '', '', '', '', '', '', '', '0.6', '', '', '', '30000', '8/10 days', '1.5', '', '', 'Denser bone marrow.'],
        ['Spark Lash', 'spell', 'M', '', '[(F/2)+1]S', '', '', '', '', '', 'combat', '', '', '', '', '', '', '', '', '', '', ''],
        ['Quiet Mind', 'spell', '', '', '[(F/2)]L', '', '', '', '', '', 'detection', '', '', '', '', '', '', '', '', '', '', ''],
        ['Ember Ward Focus', 'focus', '', '', '', '', '', '', '', '', '', '', '', '2', 'spell', '', '90000', '8/14 days', '1', '', '', ''],
        ['Patchkit Medkit', 'gear', '', '', '', '', '', '', '', '', '', '', '', '', '', '4', '400', '3/24 hrs', '1', '1', '', ''],
        ['Flicker Step', 'adept power', '', '', '', '', '', '', '', '', '', '', '', '1', '', '', '0.5', '', '', '', '', 'Quick sidestep.'],
        ['Salvage Appraisal', 'knowledge skill', '', '', '', '', '', '', '', '', '', '', '', '2', '', '', '', '', '', '', '', ''],
        ['Gnat Drone', 'drone', '', '0', '', '', '4', '60', '1', '2', '', '', '', '', '', '', '4500', '4/48 hrs', '1', '', '', ''],
        ['Mule Hauler', 'vehicle', '', '2', '', '', '4/8', '90', '4', '0', 'truck', '', '', '', '', '', '32000', '4/72 hrs', '1', '', '', 'Box truck.'],
    ]
    write_csv('gm-mixed.tsv', [head] + rows, sep='\t')


# ---------------------------------------------------------------- 2. A player's messy sheet

def player_messy():
    write_csv('player-messy.csv', [
        ["Pell's Gear List (updated after run 7)", '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['Item', 'Type', 'Dmg', 'B/I', 'Conc.', 'Ammo', 'Avail', 'SI', '$', 'Wt (kg)', 'Notes'],
        ['Kestrel Sidearm ', 'WEAPON', '9M', '', '5', '12(c) clip', '3/48hrs', '1', '550¥', '1 kg', 'my main piece'],
        ['Pocket Rattler', 'weapons', '4L', '', '8', '6 (c)', '2/24 hrs', '1', '1,200 nuyen', '0.5', 'see p. 12'],
        ['Brisk Carbine', 'Weapon', '6M', '', '4', '32 (c)', '5/48 hrs', '1.25', '~900', '3', '-'],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['Thornweave Coat', 'armour', '', '5/3', '6', '', '4/48 hrs', '0.75', '1,500¥', '2.5 kg', 'long coat'],
        ['Scrap Vest', 'Armor ', '', '2/1', '8', '', 'n/a', '—', '150¥', '1', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['Glowstick pack', 'gear', '', '', 'n/a', '', '-', '', '25¥', '0.2', 'x10'],
        ['Medkit (rating 3)', 'Gear', '', '', '6', '', '3/24 hrs', '1', '300 nuyen', '1', ''],
        ['Trauma patch', 'GEAR', '', '', '—', '', '4/48 hrs', '1', '—', '', 'one left'],
        ['Kestrel Sidearm', 'weapon', '9M', '', '5', '12 (c)', '3/48 hrs', '1', '600¥', '1', 'bought a second one, price went up'],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['TOTAL', '', '', '', '', '', '', '', '3,325¥', '9.2', ''],
        ['* prices before haggling', '', '', '', '', '', '', '', '', '', ''],
    ])


# ---------------------------------------------------------------- 3. A European spreadsheet: semicolons, decimal commas, Latin-1

def euro():
    write_csv('euro-semicolon.csv', [
        ['Name', 'Type', 'Damage', 'Conc', 'Essence', 'Body Index', 'Cost (¥)', 'Availability', 'Street Index', 'Weight', 'Description'],
        ['Ombré Optics', 'Cyberware', '', '', '0,2', '', '1.500', '4/48 hrs', '1,5', '', 'Low-light eyes, réglage manuel'],
        ['Quickwire Spine', 'Cyberware', '', '', '2', '', '55.000', '8/14 days', '2', '', ''],
        ['Glacé Dermal Sheath', 'Cyberware', '', '', '0,75', '', '12.500', '6/7 days', '1', '', 'Kühl, glatt'],
        ['Densité Bones', 'Bioware', '', '', '', '0,8', '18.000', '8/10 days', '1,25', '', ''],
        ['Fléchette Pistol', 'Weapon', '5L', '6', '', '', '480', '3/48 hrs', '1', '1,25', 'Tiré à bout portant'],
    ], sep=';', encoding='cp1252', crlf=True)


# ---------------------------------------------------------------- 4. One big sheet with a Category column

def one_big_sheet():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Everything'
    sheet_rows(ws, [
        ['Item Name', 'Category', 'Damage', 'Armor', 'Conc', 'Rating', 'Price', 'Notes'],
        ['Brindle Holdout', 'Hold-out', '4L', None, 8, None, 200, 'fits in a boot'],
        ['Wasp Machine Pistol', 'SMG', '5M', None, 5, None, 650, None],
        ['Bulwark Heavy Pistol', 'Heavy Pistol', '10M', None, 4, None, 750, None],
        ['Ferrule Heavy Pistol', 'Heavy Pistol', '9M', None, 4, None, 700, 'cheaper knock-off'],
        ['Field Medkit', 'Medkit', None, None, 4, 4, 400, None],
        ['Torchlight', 'Misc', None, None, 7, None, 30, 'flashlight'],
        ['Hornet Drone', 'Drone', None, 0, None, None, 3500, 'rotor drone'],
        ['Pelican Van', 'Vehicle', None, 3, None, None, 28000, None],
        ['Lattice Vest', 'Armor', None, '4/2', 7, None, 650, None],
        ['Nightfall Bolt', 'Spell', 'S', None, None, None, None, 'combat spell'],
    ])
    ws['A1'].font = ws['B1'].font = Font(bold=True)
    wb.save(out('one-big-sheet.xlsx'))


# ---------------------------------------------------------------- 5. German headers (LibreOffice)

def german():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Ausrüstung'
    sheet_rows(ws, [
        ['Bezeichnung', 'Art', 'Schaden', 'Schutz', 'Tarnung', 'Munition', 'Reichweite', 'Verfügbarkeit', 'Straßenindex', 'Preis', 'Gewicht (kg)', 'Beschreibung'],
        ['Falkenauge Pistole', 'Waffe', '8M', None, 5, '10 (c)', '5/15/30/50', '4/48 Std.', 1, 480, 1, 'Leichte Pistole'],
        ['Sturmbock Flinte', 'Waffe', '10S', None, 3, '6 (m)', '10/20/50/100', '5/72 Std.', 1.25, 1200, 4, None],
        ['Knochenbrecher Schlagstock', 'Waffe', '(STR+1)M', None, 5, None, None, '2/24 Std.', 1, 90, 1, 'Teleskop'],
        ['Grauwolf Mantel', 'Panzerung', None, '4/2', 7, None, None, '3/36 Std.', 0.8, 850, 2, None],
        ['Brummer Funkgerät', 'Ausrüstung', None, None, 6, None, None, '2/24 Std.', 1, 300, 0.5, 'Handfunk'],
    ])
    for row in ws.iter_rows(min_row=2, min_col=9, max_col=9):
        for c in row:
            c.number_format = '0.00'
    for row in ws.iter_rows(min_row=2, min_col=10, max_col=10):
        for c in row:
            c.number_format = '#,##0 [$¥-411]'
    tmp = tempfile.mkdtemp()
    p = os.path.join(tmp, 'german-headers.xlsx')
    wb.save(p)
    to_ods(p, 'german-headers.ods')
    shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- 6. Spanish vehicle sheet with Handling mangled into dates

def spanish():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Vehículos'
    sheet_rows(ws, [
        ['Nombre', 'Clase', 'Manejo', 'Velocidad', 'Aceleración', 'Cuerpo', 'Blindaje', 'Firma', 'Piloto', 'Precio (¥)', 'Disponibilidad'],
        ['Mulita Furgón', 'Camión', '4/8', 90, 6, 4, 2, 2, 0, 32000, '4/72 hrs'],
        ['Zorro Moto', 'Moto', dt.datetime(2026, 3, 6), 160, 12, 2, 0, 2, 0, 9500, '3/48 hrs'],
        ['Gaviota Dron', 'Dron', 4, 60, 5, 1, 0, 6, 3, 4200, '4/48 hrs'],
        ['Tortuga Sedán', 'Coche', dt.datetime(2026, 5, 10), 120, 8, 3, 1, 2, 0, 21000, '3/72 hrs'],
    ])
    for r in (3, 5):
        ws.cell(row=r, column=3).number_format = 'd-mmm'
    for row in ws.iter_rows(min_row=2, min_col=10, max_col=10):
        for c in row:
            c.number_format = '#,##0'
    wb.save(out('vehiculos.xlsx'))


# ---------------------------------------------------------------- 7. A multi-tab campaign workbook

def campaign_book():
    wb = openpyxl.Workbook()
    cover = wb.active
    cover.title = 'Read Me'
    cover['A1'] = 'Glasswater Campaign: Gear Book'
    cover['A1'].font = Font(bold=True, size=16)
    cover['A3'] = 'Prices are list price; haggle at the table.'
    cover['A4'] = 'Last edited after session 12.'
    cover['A6'] = 'Tabs: Guns, Armour, Cyber, Spells, Rides.'

    cached = {}
    guns = wb.create_sheet('Guns')
    guns['A1'] = 'FIREARMS'
    guns['A1'].font = Font(bold=True, size=14)
    guns.merge_cells('A1:I1')
    gun_rows = [
        ['Name', 'Damage', 'Ammo', 'Mode', 'Conc', 'Smartgun', 'Base Cost', 'Street Index', 'Cost'],
        ['Kestrel Sidearm', '9M', '12 (c)', 'SA', 5, False, 550, 1.0, None],
        ['Copperjaw Heavy Pistol', '10M', '14 (c)', 'SA', 4, True, 800, 1.25, None],
        ['Vantor Assault Rifle', '8M', '30 (c)', 'SA/BF/FA', 3, False, 1500, 1.5, None],
        ['Linnet Holdout', '4L', '6 (c)', 'SS', 8, False, 160, 0.75, None],
    ]
    sheet_rows(guns, gun_rows, start=3)
    cached[2] = {}
    for i, r in enumerate(gun_rows[1:]):
        row = 4 + i
        guns.cell(row=row, column=9, value='=G%d*H%d' % (row, row))
        guns.cell(row=row, column=8).number_format = '0%'
        guns.cell(row=row, column=9).number_format = '#,##0'
        v = r[6] * r[7]
        cached[2]['I%d' % row] = int(v) if v == int(v) else v

    arm = wb.create_sheet('Armour')
    sheet_rows(arm, [
        ['Name', 'Ballistic', 'Impact', 'Conc', 'Cost', 'Avail'],
        ['Ashfall Jacket', 5, 3, 6, 900, '2/36 hrs'],
        ['Brushguard Vest', 3, 1, 9, 350, '2/24 hrs'],
        ['Ironbark Plate', 6, 4, 2, 2400, '6/72 hrs'],
    ])

    cyb = wb.create_sheet('Cyber')
    cyb['A1'] = "Cyberware (install at Mirren's clinic, 10% off)"
    cyb.merge_cells('A1:F1')
    sheet_rows(cyb, [
        ['Name', 'Essence', 'Rating', 'Cost', 'Avail', 'Notes'],
        ['Copperline Headjack', 0.2, None, 1000, '4/72 hrs', None],
        ['Hush Ears', 0.3, 2, 3500, '5/72 hrs', 'damper + amp'],
        ['Lattice Reflex Wiring', 2, 1, 55000, '8/14 days', 'the big one'],
    ], start=2)

    sp = wb.create_sheet('Spells')
    sheet_rows(sp, [
        ['Name', 'Type', 'Category', 'Damage', 'Drain', 'Duration'],
        ['Spark Lash', 'P', 'Combat', 'M', '[(F/2)+1]S', 'Instant'],
        ['Quiet Mind', 'M', 'Detection', None, '[(F/2)]L', 'Sustained'],
        ['Mend Flesh', 'M', 'Health', None, '[(F/2)-1]L', 'Permanent'],
        ['Hush Veil', 'P', 'Illusion', None, '[(F/2)+1]M', 'Sustained'],
    ])

    rides = wb.create_sheet('Rides')
    rides['A1'] = 'RIDES & DRONES'
    rides['A1'].font = Font(bold=True, size=14)
    rides.merge_cells('A1:I1')
    sheet_rows(rides, [
        ['Name', 'Class', 'Handling', 'Speed', 'Body', 'Armor', 'Sig', 'Pilot', 'Cost'],
        ['Mule Hauler', 'Truck', dt.datetime(2026, 4, 8), 90, 4, 2, 2, 0, 32000],
        ['Skitter Bike', 'Bike', dt.datetime(2026, 3, 6), 150, 2, 0, 2, 0, 9000],
        ['Gnat Drone', 'Drone', 4, 60, 1, 0, 6, 2, 4500],
        ['Pelican Van', 'Car', dt.datetime(2026, 4, 10), 110, 3, 1, 2, 0, 24000],
        ['rigger-only below', None, None, None, None, None, None, None, None],
        ['Hornet Drone', 'Drone', 5, 80, 1, 0, 7, 3, 3500],
    ], start=2)
    rides.merge_cells('A7:I7')
    for r in (3, 4, 6):
        rides.cell(row=r, column=3).number_format = 'm/d'

    hidden = wb.create_sheet('GM Only')
    sheet_rows(hidden, [
        ['Name', 'Type', 'Cost', 'Notes'],
        ['Prototype Railgun', 'weapon', 99999, 'not for sale (yet)'],
        ['Kestrel Sidearm', 'weapon', 1, 'old test row'],
    ])
    hidden.sheet_state = 'hidden'
    wb.save(out('campaign-book.xlsx'))
    cache_formulas(out('campaign-book.xlsx'), cached)


# ---------------------------------------------------------------- 8. Excel's CSV export of a vehicle sheet (Handling already a date)

def excel_vehicles():
    write_csv('excel-export-vehicles.csv', [
        ['Name', 'Handling', 'Speed', 'Accel', 'Body', 'Armor', 'Signature', 'Pilot', 'Cost'],
        ['Dray Flatbed', '8-Apr', '80', '5', '5', '3', '2', '0', '36,000'],
        ['Kitefin Skiff', '6-Mar', '70', '6', '3', '0', '3', '0', '14500'],
        ['Wren Scout Drone', '5', '45', '4', '1', '0', '8', '3', '2800'],
        ['Ostrich Runabout', '10-Apr', '130', '9', '2', '0', '3', '0', '11000'],
    ], crlf=True)


# ---------------------------------------------------------------- 9. A decker's sheet

def decker():
    write_csv('decker-stuff.csv', [
        ['Name', 'Type', 'Persona', 'MPCP', 'Hardening', 'Active Memory', 'Storage Memory', 'Program Type', 'Rating', 'Size (Mp)', 'Cost', 'Availability'],
        ['Moth Deck', 'Deck', '3/3/3/3', '4', '1', '100', '500', '', '', '', '18000', '4/7 days'],
        ['Kingfisher Deck', 'Cyberdeck', '6/5/5/4', '7', '3', '300', '1000', '', '', '', '95000', '12/30 days'],
        ['Needle', 'Utility', '', '', '', '', '', 'attack', '4', '64', '6400', '4/7 days'],
        ['Hushword', 'Utility', '', '', '', '', '', 'deception', '3', '18', '1800', '3/7 days'],
        ['Lantern Sweep', 'Program', '', '', '', '', '', 'browse', '2', '4', '400', '2/48 hrs'],
    ])


# ---------------------------------------------------------------- 10. A player's grimoire pasted from Google Sheets (tabs, .txt)

def grimoire():
    write_csv('my-grimoire.txt', [
        ['Spell', 'Type', 'Category', 'Duration', 'TN', 'Damage', 'Drain', 'Notes'],
        ['Glass Eye', 'M', 'detection', 'S', '4', '', '[(F/2)]L', 'see through walls'],
        ['Thorn Volley', 'P', 'combat', 'I', '', 'S', '[(F/2)+2]D', ''],
        ['Stillwater', 'M', 'health', 'P', '', '', '[(F/2)-2]L', 'calms bleeding'],
        ['Murmur Mask', 'P', 'illusion', 'S', '4', '', '[(F/2)+1]M', ''],
        ['Shoulder Heave', 'P', 'manipulation', 'S', '6', '', '[(F/2)+1]S', 'telekinetic shove'],
    ], sep='\t')


# ---------------------------------------------------------------- 11. Magic workbook (LibreOffice): adept powers, foci, critters

def magic():
    wb = openpyxl.Workbook()
    ap = wb.active
    ap.title = 'Adept Powers'
    sheet_rows(ap, [
        ['Name', 'PP', 'Level', 'Notes'],
        ['Feather Fall Stride', 0.5, 1, 'lands softly'],
        ['Iron Palm', 1, 2, None],
        ['Ghost Senses', 0.25, 1, 'hears through doors'],
    ])
    fo = wb.create_sheet('Foci')
    sheet_rows(fo, [
        ['Name', 'Focus Type', 'Force', 'Cost', 'Availability'],
        ['Ember Ward Focus', 'spell', 2, 90000, '8/14 days'],
        ['Stillheart Talisman', 'sustaining', 1, 15000, '6/14 days'],
        ['Brass Fang Dagger', 'weapon', 1, 100000, '10/30 days'],
    ])
    cr = wb.create_sheet('Spirits & Critters')
    sheet_rows(cr, [
        ['Name', 'B', 'Q', 'S', 'C', 'I', 'W', 'E', 'R', 'Powers', 'Weaknesses', 'Habitat'],
        ['Ashback Hound', 4, 5, 4, 1, 2, 3, 6, 5, 'Enhanced Senses (smell)', 'Allergy (smoke, mild)', 'city outskirts'],
        ['Mire Stalker', 6, 3, 6, 1, 2, 4, 6, 3, 'Concealment', None, 'swamps'],
        ['Kiln Spirit', 'F+1', 'F', 'F-1', 'F', 'F', 'F', 'F', 'F', 'Guard', None, 'homes'],
    ])
    tmp = tempfile.mkdtemp()
    p = os.path.join(tmp, 'magic.xlsx')
    wb.save(p)
    to_ods(p, 'magic.ods')
    shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- 12. Oddities: a line break in a name, long text, duplicates, formulas

LONG = ' '.join([
    'A palm-sized flare in a waxed card tube. Twist the cap and strike it on the striker strip; it burns a hard red for about fifteen minutes',
    'and throws enough light to read by at thirty metres.',
] * 1) + '\n\n' + ' '.join(
    'Squad notes %d: keep two in the van, one in every go-bag, and never light one indoors because the smoke sets off the sprinklers.' % i
    for i in range(1, 60))


def oddities():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Gear'
    sheet_rows(ws, [
        ['Name', 'Type', 'Cost', 'Weight', 'Description'],
        ['Grapple Gun\nMk II', 'gear', 450, 2, 'Fires a hook line up to 40 m.'],
        ['  Rope, 50 m  ', 'Gear ', 50, 3, None],
        ['Signal Flare', 'GEAR', 15, 0.2, LONG],
        ['Duct Tape', 'gear', 5, 0.2, 'first price'],
        ['Ration Bar', 'gear', None, 0.1, 'box of 4'],
        ['Glow Paint', 'gear', 20, 0.1, None],
        ['Duct Tape', 'gear', 7, 0.2, 'price after the shortage'],
    ])
    ws['C6'] = '=3*4'
    ws['B2'].alignment = openpyxl.styles.Alignment(wrap_text=True)
    ws['A2'].alignment = openpyxl.styles.Alignment(wrap_text=True)
    wb.save(out('oddities.xlsx'))
    cache_formulas(out('oddities.xlsx'), {1: {'C6': 12}})


# ---------------------------------------------------------------- 13. Empty, headers only, fake .xls, duplicates across files

def edge_cases():
    wb = openpyxl.Workbook()
    wb.active.title = 'Sheet1'
    wb.save(out('empty.xlsx'))
    write_csv('headers-only.csv', [['Name', 'Type', 'Damage', 'Conc', 'Cost', 'Availability']])
    with open(out('old-gear-list.xls'), 'wb') as f:
        f.write(bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) + bytes(504))
    write_csv('dupe-pair-1.csv', [
        ['Name', 'Type', 'Damage', 'Conc', 'Cost'],
        ['Corvid Revolver', 'weapon', '9M', '5', '400'],
        ['Slate Overcoat', 'armor', '', '6', '700'],
    ])
    write_csv('dupe-pair-2.csv', [
        ['Name', 'Type', 'Damage', 'Conc', 'Cost'],
        ['corvid revolver', 'weapon', '10M', '5', '450'],
        ['Plain Satchel', 'gear', '', '7', '40'],
    ])


if __name__ == '__main__':
    gm_weapons(); gm_mixed(); player_messy(); euro(); one_big_sheet(); german(); spanish()
    campaign_book(); excel_vehicles(); decker(); grimoire(); magic(); oddities(); edge_cases()
    print('\n'.join(sorted(f for f in os.listdir(HERE) if f not in ('make.py', 'expected.json'))))
