#!/usr/bin/env python3
"""Generate the "realish" group: one GM's master workbook, recreated with invented content.

The patterns come from a real GM's workbook (not included): every item tab starts with
"Category, Subcategory, ..." where Category is a section heading in caps and the item's name is in
Subcategory (no column is called Name); the header row repeats before some sections; "NA" and "-" cells;
costs as "1000¥", plain numbers or text formulas ("Rating x 15000¥"); typed "2/9" and "4/8" that Excel
turned into dates; a "Drone?" column holding "D"; a tab of magic traditions that is no item list.
Every item, maker and value here is invented.

Writes: master-workbook.xlsx, master-workbook.ods (LibreOffice conversion), the weapons tab exported as
"master-workbook - Weapons.csv" (Excel CSV UTF-8: BOM, CRLF) and ".tsv" (Google: LF), and
master-workbook.zip in Google Sheets' "Web page (.html, zipped)" layout (<Tab>.html + resources/sheet.css).
Run: python3 make.py   (needs openpyxl and LibreOffice's soffice).
"""
import datetime as dt
import html
import os
import shutil
import subprocess
import tempfile
import zipfile

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
BOOK = 'master-workbook'


def out(name):
    return os.path.join(HERE, name)


class D:
    """A cell Excel turned into a date: `typed` is what the GM typed, `date` what Excel kept."""
    def __init__(self, typed, year=2025):
        m, d = (int(x) for x in typed.split('/'))
        self.typed = typed
        self.date = dt.datetime(year, m, d)


# ---------------------------------------------------------------- the tabs

WEAPON_HEAD = ['Category', 'Subcategory', 'Concealability', 'Reach/Ammo', 'Mode', 'Damage', 'Weight', 'Availability', 'Cost', 'Street Index']
WEAPONS = [
    WEAPON_HEAD,
    ['MELEE WEAPONS', 'Gravel Knuckles', 9, 0, '-', '(STR)M', 0.2, '3/24 hrs', '75¥', 1],
    ['MELEE WEAPONS', 'Tidebreaker Club', 5, 1, '-', '(STR+1)M', 1, '2/24 hrs', 30, 1],
    ['MELEE WEAPONS', 'Sallow Hatchet', D('2/9'), 1, '-', '(STR+3)M', 1.5, '4/48 hrs', '400¥', 1],
    ['MELEE WEAPONS', 'Cinder Pike', 2, 2, '-', '(STR+2)S', 3, '6/72 hrs', '1000¥', 1.5],
    WEAPON_HEAD,
    ['SPECIAL WEAPONS', 'Hush Dart Pistol', 6, '4 (m)', 'SS', '6L', 1, '4/48 hrs', 750, 1.25],
    ['SPECIAL WEAPONS', 'Gnash Stunner', 4, '10 (c)', 'SA', '9S Stun', 1.5, '5/48 hrs', '1200¥', 1],
    ['SPECIAL WEAPONS', 'Weave Netgun', 3, '1 (m)', 'SS', 'NA', 4, '6/7 days', '900¥', 2],
    WEAPON_HEAD,
    ['PROJECTILE WEAPONS', 'Thornwood Bow', 'NA', 'NA', 'SS', '(STR+2)M', 1, '3/24 hrs', '300¥', 1],
    ['PROJECTILE WEAPONS', 'Lark Crossbow', 3, '1 (m)', 'SS', '5M', 3, '4/48 hrs', 450, 1],
    ['PROJECTILE WEAPONS', 'Skipping Stars', 8, 'NA', 'SS', '(STR)L', 0.5, '2/24 hrs', '30¥', 1],
]

AMMO_HEAD = ['Category', 'Subcategory', 'Intelligence', 'Damage', 'Blast', 'Weight', 'Availability', 'Cost', 'Street Index']
AMMUNITION = [
    AMMO_HEAD,
    ['FIREARM AMMUNITION', 'Gelcore Rounds', 'NA', 'As weapon, Stun', 'NA', 0.25, '3/36 hrs', '30¥', 1],
    ['FIREARM AMMUNITION', 'Splinterfoil Rounds', 'NA', '+1 Power', 'NA', 0.25, '5/48 hrs', '60¥', 1.5],
    ['FIREARM AMMUNITION', 'Tumbler Rounds', 'NA', '+1 Level vs. unarmored', 'NA', 0.25, '6/72 hrs', 90, 2],
    AMMO_HEAD,
    ['GRENADES', 'Thunderclap Grenade', 'NA', '10S Stun', '-1/m', 0.25, '4/48 hrs', '40¥', 1],
    ['GRENADES', 'Splinter Grenade', 'NA', '10S', '-1/m', 0.25, '5/48 hrs', '45¥', 1],
    ['GRENADES', 'Smoke Canister', 'NA', 'NA', '10m radius', 0.25, '3/24 hrs', '30¥', 1],
    AMMO_HEAD,
    ['LAUNCHER AMMUNITION', 'Drover Rocket', 3, '16D', '-1/50cm', '2.25/3.25', '18/14 days', '2000¥', 3],
    ['LAUNCHER AMMUNITION', 'Smoke Canister', 'NA', 'NA', '15m radius', 0.5, '4/48 hrs', '50¥', 1],
]

CYBER_HEAD = ['Category', 'Subcategory', 'Essence Cost', 'Cost', 'Availability', 'Street Index']
CYBERTECH = [
    CYBER_HEAD,
    ['HEADWARE', 'Brightwire Datajack', 0.2, '1000¥', '2/24 hrs', 0.9],
    ['HEADWARE', 'Owlglass Eyes', 0.2, '3000¥', '4/48 hrs', 1],
    ['HEADWARE', 'Murmur Memory', 'Mp / 300', 'Mp x 150¥', '3/24 hrs', 0.8],
    ['HEADWARE', 'Tallyman Skillwire', 'Rating x 0.2', 'Rating x 15000¥', '6/7 days', 1.5],
    CYBER_HEAD,
    ['BODYWARE', 'Hollowbone Lacing', 1.5, '60000¥', '8/14 days', 1.75],
    ['BODYWARE', 'Quickstep Reflexes', 2, 55000, '6/8 days', 1],
    ['BODYWARE', 'Slatehide Plating', 'Rating x 0.25', 'Rating x 6000¥', '5/10 days', 1],
]

BIOWARE = [
    ['Category', 'Subcategory', 'Body Index', 'Base Price', 'Availability', 'Street Index'],
    ['BIOWARE', 'Marrowspring Booster', 0.4, '22,000¥', '6/10 days', 1.5],
    ['BIOWARE', 'Tidelung Filters', 0.2, '8000¥', '4/48 hrs', 1],
    ['BIOWARE', 'Thornmuscle Grafts', 'Rating x 0.4', 'Rating x 20000¥', '8/12 days', 2],
    ['BIOWARE', 'Stillnerve Glands', 0.6, 45000, '10/14 days', 2.5],
]

VR2_HEAD = ['Drone?', 'Skill (Concentration)', 'Template (Chassis)', 'Vehicle Name', 'Handling', 'Speed', 'Accel', 'Body', 'Armor', 'Sig',
            'Autonav', 'Pilot', 'Sensor', 'Cargo', 'Load', 'Seating', 'Hardpoints', 'Firmpoints', 'Cost', 'Reference']
VEHICLE_R2 = [
    VR2_HEAD,
    [None, 'Car (Wheeled)', 'Sedan', 'Larkspur Commuter', D('4/8'), 105, 7, 3, 0, 2, 1, '-', 1, 6, 150, '1+3', 0, 1, 19500, 'House list p. 4'],
    [None, 'Bike (Wheeled)', 'Sport Bike', 'Kitefang Racer', D('3/6'), 150, 12, 2, 0, 2, '-', '-', 0, 1, 40, '1', 0, 0, 11000, 'House list p. 4'],
    [None, 'Truck (Wheeled)', 'Hauler', 'Oxbow Freighter', D('5/10'), 80, 5, 5, 3, 1, 1, '-', 1, 30, 2000, '2', 1, 2, 52000, 'House list p. 5'],
    ['D', 'Remote Ops (Drone)', 'Rotor Minidrone', 'Midge Spotter', 4, 40, 4, 1, 0, 6, 2, 2, 3, '-', 1, '-', 0, 0, 3800, 'House list p. 9'],
    ['D', 'Remote Ops (Drone)', 'Ground Drone', 'Badger Crawler', D('3/5'), 30, 3, 2, 2, 4, 1, 2, 2, 1, 25, '-', 1, 0, 9200, 'House list p. 9'],
    ['D', 'Remote Ops (Drone)', 'Fixed-Wing Drone', 'Swiftlet Glider', 3, 90, 9, 1, 0, 5, 2, 3, 2, '-', 2, '-', 0, 0, 7600, 'House list p. 10'],
]

VRAW_HEAD = ['Category', 'Subcategory', 'Handling', 'Speed', 'Accel', 'Body', 'Armor', 'Sig', 'Autonav', 'Pilot', 'Sensor', 'Cargo', 'Load', 'Cost', 'Notes']
VEHICLES_RAW = [
    [],
    VRAW_HEAD,
    ['Vehicle', 'Rustback Pickup', '4/7', 90, 6, 3, 0, 2, 1, '-', 1, 12, 500, 24000, None],
    ['Vehicle', 'Sable Cruiser', '3/9', 120, 8, 3, 1, 2, 2, '-', 1, 5, 120, 38000, 'Older stats; see the revised tab'],
    ['Vehicle', 'Puddle Skimmer', '4/6', 70, 5, 3, 0, 3, 1, '-', 1, 8, 300, 31000, 'Hovercraft'],
    VRAW_HEAD,
    ['Drone', 'Pellet Drone', '3', 50, 5, 1, 0, 6, 2, 2, 2, '-', 1, 2900, None],
    ['Drone', 'Ironmoth', '4', 60, 6, 2, 1, 5, 2, 3, 3, 1, 10, 12500, 'Rotor'],
]

TOTEMS = [
    ['Totem', 'Environment', 'Advantages', 'Disadvantages'],
    ['Old Heron', 'Wetlands', '+2 dice for detection spells', '-1 die for combat spells'],
    ['Grey Lynx', 'Forest', '+2 dice for illusion spells', 'Must make a Willpower test to leave a fight'],
    ['Ember Hound', 'Urban', '+2 dice for fire elementals', '-2 dice when alone'],
]

TABS = [('Weapons', WEAPONS), ('Ammunition', AMMUNITION), ('Cybertech', CYBERTECH), ('Biowear-Genetech', BIOWARE),
        ('Vehicle R2', VEHICLE_R2), ('Vehicles RAW', VEHICLES_RAW), ('Totems', TOTEMS)]


# ---------------------------------------------------------------- xlsx / ods

def make_xlsx():
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for title, rows in TABS:
        ws = wb.create_sheet(title)
        for i, r in enumerate(rows):
            for j, v in enumerate(r):
                if v is None or v == '':
                    continue
                c = ws.cell(row=i + 1, column=j + 1)
                if isinstance(v, D):
                    c.value = v.date
                    c.number_format = 'd-mmm'  # what Excel shows for a typed "2/9" or "4/8"
                else:
                    c.value = v
    path = out(BOOK + '.xlsx')
    wb.save(path)
    return path


def to_ods(xlsx_path):
    d = tempfile.mkdtemp()
    try:
        subprocess.run(['soffice', '--headless', '--convert-to', 'ods', '--outdir', d, xlsx_path],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.move(os.path.join(d, BOOK + '.ods'), out(BOOK + '.ods'))
    finally:
        shutil.rmtree(d, ignore_errors=True)


# ---------------------------------------------------------------- csv / tsv of the weapons tab

def text_of(v):
    if v is None:
        return ''
    if isinstance(v, D):
        return v.typed
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def make_exports():
    def cell(s, sep):
        return '"' + s.replace('"', '""') + '"' if any(c in s for c in (sep, '"', '\n')) else s
    csv = '\r\n'.join(','.join(cell(text_of(v), ',') for v in r) for r in WEAPONS) + '\r\n'
    with open(out(BOOK + ' - Weapons.csv'), 'wb') as f:
        f.write(b'\xef\xbb\xbf' + csv.encode('utf-8'))
    tsv = '\n'.join('\t'.join(text_of(v) for v in r) for r in WEAPONS)  # Google: no final newline
    with open(out(BOOK + ' - Weapons.tsv'), 'wb') as f:
        f.write(tsv.encode('utf-8'))


# ---------------------------------------------------------------- Google Sheets "Web page (.html, zipped)"

def col_letter(i):
    s = ''
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def html_display(v):
    """What Google Sheets shows in the page for a cell."""
    if isinstance(v, D):
        return '%d/%d/%d' % (v.date.month, v.date.day, v.date.year)
    return text_of(v)


def make_html_tab(sheet_id, rows):
    ncols = max(len(r) for r in rows)
    parts = ['<meta http-equiv="Content-Type" content="text/html; charset=utf-8">'
             '<link type="text/css" rel="stylesheet" href="resources/sheet.css" >'
             '<style type="text/css">.ritz .waffle a { color: inherit; }.ritz .waffle .s0{text-align:left;}.ritz .waffle .s1{text-align:right;}</style>'
             '<div class="ritz grid-container" dir="ltr"><table class="waffle" cellspacing="0" cellpadding="0"><thead><tr>'
             '<th class="row-header freezebar-origin-ltr"></th>']
    for j in range(ncols):
        parts.append('<th id="%dC%d" style="width:100px;" class="column-headers-background">%s</th>' % (sheet_id, j, col_letter(j)))
    parts.append('</tr></thead><tbody>')
    for i, r in enumerate(rows):
        parts.append('<tr style="height: 20px"><th id="%dR%d" style="height: 20px;" class="row-headers-background">'
                     '<div class="row-header-wrapper" style="line-height: 20px">%d</div></th>' % (sheet_id, i, i + 1))
        for j in range(ncols):
            v = r[j] if j < len(r) else None
            s = html.escape(html_display(v))
            numeric = isinstance(v, (int, float, D)) and not isinstance(v, bool)
            if len(s) > 14 and not numeric:
                parts.append('<td class="s0 softmerge"><div class="softmerge-inner" style="width:97px;left:-1px">%s</div></td>' % s)
            else:
                parts.append('<td class="%s">%s</td>' % ('s1' if numeric else 's0', s))
        parts.append('</tr>')
    parts.append('</tbody></table></div>')
    return ''.join(parts)


SHEET_CSS = ('.ritz .waffle a { color: inherit; }\n'
             '.ritz .waffle .s0{border-bottom:1px SOLID #000000;border-right:1px SOLID #000000;background-color:#ffffff;'
             'text-align:left;color:#000000;font-family:Arial;font-size:10pt;vertical-align:bottom;white-space:nowrap;direction:ltr;padding:2px 3px 2px 3px;}\n'
             '.ritz .waffle .s1{border-bottom:1px SOLID #000000;border-right:1px SOLID #000000;background-color:#ffffff;'
             'text-align:right;color:#000000;font-family:Arial;font-size:10pt;vertical-align:bottom;white-space:nowrap;direction:ltr;padding:2px 3px 2px 3px;}\n')


def make_html_zip():
    path = out(BOOK + '.zip')
    fixed = (2025, 6, 1, 12, 0, 0)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        for k, (title, rows) in enumerate(TABS):
            info = zipfile.ZipInfo(title + '.html', fixed)
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, make_html_tab(1004686845 + 7919 * k, rows or [[]]))
        info = zipfile.ZipInfo('resources/sheet.css', fixed)
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, SHEET_CSS)


if __name__ == '__main__':
    p = make_xlsx()
    to_ods(p)
    make_exports()
    make_html_zip()
    print('done')
