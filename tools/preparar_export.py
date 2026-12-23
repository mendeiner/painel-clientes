"""Create or reuse one destination inside the existing synced export tree."""

import argparse
from datetime import date
from pathlib import Path
import re


WINDOWS_RESERVED = re.compile(r'(?i)^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)')
POST_CODE = re.compile(r'[A-Z0-9]{4,12}')
MEDIA_FOLDERS = {'stories': 'Stories', 'reel': 'Reels', 'post': 'Posts'}


def destination(root: Path, brand: str, kind: str, key: str) -> Path:
    """Reserve a daily Story or per-post Reel/Feed folder without moving exports."""
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError('A raiz de exports precisa ser uma pasta.')
    if (
        not brand
        or brand != brand.strip(' .')
        or WINDOWS_RESERVED.match(brand)
        or re.search(r'[<>:"/\\|?*\x00-\x1f]', brand)
    ):
        raise ValueError('Informe o nome de uma pasta de marca, dentro da raiz de exports.')
    brand_path = root / brand
    if not brand_path.is_dir() or brand_path.resolve() != brand_path:
        raise ValueError('A pasta da marca não existe diretamente na raiz de exports.')
    if kind not in MEDIA_FOLDERS:
        raise ValueError('Escolha stories, reel ou post.')

    parent = brand_path / MEDIA_FOLDERS[kind]
    if parent.resolve() != parent:
        raise ValueError('A pasta de destino aponta para outro local.')
    if kind == 'stories':
        if date.fromisoformat(key).isoformat() != key:
            raise ValueError('A data dos Stories precisa estar no formato AAAA-MM-DD.')
        target = parent / key
    else:
        code = key.upper()
        if not POST_CODE.fullmatch(code):
            raise ValueError('O código do post precisa ter entre 4 e 12 letras ou números.')
        pattern = re.compile(rf'^{code}(?: - .+)?$', re.IGNORECASE)
        existing = [entry for entry in parent.iterdir() if pattern.fullmatch(entry.name)] if parent.is_dir() else []
        if len(existing) > 1:
            raise ValueError('Existe mais de uma pasta com esse código. Confira a pasta antes de exportar.')
        target = existing[0] if existing else parent / code

    if target.resolve() != target:
        raise ValueError('A pasta de destino aponta para outro local.')
    target.mkdir(parents=True, exist_ok=True)
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raiz', required=True, type=Path, help='Raiz de exports sincronizada com o Drive.')
    parser.add_argument('--marca', required=True, help='Nome da pasta existente da marca.')
    parser.add_argument('tipo', choices=MEDIA_FOLDERS)
    parser.add_argument('referencia', help='Data AAAA-MM-DD para Stories ou código para Reel e Feed.')
    args = parser.parse_args()
    try:
        print(destination(args.raiz, args.marca, args.tipo, args.referencia))
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f'Não foi possível preparar a pasta de exportação: {error}\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
