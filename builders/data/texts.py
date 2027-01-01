"""The text files of the Switch games: bin/message/English/common/*.dat in Sword and Shield, message/dat/English/common/*.dat in Scarlet and Violet,
Legends: Arceus and Legends: Z-A. A file is a list of lines; the characters of each are mixed with a key that goes on from line to line."""
import re
import struct

import numpy as np

FIRST_KEY, NEXT_KEY = 0x7C89, 0x2983
VARIABLE, NEW_LINE = 0x10, 0xBE01


def _keys(first, count):
    """the key of every character: the one before, turned by three bits"""
    out, key = np.empty(count, np.uint16), first
    for i in range(count):
        out[i] = key
        key = (key << 3 | key >> 13) & 0xFFFF
    return out


def lines(data):
    """the lines of a file, without their variables"""
    sections, count, _, first, start = struct.unpack_from('<HHIII', data, 0)
    if sections != 1 or first:
        raise ValueError('Not a text file of a Switch game')
    out = []
    for n in range(count):
        at, length = struct.unpack_from('<IH', data, start + 4 + 8 * n)
        text = np.frombuffer(data, '<u2', length, start + at) ^ _keys((FIRST_KEY + NEXT_KEY * n) & 0xFFFF, length)
        out.append(_plain(text.tolist()))
    return out


def _plain(units):
    text, at = [], 0
    while at < len(units) and units[at]:
        if units[at] == VARIABLE:
            size, code = units[at + 1:at + 3]
            text.append(10 if code == NEW_LINE else 0)
            at += 2 + size
        else:
            text.append(units[at])
            at += 1
    text = struct.pack('<%dH' % len(text), *text).decode('utf-16-le', 'replace').replace('\0', '')
    return text.replace('\u2019', "'").replace('\u2018', "'").replace('\ue300', '$')


def flat(text):
    """a text of several lines as one"""
    return re.sub(r'(\w)-\n(\w)', r'\1-\2', text).replace('\n', ' ').replace('\u3000', ' ').replace('  ', ' ').strip()
