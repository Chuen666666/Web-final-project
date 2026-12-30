"""MacBERT V2 labels in checkpoint order and normalized classification scores."""

import numpy as np


TAXONOMY_VERSION = 'mood-meter-1'
EMOTION_IDS = {
    '憤怒': 'vad-0-0',
    '焦慮': 'vad-0-1',
    '驚喜': 'vad-0-2',
    '興奮': 'vad-0-3',
    '煩躁': 'vad-1-0',
    '緊張': 'vad-1-1',
    '愉快': 'vad-1-2',
    '開心': 'vad-1-3',
    '悲傷': 'vad-2-0',
    '失落': 'vad-2-1',
    '平靜': 'vad-2-2',
    '滿足': 'vad-2-3',
    '沮喪': 'vad-3-0',
    '疲倦': 'vad-3-1',
    '放鬆': 'vad-3-2',
    '安心': 'vad-3-3',
    '中性': 'neutral',
}
EMOTION_NAMES = tuple(EMOTION_IDS)


def classify_context(vector, center, weights):
    features = vector - center
    features /= np.maximum(np.linalg.norm(features, axis=-1, keepdims=True), 1e-8)
    scores = features.ravel() @ weights
    if scores.shape != (17,) or not np.isfinite(scores).all():
        raise ValueError('Invalid context scores')
    label = int(scores.argmax())
    row, column = (None, None) if label == 16 else divmod(label, 4)
    exp_scores = np.exp(scores.astype(np.float64) - scores[label])
    normalized = exp_scores / exp_scores.sum()
    return {
        'emotion': EMOTION_NAMES[label],
        'row': row,
        'column': column,
        'emotion_scores': dict(zip(EMOTION_NAMES, normalized.tolist(), strict=True)),
    }
