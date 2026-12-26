from bisect import bisect_right
from math import hypot, isfinite


VALENCE_THRESHOLDS = (-0.8, 0.0, 0.8)
AROUSAL_THRESHOLDS = (-0.4, 0.0, 0.5)

NEUTRAL_RADIUS = 0.25


MOOD_MATRIX = (
    ('憤怒', '焦慮', '驚喜', '興奮'),
    ('煩躁', '緊張', '愉快', '開心'),
    ('悲傷', '失落', '平靜', '滿足'),
    ('沮喪', '疲倦', '放鬆', '安心')
)


def classify_mood(valence: float, arousal: float) -> dict:

    if not isfinite(valence) or not isfinite(arousal):
        raise ValueError('Invalid emotion coordinates')

    if not (-2 <= valence <= 2 and -2 <= arousal <= 2):
        raise ValueError('Coordinates must be within [-2, 2]')

    # 中性區域
    if hypot(valence, arousal) <= NEUTRAL_RADIUS:
        return {
            'emotion': '中性',
            'row': None,
            'column': None
        }

    # 計算 Mood Meter 位置
    column = bisect_right(VALENCE_THRESHOLDS, valence)
    row = 3 - bisect_right(AROUSAL_THRESHOLDS, arousal)

    return {
        'emotion': MOOD_MATRIX[row][column],
        'row': row,
        'column': column
    }
