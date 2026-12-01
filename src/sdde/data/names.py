"""Fictional names for the orders case. No real people or customer companies (legit-data rule 7)."""

# Per region: (given names, family names).
PEOPLE: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "na": (
        ("Avery", "Jordan", "Morgan", "Riley", "Casey", "Dana", "Quinn", "Elliot"),
        ("Whitlock", "Marsh", "Delaney", "Okafor", "Brandt", "Salas", "Pruitt", "Kimball"),
    ),
    "eu": (
        ("Anouk", "Matteo", "Ingrid", "Lukas", "Zofia", "Henrik", "Elodie", "Radu"),
        ("Verhoeven", "Bellandi", "Sandqvist", "Kranich", "Wrona", "Aaltonen", "Morvan", "Ionescu"),
    ),
    "apac": (
        ("Aiko", "Rohan", "Mei", "Arjun", "Linh", "Jiho", "Priya", "Kaia"),
        ("Tanabe", "Kulkarni", "Zhou", "Menon", "Pham", "Seo", "Raman", "Tuhiwai"),
    ),
    "latam": (
        ("Camila", "Thiago", "Valentina", "Mateo", "Renata", "Joaquin", "Luciana", "Andres"),
        ("Quiroga", "Barbosa", "Ibarra", "Villalobos", "Ferraz", "Paredes", "Zamora", "Arrieta"),
    ),
}

# Handles are "<stem>-<kind>": invented place-like stems and a trade word.
HANDLE_STEMS = (
    "quillbrook", "fernhollow", "copperfen", "larkmoor", "saltmarrow", "amberquay", "thistlewick",
    "brindlecove", "mossgate", "harrowpine", "windlecrest", "otterfold", "sablereach",
    "juniperholt", "pebbleshaw", "kestrelby", "marlowfen", "duskwater", "hazelmere", "ironbarrow",
)  # fmt: skip
HANDLE_KINDS = ("supply", "trading", "studio", "labs", "works", "logistics", "clinic", "foods")

# (category, product name, lowest price, highest price) in USD; the SKU follows the list order.
PRODUCTS: tuple[tuple[str, str, float, float], ...] = (
    ("office", "A4 copy paper, 5 reams", 18.0, 34.0),
    ("office", "Gel pens, box of 50", 22.0, 40.0),
    ("office", "Lever arch files, pack of 10", 24.0, 45.0),
    ("office", "Whiteboard 120 x 90 cm", 60.0, 110.0),
    ("office", "Sticky notes, 24 pads", 9.5, 18.0),
    ("packaging", "Corrugated cartons, pack of 25", 28.0, 55.0),
    ("packaging", "Packing tape, 36 rolls", 40.0, 70.0),
    ("packaging", "Bubble wrap roll, 100 m", 35.0, 65.0),
    ("packaging", "Mailer bags, pack of 500", 30.0, 60.0),
    ("packaging", "Pallet stretch film, 6 rolls", 55.0, 95.0),
    ("electronics", "Wireless barcode scanner", 90.0, 180.0),
    ("electronics", "Thermal label printer", 160.0, 290.0),
    ("electronics", "27 inch monitor", 190.0, 320.0),
    ("electronics", "USB-C docking station", 85.0, 170.0),
    ("electronics", "Conference speakerphone", 110.0, 230.0),
    ("cleaning", "Surface disinfectant, 4 x 5 L", 38.0, 72.0),
    ("cleaning", "Paper hand towels, case of 16", 26.0, 48.0),
    ("cleaning", "Bin liners, 200 pack", 14.0, 28.0),
    ("cleaning", "Microfibre cloths, pack of 100", 32.0, 58.0),
    ("cleaning", "Mop and bucket trolley", 65.0, 125.0),
    ("furniture", "Ergonomic task chair", 180.0, 360.0),
    ("furniture", "Height-adjustable desk", 290.0, 480.0),
    ("furniture", "Steel shelving unit", 95.0, 210.0),
    ("furniture", "Three-drawer pedestal", 110.0, 220.0),
)
