import hashlib
import io
from zipfile import ZipFile

import pytest
import requests

from inference import model_release as release


@pytest.fixture
def archive(monkeypatch):
    monkeypatch.delenv('HF_HUB_OFFLINE', raising=False)
    monkeypatch.delenv('GH_TOKEN', raising=False)
    monkeypatch.delenv('GITHUB_TOKEN', raising=False)
    buffer = io.BytesIO()
    with ZipFile(buffer, 'w') as bundle:
        for name in release.FILES:
            bundle.writestr(f'v002-va-5e-6/{name}', name)
    data = buffer.getvalue()
    monkeypatch.setattr(release, 'SIZE', len(data))
    monkeypatch.setattr(release, 'SHA256', hashlib.sha256(data).hexdigest())
    return data


def response(content, status=200):
    result = requests.Response()
    result.status_code = status
    result._content = content
    result._content_consumed = True
    return result


def test_first_download_and_offline_reuse(tmp_path, monkeypatch, archive):
    calls = []
    expected = (
        'https://github.com/Chuen666666/Web-final-project/releases/download/'
        'vad-v002-5e-6-context-v2-r2/v002-va-5e-6-context-v2-ea8a7c0eff0f-r2.zip'
    )
    redirect = 'https://release-assets.githubusercontent.com/mock-model.zip'

    def send(_adapter, request, **options):
        assert 'Authorization' not in request.headers
        assert options['stream']
        calls.append(request.url)
        if request.url == expected:
            result = response(b'', 302)
            result.headers['Location'] = redirect
        else:
            assert request.url == redirect
            result = response(archive)
        result.url = request.url
        result.request = request
        return result

    monkeypatch.setattr(requests.adapters.HTTPAdapter, 'send', send)
    directory = tmp_path / 'model'
    assert release.ensure_model(directory) == directory
    assert {entry.name for entry in directory.iterdir()} == set(release.FILES)
    for name in release.FILES:
        assert (directory / name).read_text() == name
    monkeypatch.setenv('HF_HUB_OFFLINE', '1')
    assert release.ensure_model(directory) == directory
    assert calls == [expected, redirect]
    assert list(tmp_path.iterdir()) == [directory]


def test_offline_install_and_bad_hash(tmp_path, monkeypatch, archive):
    monkeypatch.setenv('HF_HUB_OFFLINE', '1')
    directory = tmp_path / 'model'
    with pytest.raises(RuntimeError, match='HF_HUB_OFFLINE'):
        release.ensure_model(directory)
    local = tmp_path / release.ASSET
    local.write_bytes(archive[::-1])
    with pytest.raises(RuntimeError, match='SHA-256'):
        release.ensure_model(directory)
    assert list(tmp_path.iterdir()) == [local]
    local.write_bytes(archive)
    assert release.ensure_model(directory) == directory
    assert local.read_bytes() == archive


def test_preserves_partial_directory(tmp_path):
    existing = tmp_path / 'model.safetensors'
    existing.write_bytes(b'local')
    with pytest.raises(RuntimeError, match='Incomplete model'):
        release.ensure_model(tmp_path)
    assert existing.read_bytes() == b'local'


@pytest.mark.parametrize('status', [401, 403, 404])
def test_unavailable_public_release(tmp_path, monkeypatch, status):
    monkeypatch.delenv('HF_HUB_OFFLINE', raising=False)
    monkeypatch.setattr(requests.Session, 'get', lambda *_args, **_kwargs: response(b'', status))
    with pytest.raises(RuntimeError, match=str(status)) as error:
        release.ensure_model(tmp_path / 'model')
    assert release.ASSET in str(error.value)
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize('change', ['short', 'long', 'corrupt'])
def test_invalid_download_leaves_no_cache(tmp_path, monkeypatch, archive, change):
    payload = {'short': archive[:-1], 'long': archive + b'x', 'corrupt': archive[::-1]}[change]
    monkeypatch.setattr(requests.Session, 'get', lambda *_args, **_kwargs: response(payload))
    with pytest.raises(RuntimeError, match='size'):
        release.ensure_model(tmp_path / 'model')
    assert not list(tmp_path.iterdir())


def test_interrupted_stream_is_removed(tmp_path, monkeypatch, archive):
    def interrupted(_size):
        yield archive[:10]
        raise requests.ConnectionError('connection interrupted')

    result = response(b'')
    monkeypatch.setattr(result, 'iter_content', interrupted)
    monkeypatch.setattr(requests.Session, 'get', lambda *_args, **_kwargs: result)
    with pytest.raises(RuntimeError, match='Could not download'):
        release.ensure_model(tmp_path / 'model')
    assert not list(tmp_path.iterdir())


def test_six_file_cache_gets_context_head(tmp_path, monkeypatch, archive):
    directory = tmp_path / 'model'
    directory.mkdir()
    for name in release.BASE_FILES:
        (directory / name).write_bytes(name.encode())
    for name in ('mood-semantic-b.npz', 'mood-thresholds-polarity-v2.json'):
        (directory / name).write_bytes(b'legacy')
    (directory / 'training-report.json').write_bytes(b'local')
    previous = {p: p.stat().st_mtime_ns for p in directory.iterdir()}
    calls = []

    def get(_session, url, **_options):
        calls.append(url)
        return response(archive)

    monkeypatch.setattr(requests.Session, 'get', get)
    assert release.ensure_model(directory) == directory
    assert (directory / 'mood-context-v2.npz').read_bytes() == b'mood-context-v2.npz'
    assert {p: p.stat().st_mtime_ns for p in previous} == previous
    assert release.ensure_model(directory) == directory
    assert calls == [release.DOWNLOAD_URL]


def test_upgrade_preserves_custom_weights(tmp_path, archive):
    directory = tmp_path / 'model'
    directory.mkdir()
    for name in release.BASE_FILES:
        (directory / name).write_bytes(name.encode())
    (directory / 'model.safetensors').write_bytes(b'custom')
    (tmp_path / release.ASSET).write_bytes(archive)
    with pytest.raises(RuntimeError, match='Legacy files differ'):
        release.ensure_model(directory)
    assert (directory / 'model.safetensors').read_bytes() == b'custom'
    assert not (directory / release.CONTEXT_HEAD).exists()


def test_release_requires_context_head(tmp_path, monkeypatch, archive):
    buffer = io.BytesIO()
    with ZipFile(buffer, 'w') as bundle:
        for name in release.BASE_FILES:
            bundle.writestr(f'v002-va-5e-6/{name}', name)
    data = buffer.getvalue()
    assert len(data) < len(archive)
    monkeypatch.setattr(release, 'SIZE', len(data))
    monkeypatch.setattr(release, 'SHA256', hashlib.sha256(data).hexdigest())
    (tmp_path / release.ASSET).write_bytes(data)
    with pytest.raises(RuntimeError, match='Unexpected files'):
        release.ensure_model(tmp_path / 'model')
    assert not (tmp_path / 'model').exists()
