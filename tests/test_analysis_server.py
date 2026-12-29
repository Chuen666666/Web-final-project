import json
from functools import partial
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from threading import Lock, Thread
from unittest.mock import Mock, patch

from backend.analysis_server import AnalysisHandler, summarize_analysis


def test_analysis_endpoint_requires_authentication_and_returns_only_summary():
    analyzer = Mock()
    analyzer.analyze.return_value = {
        'text': 'synthetic test text',
        'aggregation': {'article': {'mood': {'emotion': '焦慮', 'row': 0, 'column': 1}}},
    }
    handler = partial(AnalysisHandler, analyzer=analyzer, analysis_lock=Lock())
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
                analyzer.analyze.assert_not_called()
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
                }
                assert payload['model_generation'] == 2
                analyzer.analyze.assert_called_once_with('synthetic test text', article_id='request')
        finally:
            connection.close()
            server.shutdown()
            thread.join()


def test_title_only_contributes_a_small_part_of_the_diary_score():
    def result(valence, arousal, label):
        return {'aggregation': {'article': {'valence': valence, 'arousal': arousal, 'mood': label}}}

    body = result(3.9, 3.35, {'emotion': '開心', 'row': 1, 'column': 3})
    title = result(1.0, 3.35, {'emotion': '煩躁', 'row': 1, 'column': 0})
    analyzer = Mock()
    analyzer.analyze.side_effect = [body, title, body]
    assert summarize_analysis(analyzer, '期待的活動終於成行。', '一點煩躁')['emotion_id'] == 'vad-1-2'
    assert summarize_analysis(analyzer, '期待的活動終於成行。', '')['emotion_id'] == 'vad-1-3'
