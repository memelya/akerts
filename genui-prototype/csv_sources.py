"""Источники CSV: основной файл канала со всей историей и файлы обновлений с более коротким периодом.

Основные файлы:  date/push-sms.csv, date/success-screen.csv
Обновления:      date/push-sms-update-<дата начала>.csv, date/success-screen-update-<дата начала>.csv
                 (подходит любое имя, начинающееся с push-sms-update / success-screen-update)

Каждый файл отвечает за свой период: обновление — от своей первой даты до первой даты следующего обновления,
основной файл — всё, что раньше первого обновления. Строки файла вне его периода не используются, даже если они есть.
Так основной файл можно не перевыгружать: достаточно положить обновление с нужной даты.
"""
import re

BASES = {'communication': 'push-sms.csv', 'success_screen': 'success-screen.csv'}
PREFIXES = {'communication': 'push-sms-update', 'success_screen': 'success-screen-update'}
ROLE_LABELS = {'base': 'основной', 'update': 'обновление'}


def update_channel(name):
    """Канал файла обновления по имени или None."""
    lower = name.casefold()
    if not lower.endswith('.csv'):
        return None
    for channel, prefix in PREFIXES.items():
        if lower.startswith(prefix):
            return channel
    return None


def discover(folder):
    """Файлы данных в папке date (без вложенных папок): (имя, канал, роль). Основные — первыми."""
    found = [(name, channel, 'base') for channel, name in BASES.items()]
    if folder.exists():
        updates = sorted((p.name, update_channel(p.name)) for p in folder.iterdir() if p.is_file() and update_channel(p.name))
        found += [(name, channel, 'update') for name, channel in updates]
    return found


def human(date):
    return date[8:10] + '.' + date[5:7] + '.' + date[:4] if date else '—'


def compose(parsed):
    """parsed: [{'name', 'channel', 'role', 'rows'}]. Возвращает (строки к импорту, сводку по каждому файлу).
    Сводка: период в файле, период, за который файл используется, сколько строк взято и сколько пропущено."""
    rows_out, summary = [], {}
    for channel in BASES:
        files = [f for f in parsed if f['channel'] == channel and f['rows']]
        for f in files:
            dates = [r['date'] for r in f['rows']]
            f['from'], f['to'] = min(dates), max(dates)
        base = [f for f in files if f['role'] == 'base']
        updates = sorted((f for f in files if f['role'] == 'update'), key=lambda f: (f['from'], f['name']))
        # Два обновления с одной датой начала: используется последнее по имени, остальные — целиком пропущены.
        chain, seen = [], {}
        for f in updates:
            seen[f['from']] = f
        chain = [(f, f['from']) for f in sorted(seen.values(), key=lambda f: f['from'])]
        owners = [(f, '') for f in base] + chain
        for index, (f, start) in enumerate(owners):
            end = next((s for _, s in owners[index + 1:] if s > start), None)
            used = [r for r in f['rows'] if r['date'] >= start and (end is None or r['date'] < end)]
            rows_out.extend(used)
            used_dates = [r['date'] for r in used]
            summary[f['name']] = {'role': f['role'], 'from': f['from'], 'to': f['to'], 'used': len(used), 'ignored': len(f['rows']) - len(used),
                                  'usedFrom': min(used_dates) if used_dates else None, 'usedTo': max(used_dates) if used_dates else None,
                                  'ownFrom': start or None, 'ownTo': end}
        for f in updates:
            if f['name'] not in summary:
                summary[f['name']] = {'role': 'update', 'from': f['from'], 'to': f['to'], 'used': 0, 'ignored': len(f['rows']),
                                      'usedFrom': None, 'usedTo': None, 'ownFrom': f['from'], 'ownTo': None, 'replacedBy': seen[f['from']]['name']}
    for name, s in summary.items():
        s['note'] = note(s)
    return rows_out, summary


def note(s):
    """Пояснение для списка файлов: за какой период файл используется."""
    if not s['used']:
        return ('не используется: обновление с той же датой начала — ' + s['replacedBy']) if s.get('replacedBy') else \
            'не используется: весь период перекрыт обновлениями'
    text = ROLE_LABELS[s['role']] + ' · используется ' + human(s['usedFrom']) + '–' + human(s['usedTo'])
    if s['ignored']:
        text += ' · не учтено строк вне периода: ' + format(s['ignored'], ',').replace(',', ' ') + (
            ' (с ' + human(s['ownTo']) + ' действует обновление)' if s.get('ownTo') else '')
    return text


def start_from_name(name):
    match = re.search(r'(\d{4}-\d{2}-\d{2})', name)
    return match.group(1) if match else None
