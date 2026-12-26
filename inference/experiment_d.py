from inference.batch_analyzer import run_batch_inference
from preprocessing.dataset import DATA_PATH_V002, DATA_ROOT


OUTPUT_DIR = (
    DATA_ROOT
    / 'scratch'
    / 'vad_v002'
    / 'experiment_d'
)


def main():
    run_batch_inference(
        data_path=DATA_PATH_V002,
        output_dir=OUTPUT_DIR,
        batch_size=64
    )


if __name__ == '__main__':
    main()
