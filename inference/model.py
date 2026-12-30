import hashlib
import json
import math
from pathlib import Path

import numpy as np
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from inference.analyzer import DiaryAnalyzer
from inference.calibration import AROUSAL_CENTER, AROUSAL_SCALE, VALENCE_CENTER, VALENCE_SCALE
from inference.checkpoint import MODEL_DIR, MODEL_NAME
from inference.model_release import ensure_model
from inference.mood_meter import KEYWORD_MARGIN, MOOD_MATRIX, classify_context, select_semantic_label
from preprocessing.chunker import chunk_article


LAYERS = (4, 8, 11)
TAXONOMY_VERSION = 'mood-meter-1'


def _digest(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


class VADModel:
    def __init__(self, model_name=MODEL_NAME, max_length=256, *, revision=None):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

        self.max_length = max_length

        self.tokenizer = AutoTokenizer.from_pretrained(model_name, revision=revision)

        self.model = AutoModelForSequenceClassification.from_pretrained(
            model_name, revision=revision, use_kernels=False
        ).to(self.device)

        self.model.eval()
        self.model_version = f'{model_name}@{revision}' if revision else str(model_name)
        self.is_finetuned = False
        self.context_weights = None
        self.layers = LAYERS

    def predict(self, text):
        return self.predict_batch([text])[0]

    @torch.inference_mode()
    def predict_batch(self, texts, batch_size=16):
        results = []

        if batch_size < 1:
            raise ValueError('batch_size must be greater than 0')

        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]

            inputs = self.tokenizer(
                batch, return_tensors='pt', padding=True, truncation=True, max_length=self.max_length
            ).to(self.device)

            outputs = self.model(**inputs)

            for v, a, d in outputs.logits.cpu().tolist():
                results.append({'valence': v, 'arousal': a, 'dominance': d})

        return results

    @classmethod
    def from_finetuned(cls, directory=None):
        """Install the default team release on demand. Explicit directories stay local."""
        directory = ensure_model(MODEL_DIR) if directory is None else Path(directory).resolve()
        context = directory / 'mood-context-v2.npz'
        if context.is_file():
            return cls._from_context(directory, context)
        gate_path = directory / 'mood-thresholds-polarity-v2.json'
        semantic_path = directory / 'mood-semantic-b.npz'
        gate = json.loads(gate_path.read_text(encoding='utf-8'))
        weights = _digest(directory / 'model.safetensors')
        if gate['model'] != {
            'weights_sha256': weights,
            'tokenizer_sha256': _digest(directory / 'tokenizer.json'),
            'transform': [VALENCE_CENTER, VALENCE_SCALE, AROUSAL_CENTER, AROUSAL_SCALE],
        }:
            raise ValueError('Checkpoint or calibration differs from the polarity profile')
        with np.load(semantic_path, allow_pickle=False) as profile:
            if (
                profile['gate'].item() != _digest(gate_path)
                or profile['calibration'].item() != gate['calibration_sha256']
                or not np.array_equal(profile['layers'], LAYERS)
            ):
                raise ValueError('Semantic and polarity profiles do not match')
            center = profile['center']
            means = profile['means']
        instance = cls(str(directory))
        width = instance.model.config.hidden_size
        if center.shape != (len(LAYERS), width) or means.shape != (17, len(LAYERS), width):
            raise ValueError('Semantic profile dimensions do not match the checkpoint')
        instance.is_finetuned = True
        instance.center = center
        instance.means = means
        instance.neutral_center = gate['neutral_center']
        instance.neutral_radius = gate['neutral_radius']
        instance.valence_boundary = gate['valence'][1]
        instance.model_version = (
            f'v002-va-5e-6:{weights[:12]}:semantic-b:{_digest(semantic_path)[:12]}:kw-{KEYWORD_MARGIN}'
        )
        return instance

    @classmethod
    def _from_context(cls, directory, context):
        checkpoint = _digest(directory / 'model.safetensors')
        labels = [f'vad-{i // 4}-{i % 4}' for i in range(16)] + ['neutral']
        with np.load(context, allow_pickle=False) as profile:
            if (
                profile['checkpoint'].item() != checkpoint
                or profile['tokenizer'].item() != _digest(directory / 'tokenizer.json')
                or not np.array_equal(profile['labels'], labels)
            ):
                raise ValueError('Context head and checkpoint do not match')
            layers = tuple(profile['layers'].tolist())
            center, weights = profile['center'], profile['weights']
        instance = cls(str(directory))
        config = instance.model.config
        if (
            not layers
            or any(type(i) is not int or not 1 <= i <= config.num_hidden_layers for i in layers)
            or center.shape != (len(layers), config.hidden_size)
            or weights.shape != (center.size, len(labels))
            or not np.isfinite(center).all()
            or not np.isfinite(weights).all()
        ):
            raise ValueError('Invalid context head')
        instance.layers = layers
        instance.center = center
        instance.context_weights = weights
        instance.model_version = f'v002-va-5e-6:{checkpoint[:12]}:context-v2:{_digest(context)[:12]}'
        instance.is_finetuned = True
        return instance

    @torch.inference_mode()
    def _semantic_vector(self, text):
        parts = chunk_article(text, self.tokenizer, self.max_length)
        vectors = []
        token_count = 0
        for start in range(0, len(parts), 8):
            encoded = self.tokenizer(
                parts[start : start + 8], padding=True, return_tensors='pt', return_special_tokens_mask=True
            ).to(self.device)
            mask = (encoded['attention_mask'] * (1 - encoded.pop('special_tokens_mask'))).unsqueeze(-1)
            token_count += mask.sum()
            states = self.model.base_model(**encoded, output_hidden_states=True).hidden_states
            vectors.append(torch.stack([(states[i] * mask).sum(dim=1) for i in self.layers], dim=1))
        pooled = torch.cat(vectors).sum(dim=0) / token_count.clamp_min(1)
        return pooled.cpu().numpy()

    def classify_finetuned_article(self, text: str, calibrated: dict) -> dict:
        """Apply the local semantic classifier to a diary and its pooled coordinates."""
        if not self.is_finetuned:
            raise ValueError('Load the emotion profiles with VADModel.from_finetuned()')
        if self.context_weights is not None:
            return classify_context(self._semantic_vector(text), self.center, self.context_weights)
        va = (calibrated['valence'], calibrated['arousal'])
        if math.dist(va, self.neutral_center) <= self.neutral_radius:
            return {'emotion': '中性', 'row': None, 'column': None}

        vector = self._semantic_vector(text) - self.center
        vector /= np.maximum(np.linalg.norm(vector, axis=-1, keepdims=True), 1e-8)
        scores = np.einsum('lh,klh->kl', vector, self.means).mean(axis=1)
        label = select_semantic_label(scores, va[0] >= self.valence_boundary, text)
        row, column = divmod(label, 4)
        return {'emotion': MOOD_MATRIX[row][column], 'row': row, 'column': column}

    def predict_emotion(self, text: str) -> dict:
        """Classify one diary, returning only its label and versions."""
        if not isinstance(text, str) or not text.strip():
            raise ValueError('Expected non-empty diary text')
        article = DiaryAnalyzer(self).analyze(text, article_id='local')['aggregation']['article']
        mood = article['mood']
        row, column = mood['row'], mood['column']
        return {
            'emotion_id': 'neutral' if row is None else f'vad-{row}-{column}',
            'emotion_name': mood['emotion'],
            'model_version': self.model_version,
            'taxonomy_version': TAXONOMY_VERSION,
        }
