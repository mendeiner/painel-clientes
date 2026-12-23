import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from preparar_export import destination


class ExportFoldersTest(unittest.TestCase):
    def test_reuses_existing_folder_and_rejects_an_ambiguous_code(self):
        with TemporaryDirectory() as area:
            root = Path(area).resolve()
            parent = root / 'Teste' / 'Reels'
            current = parent / 'R123ABCD - Teste'
            current.mkdir(parents=True)
            self.assertEqual(destination(root, 'Teste', 'reel', 'r123abcd'), current)
            self.assertEqual(destination(root, 'Teste', 'reel', 'R123ABCD'), current)
            (parent / 'R123ABCD').mkdir()
            with self.assertRaises(ValueError):
                destination(root, 'Teste', 'reel', 'R123ABCD')
            with self.assertRaises(ValueError):
                destination(root, '..', 'stories', '2026-12-23')
            with self.assertRaises(ValueError):
                destination(root, 'Teste', 'stories', '2026-02-30')

    def test_preview_matches_stories_reels_and_feed_without_crossing_brands(self):
        with TemporaryDirectory() as area:
            root = Path(area).resolve()
            (root / 'Teste').mkdir()
            (root / 'Teste B').mkdir()
            posts = {
                'story': {'id': 'a' * 32, 'brand': 'teste', 'date': '2026-12-23', 'platforms': ['IG Story']},
                'reel_a': {'id': 'a' * 24 + '11111111', 'brand': 'teste', 'date': '2026-12-23', 'platforms': ['IG Reel']},
                'reel_b': {'id': 'a' * 24 + '22222222', 'brand': 'teste', 'date': '2026-12-23', 'platforms': ['IG Reel']},
                'feed': {'id': 'a' * 24 + '33333333', 'brand': 'teste', 'date': '2026-12-23', 'platforms': ['IG Feed']},
            }
            story = destination(root, 'Teste', 'stories', '2026-12-23')
            for name in ('04.mp4', '01.mp4', '03.jpg', '02.mp4'):
                (story / name).write_bytes(b'mock story export')
            (story / '05.mp4').touch()
            reels = [destination(root, 'Teste', 'reel', code) for code in ('R11111111', 'R22222222')]
            for name, folder in zip(('teste-a.mp4', 'teste-b.mp4'), reels):
                (folder / name).write_bytes(b'mock reel export')
            legacy = root / 'Teste' / 'Dezembro'
            legacy.mkdir()
            (legacy / 'sem-codigo.mp4').write_bytes(b'unknown')
            feed = destination(root, 'Teste', 'post', 'P33333333')
            for name in ('02.png', '01.jpg'):
                (feed / name).write_bytes(b'mock carousel export')
            wrong_brand = destination(root, 'Teste B', 'reel', 'R11111111')
            (wrong_brand / 'outra-marca.mp4').write_bytes(b'different client')
            manifest = root / 'manifesto.json'
            manifest.write_text(json.dumps({'brands': {'teste': 'Teste', 'teste-b': 'Teste B'}, 'posts': list(posts.values())}), encoding='utf-8')
            project = Path(__file__).resolve().parents[1]
            php = str(project / 'tools' / 'php' / 'php.exe') if os.name == 'nt' else 'php'

            def inspect():
                result = subprocess.run(
                    [php, str(project / 'tools' / 'conferir_exports.php'), str(root), str(manifest)],
                    check=True, capture_output=True,
                )
                return json.loads(result.stdout)

            result = inspect()
            matched = result['posts']
            self.assertEqual(set(matched), {post['id'] for post in posts.values()})
            self.assertEqual([f['name'] for f in matched[posts['story']['id']]], ['01.mp4', '02.mp4', '03.jpg', '04.mp4'])
            self.assertEqual([f['name'] for f in matched[posts['feed']['id']]], ['01.jpg', '02.png'])
            self.assertEqual({row['file']['name']: row['reason'] for row in result['pending']}, {
                '05.mp4': 'enviando', 'outra-marca.mp4': 'sem_post', 'sem-codigo.mp4': 'sem_post',
            })
            story_file = story / '02.mp4'
            story_file.write_bytes(b'updated mock story export')
            revised = inspect()
            since = revised['posts'][posts['story']['id']]
            before = matched[posts['story']['id']]
            self.assertNotEqual(before[1]['md5Checksum'], since[1]['md5Checksum'])
            self.assertEqual(before[0]['md5Checksum'], since[0]['md5Checksum'])
            (reels[0] / 'outro-reel.mp4').write_bytes(b'mock duplicate reel export')
            ambiguous = inspect()
            self.assertNotIn(posts['reel_a']['id'], ambiguous['posts'])
            self.assertEqual(sum(row['reason'] == 'ambiguo' for row in ambiguous['pending']), 2)


if __name__ == '__main__':
    unittest.main()
