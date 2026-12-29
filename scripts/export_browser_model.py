import argparse
import gzip
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory

from inference.checkpoint import MODEL_NAME, MODEL_REVISION


def export_model(output, checkpoint=MODEL_NAME, revision=MODEL_REVISION):
    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    class Classifier(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.model = AutoModelForSequenceClassification.from_pretrained(
                checkpoint, revision=revision, attn_implementation='eager'
            ).eval()

        def forward(self, input_ids, attention_mask, token_type_ids):
            return self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids).logits

    torch.set_num_threads(2)
    input_names = ['input_ids', 'attention_mask', 'token_type_ids']
    tokenizer = AutoTokenizer.from_pretrained(checkpoint, revision=revision)
    sample = tokenizer('日記。', return_tensors='pt')
    with TemporaryDirectory() as temporary:
        unquantized = Path(temporary) / 'model.onnx'
        torch.onnx.export(
            Classifier(),
            tuple(sample[name] for name in input_names),
            str(unquantized),
            dynamo=False,
            opset_version=17,
            external_data=False,
            input_names=input_names,
            output_names=['logits'],
            dynamic_axes={**{name: {0: 'batch', 1: 'tokens'} for name in input_names}, 'logits': {0: 'batch'}},
        )
        quantize_dynamic(
            unquantized,
            output,
            op_types_to_quantize=['MatMul', 'Gather'],
            weight_type=QuantType.QInt8,
            per_channel=True,
            extra_options={'MatMulConstBOnly': True},
        )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Export MacBERT VAD for browser-side ONNX inference')
    parser.add_argument('output', type=Path)
    parser.add_argument('--checkpoint', default=MODEL_NAME)
    parser.add_argument('--revision')
    parser.add_argument('--gzip', action='store_true', help='Also write a reproducible .onnx.gz asset')
    args = parser.parse_args()
    revision = args.revision or (MODEL_REVISION if args.checkpoint == MODEL_NAME else None)
    export_model(args.output, args.checkpoint, revision)
    if args.gzip:
        compressed = args.output.with_suffix(args.output.suffix + '.gz')
        with (
            args.output.open('rb') as source,
            compressed.open('wb') as stream,
            gzip.GzipFile(filename='', mode='wb', fileobj=stream, mtime=0) as target,
        ):
            shutil.copyfileobj(source, target)
