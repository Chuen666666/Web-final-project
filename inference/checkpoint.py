import argparse
from pathlib import Path


MODEL_DIR = Path(__file__).resolve().parents[1] / 'data' / 'v002-va-5e-6'
DEFAULT_MODEL = 'finetuned'


def parse_model(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument(
        '--model', choices=('finetuned',), default=DEFAULT_MODEL, help='MacBERT V2 (default: %(default)s).'
    )
    return parser.parse_args(argv).model


def load_model(name=DEFAULT_MODEL):
    if name != DEFAULT_MODEL:
        raise ValueError(f'Unknown model: {name}')
    from inference.model import EmotionModel

    return EmotionModel.from_finetuned()


def load_tokenizer(name=DEFAULT_MODEL):
    if name != DEFAULT_MODEL:
        raise ValueError(f'Unknown model: {name}')
    from transformers import AutoTokenizer

    from inference.model_release import ensure_model

    return AutoTokenizer.from_pretrained(ensure_model(MODEL_DIR), local_files_only=True)
