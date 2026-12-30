from bisect import bisect_right
from math import hypot, isfinite

import numpy as np


VALENCE_THRESHOLDS = (-0.8, 0.0, 0.8)
AROUSAL_THRESHOLDS = (-0.4, 0.0, 0.5)

NEUTRAL_RADIUS = 0.25


MOOD_MATRIX = (
    ('憤怒', '焦慮', '驚喜', '興奮'),
    ('煩躁', '緊張', '愉快', '開心'),
    ('悲傷', '失落', '平靜', '滿足'),
    ('沮喪', '疲倦', '放鬆', '安心'),
)


def classify_mood(valence: float, arousal: float) -> dict:

    if not isfinite(valence) or not isfinite(arousal):
        raise ValueError('Invalid emotion coordinates')

    if not (-2 <= valence <= 2 and -2 <= arousal <= 2):
        raise ValueError('Coordinates must be within [-2, 2]')

    if hypot(valence, arousal) <= NEUTRAL_RADIUS:
        return {'emotion': '中性', 'row': None, 'column': None}

    column = bisect_right(VALENCE_THRESHOLDS, valence)
    row = 3 - bisect_right(AROUSAL_THRESHOLDS, arousal)

    return {'emotion': MOOD_MATRIX[row][column], 'row': row, 'column': column}


def classify_context(vector, center, weights):
    features = vector - center
    features /= np.maximum(np.linalg.norm(features, axis=-1, keepdims=True), 1e-8)
    scores = features.ravel() @ weights
    if scores.shape != (17,) or not np.isfinite(scores).all():
        raise ValueError('Invalid context scores')
    label = int(scores.argmax())
    if label == 16:
        return {'emotion': '中性', 'row': None, 'column': None}
    row, column = divmod(label, 4)
    return {'emotion': MOOD_MATRIX[row][column], 'row': row, 'column': column}
