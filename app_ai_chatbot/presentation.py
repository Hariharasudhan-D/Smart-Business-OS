"""Turn text tables into narrow-screen cards without interpreting any HTML."""
import re


def cells(line):
    return [part.strip() for part in line.strip('|').split('|')]


def answer_blocks(answer):
    blocks = []
    lines = [line.strip() for line in answer.replace('**', '').splitlines() if line.strip()]
    i = 0
    while i < len(lines):
        line = lines[i]
        i += 1
        if '|' in line and i < len(lines) and '|' in lines[i]:
            headers = cells(line)
            separators = cells(lines[i])
            if (len(headers) == len(separators) and i + 1 < len(lines)
                    and len(cells(lines[i + 1])) == len(headers)
                    and all(re.fullmatch(r':?-+:?', s) for s in separators)):
                i += 1
                while i < len(lines) and '|' in lines[i] and len(cells(lines[i])) == len(headers):
                    fields = list(zip(headers, cells(lines[i])))
                    rank = fields.pop(0)[1] if headers[0].lower() in ('rank', '#', 'no.', 'no') else ''
                    title = fields.pop(0)[1]
                    blocks.append(dict(title=title, rank=rank, fields=fields))
                    i += 1
                continue
        blocks.append(dict(text=re.sub(r'^#{1,6}\s+', '', line)))
    return blocks
