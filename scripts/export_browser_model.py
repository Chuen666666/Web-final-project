import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from backend.analysis_server import MODEL_NAME, MODEL_REVISION


def export_model(output):
    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoModelForSequenceClassification

    class Classifier(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.model = AutoModelForSequenceClassification.from_pretrained(
                MODEL_NAME, revision=MODEL_REVISION, attn_implementation='eager'
            ).eval()

        def forward(self, input_ids, attention_mask, token_type_ids):
            return self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids).logits

    torch.set_num_threads(2)
    input_names = ['input_ids', 'attention_mask', 'token_type_ids']
    with TemporaryDirectory() as temporary:
        unquantized = Path(temporary) / 'model.onnx'
        torch.onnx.export(
            Classifier(),
            (
                torch.tensor([[101, 2769, 102]]),
                torch.ones((1, 3), dtype=torch.int64),
                torch.zeros((1, 3), dtype=torch.int64),
            ),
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
    parser = argparse.ArgumentParser(description='Export the pinned MacBERT model for browser-side ONNX inference')
    parser.add_argument('output', type=Path)
    export_model(parser.parse_args().output)
