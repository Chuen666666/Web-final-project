from __future__ import annotations

from typing import TYPE_CHECKING

from inference.aggregation import hierarchical_pooling
from inference.calibration import calibrate
from inference.emotion_statistics import emotion_distribution, emotion_trajectory
from inference.mood_meter import classify_mood
from preprocessing.chunker import count_tokens, normalize_text, split_long_sentence, split_sentences


if TYPE_CHECKING:
    from inference.model import VADModel


class DiaryAnalyzer:
    def __init__(self, model: VADModel):
        self.model = model
        self.tokenizer = model.tokenizer
        self.max_length = model.max_length

    @staticmethod
    def _process_emotion(record: dict) -> None:
        # 座標校準
        calibrated = calibrate(
            record['valence'],
            record['arousal']
        )

        # 情緒分類
        mood = classify_mood(
            calibrated['valence'],
            calibrated['arousal']
        )

        record['calibrated'] = calibrated
        record['mood'] = mood

    def analyze(self, text: str, article_id: str, batch_size=16):

        # 文字正規化
        normalized_text = normalize_text(text)

        if not normalized_text:
            raise ValueError('Diary is empty')

        # 根據標點符號切分句子
        sentences = [sentence for sentence in split_sentences(normalized_text) if sentence.strip()]

        records = []

        special_tokens = self.tokenizer.num_special_tokens_to_add(pair=False)

        # 建立邏輯分析單位與 Chunk 資料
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

        # 取出所有 Chunk 文字
        texts = [record['text'] for record in records]

        # Batch Inference
        predictions = self.model.predict_batch(texts, batch_size=batch_size)

        # 合併情緒座標
        for record, prediction in zip(records, predictions, strict=True):
            record.update(prediction)

        # 情緒聚合
        aggregation = hierarchical_pooling(records)

        # 全文情緒處理
        self._process_emotion(aggregation['article'])

        # 段落情緒處理
        for paragraph in aggregation['paragraphs']:
            self._process_emotion(paragraph)

        paragraphs = aggregation['paragraphs']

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
            'chunks': records
        }
