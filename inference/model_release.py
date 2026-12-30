"""Install the pinned public model release on first use."""

import filecmp
import hashlib
import os
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import requests


REPO = 'Chuen666666/Web-final-project'
TAG = 'vad-v002-5e-6-context-v2'
ASSET = 'v002-va-5e-6-context-v2-ea8a7c0eff0f.zip'
SHA256 = 'b14e20f26efce7a88b084ac60db3b2d1ea75061cbfc1c3798501b5be2842293c'
SIZE = 381366247
DOWNLOAD_URL = f'https://github.com/{REPO}/releases/download/{TAG}/{ASSET}'
CONTEXT_HEAD = 'mood-context-v2.npz'
LEGACY_FILES = (
    'config.json',
    'model.safetensors',
    'tokenizer.json',
    'tokenizer_config.json',
    'mood-thresholds-polarity-v2.json',
    'mood-semantic-b.npz',
)
FILES = (*LEGACY_FILES, CONTEXT_HEAD)


def _download(path):
    try:
        with requests.Session() as session:
            # Public assets need no credentials, including those in a local .netrc.
            session.trust_env = False
            with session.get(DOWNLOAD_URL, stream=True, timeout=(10, 90)) as response:
                if response.status_code != 200:
                    raise RuntimeError(
                        f'Model download failed (HTTP {response.status_code}). '
                        f'Check that {REPO} has published {TAG} with the asset {ASSET}.'
                    )
                with path.open('xb') as stream:
                    for chunk in response.iter_content(1024 * 1024):
                        if stream.tell() + len(chunk) > SIZE:
                            raise RuntimeError('Model download exceeds expected size')
                        stream.write(chunk)
    except requests.RequestException:
        raise RuntimeError(f'Could not download {TAG} from GitHub. Check your connection and retry.') from None


def _verify(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    if path.stat().st_size != SIZE or digest.hexdigest() != SHA256:
        raise RuntimeError(f'Model SHA-256 or size mismatch for {ASSET}. Installation cancelled.')


def _complete(directory):
    return all((directory / name).is_file() for name in FILES)


def ensure_model(directory: Path) -> Path:
    if _complete(directory):
        return directory
    upgrade = (
        directory.is_dir()
        and not directory.is_symlink()
        and not (directory / CONTEXT_HEAD).exists()
        and all((directory / name).is_file() for name in LEGACY_FILES)
    )
    if (
        not upgrade
        and directory.exists()
        and (not directory.is_dir() or directory.is_symlink() or any(directory.iterdir()))
    ):
        raise RuntimeError(f'Incomplete model at {directory}. Move it aside before retrying. No files were replaced.')
    local = directory.parent / ASSET
    if not local.is_file() and os.getenv('HF_HUB_OFFLINE', '').lower() in ('1', 'true', 'yes', 'on'):
        raise RuntimeError(f'Model missing at {directory}. Unset HF_HUB_OFFLINE for the first download.')
    directory.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.vad-', dir=directory.parent) as work:
        archive = local
        if not local.is_file():
            archive = Path(work) / ASSET
            print(f'Downloading {TAG} from public GitHub release ({SIZE / 1e6:.0f} MB)...', file=sys.stderr)
            _download(archive)
        _verify(archive)
        staged = Path(work) / 'model'
        staged.mkdir()
        with ZipFile(archive) as bundle:
            if len(bundle.namelist()) != len(FILES) or set(bundle.namelist()) != {
                f'v002-va-5e-6/{name}' for name in FILES
            }:
                raise RuntimeError('Unexpected files in model archive')
            for name in FILES:
                with bundle.open(f'v002-va-5e-6/{name}') as source, (staged / name).open('xb') as target:
                    shutil.copyfileobj(source, target)
        if upgrade:
            if not all(filecmp.cmp(directory / name, staged / name, shallow=False) for name in LEGACY_FILES):
                raise RuntimeError(f'Legacy files differ at {directory}. Move them aside before retrying.')
            # Publish only the verified new file, without replacing a concurrent installation.
            try:
                source, target = staged / CONTEXT_HEAD, directory / CONTEXT_HEAD
                if os.name == 'nt':
                    source.rename(target)
                else:
                    os.link(source, target)
            except FileExistsError:
                if not filecmp.cmp(directory / CONTEXT_HEAD, staged / CONTEXT_HEAD, shallow=False):
                    raise
            return directory
        try:
            if directory.is_dir() and not any(directory.iterdir()):
                directory.rmdir()
            staged.rename(directory)
        except OSError:
            if not _complete(directory):
                raise
    return directory
