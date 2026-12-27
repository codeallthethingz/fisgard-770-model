"""Straightens the 1921 and 1959 pictures of the store onto its street fronts.

Run: uv run --with numpy --with pillow python scripts/prepare-store-photos.py <folder with the originals>
"""
import pathlib, sys
import numpy as np
from PIL import Image
from straighten import straighten

originals = pathlib.Path(sys.argv[1])
output = pathlib.Path(__file__).parent.parent / 'public' / 'photos'
HEIGHT = (16.5, 42.3)
DOUGLAS_BAY, SIDE_BAY = 74.1 / 11, 58.7 / 8

def pairs(places, columns, top, bottom):
    """Each column's two ends: under the cornice (39.3 m) and on the ledge above the shop windows (24.6 m)."""
    return [pair for along, (above, below) in zip(places, columns) for pair in (((along, 39.3), (above, top(above))), ((along, 24.6), (below, bottom(below))))]

def save(name, *parts):
    Image.fromarray(np.concatenate(parts, 1)).save(output / f'{name}.webp', quality=88)

cover = np.array(Image.open(originals / 'beaver-1921-cover.png').convert('RGB'))
douglas = [(1763, 1767), (1576, 1577), (1394, 1396), (1225, 1232), (1066, 1075), (917, 925), (770, 778), (640, 647), (515, 522), (402, 408)]
save('douglas-1921-straightened', straighten(cover, pairs([74.1 - DOUGLAS_BAY * i for i in range(1, 11)], douglas, lambda x: 775 + 0.1122 * (1980 - x), lambda x: 1243 + 0.0356 * (1985 - x)), (0, 74.1), HEIGHT))
fisgard = [(2076, 2080), (2148, 2150), (2217, 2219), (2282, 2283)]
extension = np.zeros((round((HEIGHT[1] - HEIGHT[0]) * 24), round(3 * SIDE_BAY * 24), 4), 'uint8')  # built in 1939
save('fisgard-1921-straightened', straighten(cover, pairs([SIDE_BAY * i for i in range(1, 5)], fisgard, lambda x: 775 + 0.459 * (x - 1985), lambda x: 1243 + 0.108 * (x - 1990)), (0, 5 * SIDE_BAY), HEIGHT), extension)

photo = np.array(Image.open(originals / 'store-1959.jpg').convert('RGB'))
douglas = [(2005, 2025), (2130, 2150), (2240, 2260), (2335, 2350), (2415, 2425), (2485, 2495), (2545, 2557), (2598, 2610), (2645, 2660), (2690, 2703)]
save('douglas-1959-straightened', straighten(photo, pairs([DOUGLAS_BAY * i for i in range(1, 11)], douglas, lambda x: 395 + 0.685 * (x - 1905), lambda x: 1055 + 0.272 * (x - 1893)), (0, 74.1), HEIGHT))
# The model's eight bays are equal, but the three of 1939 are narrower in the photo, so each part is straightened by itself.
old, new = [(1530, 1515), (1262, 1243), (1015, 990), (792, 768)], [(553, 520), (385, 362), (235, 208), (75, 48)]
top, bottom = lambda x: 440 + 0.232 * (1540 - x), lambda x: 1240 - 0.1007 * (x - 50)
save('herald-1959-straightened', straighten(photo, pairs([SIDE_BAY * i for i in range(1, 5)], old, top, bottom), (0, 5 * SIDE_BAY), HEIGHT), straighten(photo, pairs([SIDE_BAY * i for i in range(5, 9)], new, top, bottom), (5 * SIDE_BAY, 58.7), HEIGHT))
