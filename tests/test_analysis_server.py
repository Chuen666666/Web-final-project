import json
from functools import partial
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from threading import Lock, Thread
from unittest.mock import Mock, patch

from backend.analysis_server import AnalysisHandler, summarize_analysis
from inference.emotion_classifier import EMOTION_IDS


def prediction(happy, annoyed):
    scores = dict.fromkeys(EMOTION_IDS, 0.0)
    scores.update(開心=happy, 煩躁=annoyed, 焦慮=1 - happy - annoyed)
    winner = max(scores, key=scores.get)
    return {
        'emotion_id': EMOTION_IDS[winner],
        'emotion_name': winner,
        'emotion_scores': scores,
        'model_version': 'synthetic:context-v2',
        'taxonomy_version': 'mood-meter-1',
    }


def test_analysis_endpoint_requires_authentication_and_returns_summary_scores():
    model = Mock()
    model.predict_emotion.return_value = prediction(0, 0)
    handler = partial(AnalysisHandler, model=model, analysis_lock=Lock())
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        connection = HTTPConnection('127.0.0.1', server.server_port, timeout=3)

        def request(body, token=None):
            headers = {'Content-Type': 'application/json'}
            if token is not None:
                headers['Authorization'] = f'Bearer {token}'
            connection.request('POST', '/api/v1/analysis', body, headers)
            response = connection.getresponse()
            return response.status, response.getheader('Cache-Control'), json.loads(response.read())

        try:
            with patch('backend.analysis_server.verify_token') as verify:
                assert request('{}')[0] == 401
                verify.assert_not_called()
                verify.side_effect = ValueError
                assert request('{}', 'invalid')[0] == 401
                verify.side_effect = None
                assert request('{"body":" "}', 'test-token')[0] == 400
                model.predict_emotion.assert_not_called()
                status, cache_control, payload = request('{"body":"synthetic test text"}', 'test-token')
                assert status == 200
                assert cache_control == 'no-store'
                assert payload['emotion_id'] == 'vad-0-1'
                assert payload['emotion_name'] == '焦慮'
                assert payload['taxonomy_version'] == 'mood-meter-1'
                assert set(payload) == {
                    'emotion_id',
                    'emotion_name',
                    'model_version',
                    'taxonomy_version',
                    'model_generation',
                    'emotion_scores',
                }
                assert len(payload['emotion_scores']) == 17
                assert sum(payload['emotion_scores']) == 1
                assert payload['model_generation'] == 3
                assert payload['model_version'] == 'synthetic:context-v2'
                model.predict_emotion.assert_called_once_with('synthetic test text')
        finally:
            connection.close()
            server.shutdown()
            thread.join()


def test_title_has_fifteen_percent_weight():
    model = Mock()
    title = prediction(0, 1)
    model.predict_emotion.side_effect = [prediction(0.58, 0.42), title, prediction(0.59, 0.41), title]
    assert summarize_analysis(model, '期待活動。', '一點煩躁')['emotion_name'] == '煩躁'
    assert summarize_analysis(model, '期待活動。', '一點煩躁')['emotion_name'] == '開心'


def test_empty_or_untokenizable_title_uses_body_scores():
    model = Mock()
    body = prediction(0.55, 0.45)
    model.predict_emotion.side_effect = [body, body, ValueError('No tokens')]
    assert summarize_analysis(model, '期待活動。', '  ')['emotion_id'] == 'vad-1-3'
    assert summarize_analysis(model, '期待活動。', '\u200b')['emotion_id'] == 'vad-1-3'
    assert model.predict_emotion.call_count == 3
