import argparse
import gzip
import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic

from inference.emotion_classifier import EMOTION_IDS
from inference.model import EmotionModel
from inference.model_release import BASE_FILES


class ContextEncoder(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.encoder = model.encoder
        self.layers = model.layers
        self.encoder.encoder.layer = self.encoder.encoder.layer[: max(self.layers)]

    def forward(self, input_ids, attention_mask, content_mask):
        states = self.encoder(input_ids, attention_mask=attention_mask, output_hidden_states=True).hidden_states
        mask = content_mask.unsqueeze(-1)
        return torch.stack([(states[layer] * mask).sum(dim=1) for layer in self.layers], dim=1)


def export_browser_model(output):
    from inference.checkpoint import MODEL_DIR

    torch.set_num_threads(2)
    model = EmotionModel.from_finetuned()
    model.encoder.to('cpu').set_attn_implementation('eager')
    encoder = ContextEncoder(model).eval()
    input_names = ['input_ids', 'attention_mask', 'content_mask']
    inputs = model.tokenizer(['日記。', '今天很開心。'], padding=True, return_tensors='pt', return_special_tokens_mask=True)
    mask = inputs.attention_mask * (1 - inputs.special_tokens_mask)

    output.mkdir(parents=True, exist_ok=True)
    weights = output / 'macbert-context-v2-q8.onnx'
    with TemporaryDirectory(dir=output) as temporary:
        original = Path(temporary) / 'encoder.onnx'
        torch.onnx.export(
            encoder,
            (inputs.input_ids, inputs.attention_mask, mask),
            str(original),
            dynamo=False,
            opset_version=17,
            external_data=False,
            input_names=input_names,
            output_names=['pooled_sums'],
            dynamic_axes={**{name: {0: 'batch', 1: 'tokens'} for name in input_names}, 'pooled_sums': {0: 'batch'}},
        )
        quantize_dynamic(
            original,
            weights,
            op_types_to_quantize=['MatMul', 'Gather'],
            weight_type=QuantType.QInt8,
            per_channel=True,
            extra_options={'MatMulConstBOnly': True},
        )
    with (
        weights.open('rb') as source,
        weights.with_suffix('.onnx.gz').open('wb') as stream,
        gzip.GzipFile(filename='', mode='wb', fileobj=stream, mtime=0) as compressed,
    ):
        shutil.copyfileobj(source, compressed)

    profile = {
        'labels': list(EMOTION_IDS.values()),
        'center': model.center.tolist(),
        'weights': model.context_weights.ravel().tolist(),
    }
    (output / 'mood-context-v2.json').write_text(json.dumps(profile, separators=(',', ':')), encoding='utf-8')
    for name in BASE_FILES:
        if name.startswith('tokenizer'):
            shutil.copyfile(MODEL_DIR / name, output / name)
    print(model.model_version)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Export the pinned MacBERT V2 for browser inference')
    parser.add_argument('output', type=Path)
    export_browser_model(parser.parse_args().output)
