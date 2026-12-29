import argparse
import json
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from time import time
from urllib.parse import urlsplit

from inference.calibration import calibrate
from inference.checkpoint import MODEL_NAME, MODEL_REVISION
from inference.mood_meter import classify_mood


FRONTEND = Path(__file__).resolve().parents[1] / 'frontend'
ANALYSIS_PATH = '/api/v1/analysis'
TAXONOMY_VERSION = 'mood-meter-1'
MODEL_GENERATION = 2
TITLE_WEIGHT = 0.15
FIREBASE_PROJECT = 'diary-chuen666666'
MAX_BODY_BYTES = 32_768
MAX_DIARY_LENGTH = 5_000
MAX_TITLE_LENGTH = 80


def summarize_analysis(analyzer, body, title=''):
    article = analyzer.analyze(body, article_id='request')['aggregation']['article']
    mood = article['mood']
    if title.strip():
        try:
            title_scores = analyzer.analyze(title, article_id='title')['aggregation']['article']
        except ValueError:
            title_scores = None
        if title_scores:
            valence, arousal = (
                article[axis] * (1 - TITLE_WEIGHT) + title_scores[axis] * TITLE_WEIGHT
                for axis in ('valence', 'arousal')
            )
            mood = classify_mood(**calibrate(valence, arousal))
    emotion_id = 'neutral' if mood['row'] is None else f'vad-{mood["row"]}-{mood["column"]}'
    return {
        'emotion_id': emotion_id,
        'emotion_name': mood['emotion'],
        'model_version': f'{MODEL_NAME}@{MODEL_REVISION}',
        'model_generation': MODEL_GENERATION,
        'taxonomy_version': TAXONOMY_VERSION,
    }


def verify_token(token):
    from google.auth.exceptions import GoogleAuthError, TransportError
    from google.auth.transport.requests import Request
    from google.oauth2.id_token import verify_firebase_token

    try:
        claims = verify_firebase_token(token, partial(Request(), timeout=8), audience=FIREBASE_PROJECT)
    except TransportError as error:
        raise ConnectionError from error
    except GoogleAuthError as error:
        raise ValueError('Invalid Firebase token') from error
    subject = claims.get('sub')
    auth_time = claims.get('auth_time')
    if (
        claims.get('iss') != f'https://securetoken.google.com/{FIREBASE_PROJECT}'
        or not isinstance(subject, str)
        or not 1 <= len(subject) <= 128
        or type(auth_time) is not int
        or not 0 < auth_time <= time()
    ):
        raise ValueError('Invalid Firebase claims')


class AnalysisHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, analyzer, analysis_lock, **kwargs):
        self.analyzer = analyzer
        self.analysis_lock = analysis_lock
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def do_GET(self):
        if urlsplit(self.path).path == '/inference-config.js':
            content = (
                b'export const modelAnalysisEnabled = true; export const browserAnalysisEnabled = false; '
                b'export const persistentDiaryEnabled = false;\n'
            )
            self.send_content(HTTPStatus.OK, content, 'text/javascript; charset=utf-8')
        else:
            super().do_GET()

    def do_POST(self):
        if urlsplit(self.path).path != ANALYSIS_PATH:
            return self.send_json(HTTPStatus.NOT_FOUND, {'code': 'not_found'})

        scheme, _, token = self.headers.get('Authorization', '').partition(' ')
        if scheme.lower() != 'bearer' or not token or len(token) > 8192:
            return self.send_json(HTTPStatus.UNAUTHORIZED, {'code': 'sign_in_required'})
        try:
            verify_token(token)
        except ValueError:
            return self.send_json(HTTPStatus.UNAUTHORIZED, {'code': 'invalid_token'})
        except ConnectionError:
            return self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {'code': 'auth_unavailable'})

        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length > MAX_BODY_BYTES:
                return self.send_json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, {'code': 'body_too_large'})
            if length <= 0 or self.headers.get_content_type() != 'application/json':
                raise ValueError
            payload = json.loads(self.rfile.read(length).decode('utf-8'))
            body = payload.get('body') if isinstance(payload, dict) else None
            if not isinstance(body, str) or not body.strip() or len(body) > MAX_DIARY_LENGTH:
                raise ValueError
            title = payload.get('title', '')
            if not isinstance(title, str) or len(title) > MAX_TITLE_LENGTH:
                raise ValueError
            body.encode('utf-8')
            title.encode('utf-8')
        except (ValueError, RecursionError, TimeoutError):
            return self.send_json(HTTPStatus.BAD_REQUEST, {'code': 'invalid_diary'})

        try:
            with self.analysis_lock:
                result = summarize_analysis(self.analyzer, body, title)
        except Exception:
            return self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {'code': 'analysis_failed'})
        return self.send_json(HTTPStatus.OK, result)

    def send_json(self, status, payload):
        self.send_content(status, json.dumps(payload, ensure_ascii=False).encode('utf-8'), 'application/json')

    def send_content(self, status, content, content_type):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(content)

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def log_message(self, *_args):
        pass


def main():
    parser = argparse.ArgumentParser(description='Serve the local diary preview with VAD inference')
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()

    from inference.analyzer import DiaryAnalyzer
    from inference.model import VADModel

    analyzer = DiaryAnalyzer(VADModel(MODEL_NAME, revision=MODEL_REVISION))
    handler = partial(AnalysisHandler, analyzer=analyzer, analysis_lock=Lock())
    with ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        print(f'http://localhost:{server.server_port}/', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
