from math import fsum

from inference.emotion_classifier import EMOTION_IDS, EMOTION_NAMES


def average_emotions(predictions: list[dict]) -> dict:
    """Average one full-text V2 prediction per entry for a single day."""
    if not predictions:
        raise ValueError('Expected at least one diary prediction')
    count = len(predictions)
    scores = {name: fsum(p['emotion_scores'][name] for p in predictions) / count for name in EMOTION_NAMES}
    winner = max(scores, key=scores.get)
    return {'entry_count': count, 'emotion_id': EMOTION_IDS[winner], 'emotion_name': winner, 'emotion_scores': scores}
