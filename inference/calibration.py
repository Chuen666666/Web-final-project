VALENCE_CENTER = 3.0911
AROUSAL_CENTER = 3.2706

VALENCE_SCALE = 1.5865
AROUSAL_SCALE = 1.8126


def clamp(value: float) -> float:
    return max(-2.0, min(2.0, value))


def calibrate(valence: float, arousal: float) -> dict:

    v = (valence - VALENCE_CENTER) * VALENCE_SCALE
    a = (arousal - AROUSAL_CENTER) * AROUSAL_SCALE

    return {
        'valence': clamp(v),
        'arousal': clamp(a)
    }
