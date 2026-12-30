from collections import Counter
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


def emotion_distribution(paragraphs: list[dict]) -> dict:
    if not paragraphs:
        return {}

    counts = Counter(paragraph['mood']['emotion'] for paragraph in paragraphs)

    total = len(paragraphs)

    return {emotion: {'count': count, 'ratio': count / total} for emotion, count in counts.items()}


def emotion_trajectory(paragraphs: list[dict]) -> list[dict]:
    return [
        {
            'paragraph_id': paragraph['paragraph_id'],
            'valence': paragraph['calibrated']['valence'],
            'arousal': paragraph['calibrated']['arousal'],
            'emotion': paragraph['mood']['emotion'],
            'row': paragraph['mood']['row'],
            'column': paragraph['mood']['column'],
        }
        for paragraph in paragraphs
    ]
