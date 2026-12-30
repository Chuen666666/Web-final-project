from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from datetime import date
from typing import TYPE_CHECKING

from inference.aggregation import hierarchical_pooling
from inference.calibration import calibrate
from inference.emotion_statistics import average_emotions, emotion_distribution, emotion_trajectory
from inference.mood_meter import classify_mood
from preprocessing.chunker import count_tokens, normalize_text, split_long_sentence, split_sentences


if TYPE_CHECKING:
    from inference.model import VADModel


def _split_diary(text: str) -> tuple[str, list[str]]:
    normalized = normalize_text(text)
    if not normalized:
        raise ValueError('Diary is empty')
    return normalized, [sentence for sentence in split_sentences(normalized) if sentence.strip()]


class DiaryAnalyzer:
    def __init__(self, model: VADModel):
        self.model = model
        self.tokenizer = model.tokenizer
        self.max_length = model.max_length

    def _process_emotion(self, record: dict, *, context_text: str | None = None) -> None:
        calibrated = calibrate(record['valence'], record['arousal'])

        if context_text is not None and getattr(self.model, 'is_finetuned', False):
            mood = self.model.classify_finetuned_article(context_text, calibrated)
        else:
            mood = classify_mood(calibrated['valence'], calibrated['arousal'])

        record['calibrated'] = calibrated
        record['mood'] = mood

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
        if not getattr(self.model, 'is_finetuned', False):
            raise ValueError('Daily emotion scores require the V2 model')

        by_date = defaultdict(list)
        for entry in entries:
            day = entry.get('entry_date')
            if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
                raise ValueError('Expected entry_date in YYYY-MM-DD format')
            prediction = self.model.predict_emotion(entry.get('body'))
            by_date[day].append(prediction)

        return [{'entry_date': day, **average_emotions(predictions)} for day, predictions in sorted(by_date.items())]

    def analyze(self, text: str, article_id: str, batch_size=16, *, contextual_segments: bool | None = None):
        """Return VAD measurements alongside labels, using the V2 head when loaded."""
        normalized_text, sentences = _split_diary(text)
        if contextual_segments is None:
            contextual_segments = getattr(self.model, 'context_weights', None) is not None

        records = []

        special_tokens = self.tokenizer.num_special_tokens_to_add(pair=False)

        for paragraph_id, sentence in enumerate(sentences, start=1):
            chunks = split_long_sentence(sentence, self.tokenizer, self.max_length)

            for chunk_id, chunk in enumerate(chunks, start=1):
                token_count = count_tokens(chunk, self.tokenizer)

                records.append(
                    {
                        'article_id': article_id,
                        'paragraph_id': paragraph_id,
                        'chunk_id': chunk_id,
                        'text': chunk,
                        'token_count': token_count,
                        'content_token_count': token_count - special_tokens,
                    }
                )

        if not records:
            raise ValueError('No valid chunks')

        texts = [record['text'] for record in records]

        predictions = self.model.predict_batch(texts, batch_size=batch_size)

        for record, prediction in zip(records, predictions, strict=True):
            record.update(prediction)

        aggregation = hierarchical_pooling(records)

        article = aggregation['article']
        self._process_emotion(article, context_text=normalized_text)

        paragraphs = aggregation['paragraphs']
        for paragraph, sentence in zip(paragraphs, sentences, strict=True):
            if contextual_segments:
                paragraph['text'] = sentence
            if contextual_segments and len(paragraphs) == 1:
                paragraph['calibrated'] = article['calibrated'].copy()
                paragraph['mood'] = article['mood'].copy()
            else:
                self._process_emotion(paragraph, context_text=sentence if contextual_segments else None)

        distribution = emotion_distribution(paragraphs)
        trajectory = emotion_trajectory(paragraphs)

        return {
            'article_id': article_id,
            'text': text,
            'normalized_text': normalized_text,
            'paragraph_count': len(paragraphs),
            'chunk_count': len(records),
            'aggregation': aggregation,
            'distribution': distribution,
            'trajectory': trajectory,
            'chunks': records,
        }
