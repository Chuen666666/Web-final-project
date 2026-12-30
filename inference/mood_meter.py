from bisect import bisect_right
from math import hypot, isfinite

import numpy as np

from inference.mood_keywords import supports


KEYWORD_MARGIN = 0.06
POSITIVE = np.arange(16) % 4 >= 2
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


def select_semantic_label(scores, positive, text):
    if not np.isfinite(scores).all():
        raise ValueError('Invalid semantic similarity')
    eligible = np.flatnonzero(positive == POSITIVE)
    winner, runner_up = eligible[np.argsort(-scores[eligible], kind='stable')[:2]]
    if (
        scores[winner] - scores[runner_up] <= KEYWORD_MARGIN
        and supports(text, runner_up)
        and not supports(text, winner)
    ):
        return int(runner_up)
    return int(winner)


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
