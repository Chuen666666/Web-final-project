import argparse
import hashlib
import json
import math
from pathlib import Path

from inference.checkpoint import MODEL_NAME, MODEL_REVISION
from preprocessing.chunker import normalize_text


AXES = ('valence', 'arousal', 'dominance')


def read_examples(path):
    examples = []
    with path.open(encoding='utf-8-sig') as stream:
        for line_number, line in enumerate(stream, 1):
            if not line.strip():
                continue
            try:
                item = json.loads(line)
                text = normalize_text(item['text'])
                scores = tuple(item[axis] for axis in AXES)
                group = item.get('group_key')
                if not text or any(type(value) not in (int, float) or not math.isfinite(value) for value in scores):
                    raise ValueError
                if group is not None and (not isinstance(group, str) or not group.strip()):
                    raise ValueError
            except (AttributeError, KeyError, OverflowError, TypeError, ValueError):
                raise ValueError(
                    f'{path.name}:{line_number}: expected text, three finite VAD scores and optional group_key'
                ) from None
            examples.append((text, scores, group))
    if not examples:
        raise ValueError(f'{path.name}: no labeled examples')
    return examples


def check_splits(train, validation):
    train_text = {text for text, _, _ in train}
    train_groups = {group for _, _, group in train if group}
    if any(text in train_text or group in train_groups for text, _, group in validation):
        raise ValueError('Training and validation sets overlap by text or group_key')


def finetune(args):
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer, set_seed

    training = read_examples(args.train)
    validation = read_examples(args.validation)
    check_splits(training, validation)
    set_seed(args.seed)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    revision = args.revision or (MODEL_REVISION if args.checkpoint == MODEL_NAME else None)
    tokenizer = AutoTokenizer.from_pretrained(args.checkpoint, revision=revision)
    model = AutoModelForSequenceClassification.from_pretrained(args.checkpoint, revision=revision).to(device)
    if model.config.num_labels != len(AXES):
        raise ValueError('The fine-tuning checkpoint must have three VAD outputs')

    def batch_inputs(batch):
        texts, scores, _ = zip(*batch, strict=True)
        tokens = tokenizer(list(texts), padding=True, truncation=True, max_length=256, return_tensors='pt')
        targets = torch.tensor(scores, dtype=torch.float32, device=device)
        return model(**tokens.to(device)).logits, targets

    train_batches = torch.utils.data.DataLoader(training, batch_size=args.batch_size, shuffle=True, collate_fn=list)
    validation_batches = torch.utils.data.DataLoader(validation, batch_size=args.batch_size, collate_fn=list)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)
    args.output.mkdir(parents=True, exist_ok=False)
    epochs = []
    best = math.inf
    for epoch in range(1, args.epochs + 1):
        model.train()
        for batch in train_batches:
            optimizer.zero_grad(set_to_none=True)
            predictions, targets = batch_inputs(batch)
            loss = torch.nn.functional.huber_loss(predictions, targets)
            loss.backward()
            optimizer.step()
        model.eval()
        error = torch.zeros(len(AXES), device=device)
        with torch.inference_mode():
            for batch in validation_batches:
                predictions, targets = batch_inputs(batch)
                error += (predictions - targets).abs().sum(dim=0)
        mae = (error / len(validation)).tolist()
        mean_mae = sum(mae) / len(AXES)
        if not math.isfinite(mean_mae):
            raise ValueError('Validation error is not finite')
        metrics = {'epoch': epoch, 'mean_mae': mean_mae, 'mae_by_axis': dict(zip(AXES, mae, strict=True))}
        print(json.dumps(metrics), flush=True)
        epochs.append(metrics)
        if mean_mae < best:
            best = mean_mae
            model.save_pretrained(args.output)
            tokenizer.save_pretrained(args.output)

    inputs = {
        'train': {'count': len(training), 'sha256': file_digest(args.train)},
        'validation': {'count': len(validation), 'sha256': file_digest(args.validation)},
    }
    report = {
        'checkpoint': args.checkpoint,
        'revision': revision,
        'dataset_ref': args.dataset_ref,
        'inputs': inputs,
        'seed': args.seed,
        'batch_size': args.batch_size,
        'learning_rate': args.learning_rate,
        'max_length': 256,
        'epochs': epochs,
        'best_epoch': min(epochs, key=lambda item: item['mean_mae'])['epoch'],
    }
    (args.output / 'training-report.json').write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8'
    )


def file_digest(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description='Fine-tune a VAD checkpoint from labeled JSONL splits')
    parser.add_argument('--train', required=True, type=Path)
    parser.add_argument('--validation', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument(
        '--dataset-ref', required=True, help='Dataset version and Git commit or an equivalent immutable reference'
    )
    parser.add_argument('--checkpoint', default=MODEL_NAME)
    parser.add_argument('--revision')
    parser.add_argument('--epochs', type=int, default=3)
    parser.add_argument('--batch-size', type=int, default=8)
    parser.add_argument('--learning-rate', type=float, default=1e-5)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()
    if args.epochs < 1 or args.batch_size < 1 or not 0 < args.learning_rate < math.inf:
        parser.error('Use positive epochs, batch size and learning rate')
    if args.output.exists():
        parser.error('Choose a new output directory')
    try:
        finetune(args)
    except ValueError as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
