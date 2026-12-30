from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from datetime import date
from typing import TYPE_CHECKING

from inference.emotion_statistics import average_emotions
from preprocessing.chunker import normalize_text, split_sentences


if TYPE_CHECKING:
    from inference.model import EmotionModel


def _split_diary(text: str) -> tuple[str, list[str]]:
    normalized = normalize_text(text)
    if not normalized:
        raise ValueError('Diary is empty')
    return normalized, [sentence for sentence in split_sentences(normalized) if sentence.strip()]


class DiaryAnalyzer:
    def __init__(self, model: EmotionModel):
        self.model = model

    def analyze_emotions(self, text: str) -> dict:
        """Classify the diary and each sentence independently."""
        normalized, sentences = _split_diary(text)
        article = self.model.predict_emotion(normalized)
        paragraphs = []
        for index, sentence in enumerate(sentences, start=1):
            prediction = article if sentence == normalized else self.model.predict_emotion(sentence)
            paragraphs.append({'paragraph_id': index, 'text': sentence, **prediction})
        return {'article': article, 'paragraphs': paragraphs}

    def analyze_daily_emotions(self, entries: Iterable[dict]) -> list[dict]:
        """Group one person's entries by diary date and average their full-text scores."""
        by_date = defaultdict(list)
        for entry in entries:
            day = entry.get('entry_date')
            if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
                raise ValueError('Expected entry_date in YYYY-MM-DD format')
            prediction = self.model.predict_emotion(entry.get('body'))
            by_date[day].append(prediction)

        return [{'entry_date': day, **average_emotions(predictions)} for day, predictions in sorted(by_date.items())]
