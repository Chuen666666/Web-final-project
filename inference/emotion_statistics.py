from collections import Counter


def emotion_distribution(paragraphs: list[dict]) -> dict:
    if not paragraphs:
        return {}

    counts = Counter(
        paragraph['mood']['emotion']
        for paragraph in paragraphs
    )

    total = len(paragraphs)

    return {
        emotion: {
            'count': count,
            'ratio': count / total
        }
        for emotion, count in counts.items()
    }


def emotion_trajectory(paragraphs: list[dict]) -> list[dict]:
    return [
        {
            'paragraph_id': paragraph['paragraph_id'],
            'valence': paragraph['calibrated']['valence'],
            'arousal': paragraph['calibrated']['arousal'],
            'emotion': paragraph['mood']['emotion'],
            'row': paragraph['mood']['row'],
            'column': paragraph['mood']['column']
        }
        for paragraph in paragraphs
    ]
