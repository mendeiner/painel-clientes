"""Offline checks for metric provenance, ranking, partial results and recovery."""
import json
import tempfile
import unittest
from pathlib import Path

from shortlist_memes_worker import collect, validate


class ShortlistTest(unittest.TestCase):
    def brief(self, count=12):
        return {'marca': 'Teste', 'tema': 'cozinha', 'candidatos': [
            {'url': f'https://www.tiktok.com/@teste/video/{1000000000000000000 + i}',
             'ideia': f'Ideia {i}', 'adaptacao': 'Proposta original a revisar.',
             'fonte_descoberta': 'https://example.com/referencia'} for i in range(count)]}

    def test_ranking_and_resume(self):
        with tempfile.TemporaryDirectory() as area:
            folder = Path(area)
            brief = self.brief()
            calls = []
            def fetch(url):
                calls.append(url)
                video_id = url.rsplit('/', 1)[1]
                return {'id': video_id, 'view_count': int(video_id[-2:]), 'like_count': None}
            report = collect(brief, folder, fetch)
            self.assertEqual(len(report['selecionados']), 10)
            self.assertEqual(report['selecionados'][0]['view_count'], 11)
            self.assertIsNone(report['selecionados'][0]['like_count'])
            self.assertTrue(all(x['fonte'] == 'TikTok via yt-dlp' and x['coletado_em'] for x in report['selecionados']))
            self.assertLessEqual(len((folder / 'resultado.txt').read_text(encoding='utf-8')), 2000)
            collect(brief, folder, fetch)
            self.assertEqual(len(calls), 12, 'retomada deve reutilizar as métricas salvas')

    def test_missing_metrics_wrong_video_and_partial_failure(self):
        with tempfile.TemporaryDirectory() as area:
            brief = self.brief(4)
            def fetch(url):
                video_id = url.rsplit('/', 1)[1]
                if video_id.endswith('0'):
                    raise OSError('offline')
                if video_id.endswith('1'):
                    return {'id': video_id, 'view_count': None}
                if video_id.endswith('2'):
                    return {'id': 'other', 'view_count': 1000000}
                return {'id': video_id, 'view_count': 42}
            report = collect(brief, Path(area), fetch)
            self.assertEqual(len(report['selecionados']), 1)
            self.assertEqual(len(report['falhas']), 3)
            self.assertEqual(report['selecionados'][0]['view_count'], 42)

    def test_invalid_and_duplicate_inputs(self):
        brief = self.brief(2)
        brief['candidatos'][1]['url'] = brief['candidatos'][0]['url']
        with self.assertRaises(ValueError):
            validate(brief)
        brief['candidatos'][1]['url'] = 'https://example.com/@teste/video/123'
        with self.assertRaises(ValueError):
            validate(brief)

    def test_total_failure_never_marks_a_shortlist_done(self):
        with tempfile.TemporaryDirectory() as area:
            folder = Path(area)
            with self.assertRaises(ValueError):
                collect(self.brief(1), folder, lambda _: {'id': 'wrong'})
            self.assertFalse((folder / 'resultado.txt').exists())
            self.assertEqual(len(json.loads((folder / 'falhas.json').read_text(encoding='utf-8'))), 1)


if __name__ == '__main__':
    unittest.main()
