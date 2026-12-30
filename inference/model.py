import hashlib
from pathlib import Path

import numpy as np
import torch
from transformers import AutoTokenizer, BertModel

from inference.checkpoint import MODEL_DIR
from inference.emotion_classifier import EMOTION_IDS, TAXONOMY_VERSION, classify_context
from inference.model_release import CONTEXT_HEAD, ensure_model
from preprocessing.chunker import chunk_article


def _digest(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


class MacBertEncoder(BertModel):
    # The shared checkpoint includes a separate regression head used by research experiments.
    _keys_to_ignore_on_load_unexpected = (r'^classifier\.(weight|bias)$',)


class EmotionModel:
    @classmethod
    def from_finetuned(cls, directory=None):
        """Load the pinned release or an explicitly supplied local V2 directory."""
        directory = ensure_model(MODEL_DIR) if directory is None else Path(directory).resolve()
        if not (directory / CONTEXT_HEAD).is_file():
            raise FileNotFoundError(f'Missing V2 classification head: {directory / CONTEXT_HEAD}')
        tokenizer = AutoTokenizer.from_pretrained(directory, local_files_only=True)
        encoder = MacBertEncoder.from_pretrained(directory, local_files_only=True, use_kernels=False)
        device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        return cls(directory, encoder.to(device), tokenizer)

    def __init__(self, directory, encoder, tokenizer, max_length=256):
        self.encoder = encoder.eval()
        self.device = encoder.device
        self.tokenizer = tokenizer
        self.max_length = max_length
        context = directory / CONTEXT_HEAD
        checkpoint = _digest(directory / 'model.safetensors')
        with np.load(context, allow_pickle=False) as profile:
            if (
                profile['checkpoint'].item() != checkpoint
                or profile['tokenizer'].item() != _digest(directory / 'tokenizer.json')
                or not np.array_equal(profile['labels'], tuple(EMOTION_IDS.values()))
            ):
                raise ValueError('Context head and checkpoint do not match')
            layers = tuple(profile['layers'].tolist())
            center, weights = profile['center'], profile['weights']
        config = encoder.config
        if (
            not layers
            or any(type(i) is not int or not 1 <= i <= config.num_hidden_layers for i in layers)
            or center.shape != (len(layers), config.hidden_size)
            or weights.shape != (center.size, len(EMOTION_IDS))
            or not np.isfinite(center).all()
            or not np.isfinite(weights).all()
        ):
            raise ValueError('Invalid context head')
        self.layers = layers
        self.center = center
        self.context_weights = weights
        self.model_version = f'v002-va-5e-6:{checkpoint[:12]}:context-v2:{_digest(context)[:12]}'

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
            states = self.encoder(**encoded, output_hidden_states=True).hidden_states
            vectors.append(torch.stack([(states[i] * mask).sum(dim=1) for i in self.layers], dim=1))
        if token_count == 0:
            raise ValueError('Diary has no valid tokens')
        pooled = torch.cat(vectors).sum(dim=0) / token_count
        return pooled.cpu().numpy()

    def predict_emotion(self, text: str) -> dict:
        """Classify a complete text with the 17-class V2 head."""
        if not isinstance(text, str) or not text.strip():
            raise ValueError('Expected non-empty diary text')
        mood = classify_context(self._semantic_vector(text), self.center, self.context_weights)
        return {**mood, 'model_version': self.model_version, 'taxonomy_version': TAXONOMY_VERSION}
