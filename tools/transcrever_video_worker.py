"""Transcribe a pilot video locally, keeping segment and word timestamps."""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path


def transcribe(source, output, model_name='small', language=None, ffmpeg='ffmpeg'):
    from faster_whisper import WhisperModel
    import numpy as np

    source = source.resolve(strict=True)
    stat = source.stat()
    identity = {'arquivo': str(source), 'bytes': stat.st_size, 'modificado_ns': stat.st_mtime_ns,
                'modelo': model_name, 'idioma_solicitado': language}
    if output.is_file():
        saved = json.loads(output.read_text(encoding='utf-8'))
        if saved.get('origem') == identity:
            return saved
        raise ValueError('A transcrição existente pertence a outro arquivo ou configuração.')
    model = WhisperModel(model_name, device='cpu', compute_type='int8', cpu_threads=4)
    decoded = subprocess.run([ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-i', str(source),
                              '-map', '0:a:0', '-ar', '16000', '-ac', '1', '-f', 'f32le', 'pipe:1'],
                             capture_output=True, check=True, timeout=120)
    audio = np.frombuffer(decoded.stdout, dtype='<f4')
    if not audio.size:
        raise ValueError('O arquivo não contém áudio para transcrever.')
    segments, info = model.transcribe(audio, language=language, word_timestamps=True,
                                      condition_on_previous_text=False, beam_size=5)
    data = {'origem': identity, 'idioma': info.language, 'probabilidade_idioma': info.language_probability,
            'duracao': info.duration, 'segmentos': [
                {'inicio': segment.start, 'fim': segment.end, 'texto': segment.text.strip(),
                 'sem_fala_probabilidade': segment.no_speech_prob,
                 'palavras': [{'inicio': word.start, 'fim': word.end, 'texto': word.word,
                               'probabilidade': word.probability} for word in segment.words or []]}
                for segment in segments]}
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=output.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            json.dump(data, file, ensure_ascii=False, indent=2)
        except BaseException:
            file.close()
            temp.unlink(missing_ok=True)
            raise
    try:
        os.replace(temp, output)
    finally:
        temp.unlink(missing_ok=True)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('--saida', type=Path, default=Path('transcricao.json'))
    parser.add_argument('--modelo', default='small')
    parser.add_argument('--idioma')
    parser.add_argument('--ffmpeg', default='ffmpeg')
    args = parser.parse_args()
    try:
        data = transcribe(args.video, args.saida, args.modelo, args.idioma, args.ffmpeg)
    except (ImportError, OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
        parser.exit(1, f'Falha ao transcrever o vídeo: {error}\n')
    print(f'Transcrição salva: {len(data["segmentos"])} segmentos em {data["idioma"]}.')


if __name__ == '__main__':
    main()
