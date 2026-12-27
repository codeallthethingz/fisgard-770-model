"""Turns a photo of a wall into a straight-on picture of it."""
import math
import numpy as np

PIXELS_PER_METRE = 24

def fit(pairs):
    """Least-squares projective map from wall metres to photo pixels."""
    source = np.array([p[0] for p in pairs], float)
    target = np.array([p[1] for p in pairs], float)
    def normaliser(points):
        centre, scale = points.mean(0), math.sqrt(2) / np.linalg.norm(points - points.mean(0), axis=1).mean()
        return np.array([[scale, 0, -scale * centre[0]], [0, scale, -scale * centre[1]], [0, 0, 1]])
    ts, tt = normaliser(source), normaliser(target)
    rows = []
    for (a, b), (c, d) in zip(source, target):
        x, y, _ = ts @ (a, b, 1)
        u, v, _ = tt @ (c, d, 1)
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
    h = np.linalg.inv(tt) @ np.linalg.svd(np.array(rows))[2][-1].reshape(3, 3) @ ts
    projected = np.c_[source, np.ones(len(source))] @ h.T
    error = np.linalg.norm(projected[:, :2] / projected[:, 2:] - target, axis=1)
    return h, error

def straighten(photo, pairs, along, height):
    """The wall from along[0] to along[1] and height[0] to height[1], in metres; clear where the photo does not reach."""
    h, error = fit(pairs)
    print(f'average misfit {error.mean():.1f} px, worst {error.max():.1f} px')
    w, t = round((along[1] - along[0]) * PIXELS_PER_METRE), round((height[1] - height[0]) * PIXELS_PER_METRE)
    a, e = np.meshgrid(along[0] + (np.arange(w) + 0.5) / PIXELS_PER_METRE, height[1] - (np.arange(t) + 0.5) / PIXELS_PER_METRE)
    p = np.stack([a, e, np.ones_like(a)], -1) @ h.T
    x, y = p[..., 0] / p[..., 2], p[..., 1] / p[..., 2]
    inside = (x >= 0) & (y >= 0) & (x < photo.shape[1] - 1) & (y < photo.shape[0] - 1)
    x, y = np.clip(x, 0, photo.shape[1] - 1.001), np.clip(y, 0, photo.shape[0] - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    mixed = (photo[y0, x0] * (1 - fx) + photo[y0, x0 + 1] * fx) * (1 - fy) + (photo[y0 + 1, x0] * (1 - fx) + photo[y0 + 1, x0 + 1] * fx) * fy
    return np.dstack([mixed, inside * 255]).astype('uint8')
