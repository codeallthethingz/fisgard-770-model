"""Straightens the street and courtyard photos onto their walls, and draws the traced aerial and the laser height map.

Run: uv run --with numpy --with pillow --with rasterio python scripts/prepare-photos.py <folder with the originals>
"""
import json, pathlib, sys
import numpy as np
import rasterio
from PIL import Image, ImageDraw
from rasterio.warp import transform
from straighten import straighten

originals = pathlib.Path(sys.argv[1])
output = pathlib.Path(__file__).parent.parent / 'public' / 'photos'

# For each photo: points on the wall as (metres along the wall, elevation) and where they are in the photo.
def street_points(columns, spacing, first, to_photo):
    pairs = []
    for i, (x, top, bottom) in enumerate(columns):
        along = first + spacing * i
        pairs += [((along, 39.3), to_photo(x, top)), ((along, 24.7), to_photo(x, bottom))]
    return pairs

douglas_columns = [(1232, 312, 868), (1023, 383, 893), (847, 440, 912), (697, 494, 928), (568, 537, 943), (456, 578, 955), (356, 612, 965), (269, 641, 972), (190, 668, 980), (120, 692, 988)]
fisgard_columns = [(213, 390, 1003), (333, 495, 1035), (429, 577, 1058), (508, 647, 1078), (574, 700, 1098), (642, 752, 1110), (684, 790, 1120)]
WALLS = {
    'douglas': ('merrick_Main.jpg', street_points(douglas_columns, -74.1 / 11, 74.1 - 74.1 / 11, lambda x, y: (100 + x * 1700 / 1500, 150 + y * 1700 / 1500)), (0, 74.1), (16.5, 42.3)),
    'fisgard': ('merrick_Main.jpg', street_points(fisgard_columns, 58.7 / 8, 58.7 / 8, lambda x, y: (1750 + x, 150 + y)), (0, 58.7), (16.5, 42.3)),
    'courtyard-west': ('courtyard-from-239.jpg', [((34.02, 29.87), (985, 352)), ((46.74, 29.87), (378, 352)), ((34.02, 35.03), (985, 133)), ((46.74, 35.03), (378, 130))], (21.3, 53.1), (24.7, 40.2)),
}

for name, (file, pairs, along, height) in WALLS.items():
    print(name)
    photo = np.array(Image.open(originals / file).convert('RGB'))
    Image.fromarray(straighten(photo, pairs, along, height)).save(output / f'{name}-straightened.webp', quality=88)

# City outline over the aerial photo.
extent = (473040.0604, 5364091.5897, 473125.5895, 5364189.0928)
aerial = Image.open(originals / 'crd2021.jpg').convert('RGB')
aerial.save(output / 'aerial-2021.jpg', quality=90)
draw = ImageDraw.Draw(aerial)
def pixel(east, north): return ((east - extent[0]) / (extent[2] - extent[0]) * aerial.width, (extent[3] - north) / (extent[3] - extent[1]) * aerial.height)
rings = json.load(open(originals / 'city.json'))['features'][0]['geometry']['rings']
for ring in rings: draw.line([pixel(*p) for p in ring], fill=(255, 40, 60), width=6)
for box in [(265, 415, 432, 530), (270, 630, 435, 785), (272, 817, 440, 960), (278, 1065, 440, 1185), (480, 545, 553, 1035), (495, 465, 595, 540), (507, 1050, 605, 1120), (505, 238, 580, 380), (522, 1220, 590, 1355), (600, 487, 805, 525), (607, 1068, 815, 1095)]:
    draw.rectangle(box, outline=(255, 220, 0), width=4)
for box in [(808, 343, 1050, 522), (820, 1058, 1010, 1235)]: draw.rectangle(box, outline=(0, 200, 255), width=6)
aerial.save(output / 'aerial-traced.jpg', quality=88)

# Laser heights as colours.
url = '/vsicurl/https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-lidar/BC-Vancouver_Island_Sunshine_Coast_2018-1m-dsm.tif'
w, t = 700, 798
e, n = np.meshgrid(np.linspace(extent[0], extent[2], w), np.linspace(extent[3], extent[1], t))
with rasterio.open(url) as heights:
    x, y = transform('EPSG:26910', heights.crs, e.ravel(), n.ravel())
    z = np.array([s[0] for s in heights.sample(zip(x, y))]).reshape(t, w)
stops = np.array([16, 21, 25, 30, 40.2, 43, 47.2, 52])
colours = np.array([[38, 50, 78], [52, 84, 125], [58, 140, 150], [90, 170, 120], [236, 200, 90], [235, 150, 70], [210, 80, 70], [250, 240, 235]])
Image.fromarray(np.dstack([np.interp(z, stops, colours[:, i]) for i in range(3)]).astype('uint8')).save(output / 'laser-heights.png')
