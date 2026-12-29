import argparse
from pathlib import Path


MODEL_NAME = 'Pectics/vad-macbert'
MODEL_REVISION = 'c795015de67012674fdadf8ef219bbd679e95b37'
MODEL_DIR = Path(__file__).resolve().parents[1] / 'data' / 'v002-va-5e-6'
DEFAULT_MODEL = 'finetuned'


def parse_model(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument(
        '--model',
        choices=('base', 'finetuned'),
        default=DEFAULT_MODEL,
        help='Pinned public MacBERT or local v002 5e-6 with Mood Meter profiles (default: %(default)s).',
    )
    return parser.parse_args(argv).model


def load_model(name=DEFAULT_MODEL):
    from inference.model import VADModel

    if name == 'base':
        return VADModel(MODEL_NAME, revision=MODEL_REVISION)
    if name == 'finetuned':
        return VADModel.from_finetuned()
    raise ValueError(f'Unknown model: {name}')


def load_tokenizer(name=DEFAULT_MODEL):
    from transformers import AutoTokenizer

    if name == 'base':
        return AutoTokenizer.from_pretrained(MODEL_NAME, revision=MODEL_REVISION)
    if name == 'finetuned':
        from inference.model_release import ensure_model

        return AutoTokenizer.from_pretrained(str(ensure_model(MODEL_DIR)), local_files_only=True)
    raise ValueError(f'Unknown model: {name}')
