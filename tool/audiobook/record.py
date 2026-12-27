#!/usr/bin/env python3
"""Reads the technical book aloud with Kokoro's Heart voice, on this computer, from tool/audiobook/lines.mjs's file.

  python3.11 -m venv v && v/bin/pip install mlx-audio "misaki[en]" soundfile torch==2.7.1
  v/bin/pip install https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl
  v/bin/python tool/audiobook/record.py <lines.json> ~/.config/uplink/audiobook/under_the_hood [--workers 2]

It runs on Apple's graphics chip: two workers read about 17 times faster than speech on an M5 (the processor, 5 times).

For each chapter: <chapter>.m4a, <chapter>.json (the second each line starts at) and <chapter>.txt (the lines, as the
page has them); for each picture pictures/<chapter>-<n>.m4a. A chapter recorded already is left alone, so a run that
stopped goes on where it was: delete a chapter's files to record it again. KEEP THE FOLDER: it is too big for git, and
the site's deploy takes away whatever the build lacks. Needs ffmpeg.
"""
import json, multiprocessing as mp, os, re, signal, subprocess, sys, time

RATE = 24000
UNITS = [(r'\b[kK]b(?:it)?/s\b', 'kilobits per second'), (r'\bMb(?:it)?/s\b', 'megabits per second'), (r'\bGb(?:it)?/s\b', 'gigabits per second'),
         (r'\bKi?B\b', 'kilobytes'), (r'\bMi?B\b', 'megabytes'), (r'\bGB\b', 'gigabytes'), (r'\bTB\b', 'terabytes'), (r'(?<=bytes)/s\b', ' per second'), (r'\bkHz\b', 'kilohertz'), (r'(?<=\d) ?ms\b', ' milliseconds')]

# Names the voice gets wrong, written as they sound.
NAMES = [(r'\bIPv([46])\b', r'I P version \1'), (r'\bQwen', 'Kwen '), (r'\bTDLib\b', 'T D lib'), (r'\blibgm\b', 'lib G M'), (r'\bRNNoise\b', 'R N Noise'),
         (r'\b(Ed|X)25519\b', r'\1 2 5 5 1 9'), (r'\bdot im\b', 'dot I M'), (r'\bdot st\b', 'dot S T'), (r"\bm/44'/60'/0'/0/(\w+)", r"M, 44, 60, zero, zero, \1"),
         (r'\bsecp256k1\b', 'sec P 256 K 1'), (r'\bsha256\b', 'SHA 256'), (r'(?<=\d)/(?=\d+\b)', ' slash '), (r'(?<=[A-Za-z])/(?=\d+\b)', ' ')]


def code(m):
    """A name or a scrap of code as somebody would say it."""
    s = m.group(1)
    s = re.sub(r'\b(?:https?|wss?)://', '', s)
    s = re.sub(r'\b0x([0-9a-fA-F]{12,})\b', address, s)
    if re.fullmatch(r'[\w-]+(?:\.[\w-]+)+(?:/\S*)?', s):  # an address or a file
        s = s.replace('/', ' slash ').replace('.', ' dot ')
    s = re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', s)
    s = re.sub(r'[A-Z]{2,}(?:_[A-Z]+)+', lambda x: x.group(0).lower(), s)
    s = re.sub(r'\bNAME\b', 'name', s)
    s = re.sub(r'[|,;]', ', ', s)
    s = re.sub(r'[_{}\[\]()<>"\'`*=…$#]|::|->|=>', ' ', s)
    return ' ' + re.sub(r'(?:\s*,)+', ',', re.sub(r'\s+', ' ', s)).strip(' ,') + ' '


def address(m):
    return ' the address ending ' + ' '.join(m.group(1)[-4:]) + ' '


def spoken(line):
    s = line['say']
    s = re.sub('\u0001(.*?)\u0002', code, s)
    s = re.sub(r'\b0x([0-9a-fA-F]{12,})\b', address, s)
    s = re.sub(r'\b((?:[a-z][\w-]*\.)+(?:im|com|co|fi|sh|dev|org))((?:/[\w.-]*\w)*)', lambda m: m.group(1).replace('.', ' dot ') + m.group(2).replace('/', ' slash ').replace('.', ' dot '), s)
    s = re.sub(r'\b(\d+)\.(\d+)\.(\d+)\b', r'\1 point \2 point \3', s)
    s = re.sub(r'(\d+)\^(\d+)', r'\1 to the power \2', s)
    for a, b in UNITS + NAMES:
        s = re.sub(a, b, s)
    for a, b in {'½': ' a half', '¼': ' a quarter', '⅛': ' an eighth', '×': ' times ', '−': ' minus ', '–': ' to ', '‖': ' joined to ', '›': ',', '·': ',', 'MON': 'Mon'}.items():
        s = re.sub(r'\bMON\b', b, s) if a == 'MON' else s.replace(a, b)
    s = re.sub(r'[\u0001\u0002]', ' ', s)
    s = re.sub(r'\s+([,.;:?!)])', r'\1', re.sub(r'\s+', ' ', s)).strip()
    s = s.replace('?:', '?')
    if line['tag'] == 'H1':
        s = re.sub(r'^(\d+)\. ', r'Chapter \1. ', s)
    return s if re.search(r'[.!?:]["”)]?$', s) else s + '.'


def save(audio, path):
    import soundfile as sf
    wav = path + '.wav'
    sf.write(wav, audio, RATE)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart', '-f', 'mp4', path + '.part'], check=True)
    os.remove(wav)
    os.replace(path + '.part', path)


def record(jobs):
    chapter, out = jobs
    import numpy as np
    global VOICE
    if 'VOICE' not in globals():
        import warnings
        warnings.filterwarnings('ignore')
        from mlx_audio.tts.utils import load_model
        VOICE = load_model('mlx-community/Kokoro-82M-bf16')
    base = os.path.join(out, chapter['file'])
    t0 = time.time()
    parts, starts, at = [], [], 0
    def add(a):
        nonlocal at
        parts.append(a); at += len(a)
    quiet = lambda s: np.zeros(int(RATE * s), dtype=np.float32)
    for line in chapter['lines']:
        head = line['tag'].startswith('H')
        if parts:
            add(quiet(.6 if head or line.get('pic') else .25))
        starts.append(round(at / RATE, 2))
        said = np.concatenate([np.array(r.audio, dtype=np.float32).reshape(-1) for r in VOICE.generate(spoken(line), voice='af_heart', lang_code='a')])
        if line.get('pic'):
            save(said, os.path.join(out, 'pictures', line['pic'] + '.m4a'))
        add(said)
        if head or line.get('pic'):
            add(quiet(.35))
    save(np.concatenate(parts), base + '.m4a')
    open(base + '.txt', 'w').write('\n'.join(l['text'] for l in chapter['lines']) + '\n')
    json.dump(starts, open(base + '.json', 'w'))  # last: a chapter with it is whole
    return f"{chapter['file']}: {at / RATE / 60:.1f} min, made in {(time.time() - t0) / 60:.1f}"


if __name__ == '__main__':
    lines, out = sys.argv[1], os.path.expanduser(sys.argv[2])
    workers = int(sys.argv[sys.argv.index('--workers') + 1]) if '--workers' in sys.argv else 2
    if '--print' in sys.argv:
        for c in json.load(open(lines)):
            for l in c['lines']:
                print(c['file'], l['tag'], spoken(l), sep='\t')
        sys.exit()
    os.makedirs(os.path.join(out, 'pictures'), exist_ok=True)
    todo = [c for c in json.load(open(lines)) if not os.path.exists(os.path.join(out, c['file'] + '.json'))]
    todo.sort(key=lambda c: -sum(len(l['say']) for l in c['lines']))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))  # so that its workers stop with it
    with mp.get_context('spawn').Pool(workers) as pool:
        for done in pool.imap_unordered(record, [(c, out) for c in todo]):
            print(done, flush=True)
