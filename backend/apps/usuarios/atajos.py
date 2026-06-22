"""Validación de atajos de teclado guardados en preferencias_ui del usuario."""

MAX_ATAJOS = 40
ACCIONES_VALIDAS = {'emit', 'navigate', 'toggle_sidebar', 'logout'}
MODIFICADORES = ('ctrl', 'alt', 'shift', 'meta')


def _combo_normalizada(combo: dict | None) -> dict | None:
    if not combo or not isinstance(combo, dict):
        return None
    key = str(combo.get('key') or '').strip().lower()
    if not key or len(key) > 20:
        return None
    return {
        'ctrl': bool(combo.get('ctrl')),
        'alt': bool(combo.get('alt')),
        'shift': bool(combo.get('shift')),
        'meta': bool(combo.get('meta')),
        'key': key,
    }


def _firma_combo(combo: dict) -> str:
    parts = []
    for mod in MODIFICADORES:
        if combo.get(mod):
            parts.append(mod)
    parts.append(combo.get('key', ''))
    return '+'.join(parts)


def validar_preferencias_ui(data):
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise ValueError('preferencias_ui debe ser un objeto JSON.')

    habilitado = bool(data.get('habilitado', True))
    raw_atajos = data.get('atajos', [])
    if raw_atajos is None:
        raw_atajos = []
    if not isinstance(raw_atajos, list):
        raise ValueError('atajos debe ser una lista.')

    if len(raw_atajos) > MAX_ATAJOS:
        raise ValueError(f'Máximo {MAX_ATAJOS} atajos por usuario.')

    vistos_combo = set()
    vistos_id = set()
    limpios = []

    for item in raw_atajos:
        if not isinstance(item, dict):
            continue
        sid = str(item.get('id') or '').strip()
        if not sid or sid in vistos_id:
            continue
        accion = str(item.get('accion') or 'emit').strip().lower()
        if accion not in ACCIONES_VALIDAS:
            raise ValueError(f'Acción no válida: {accion}')
        combo = _combo_normalizada(item.get('combo'))
        if not combo:
            raise ValueError(f'Combinación de teclas inválida en atajo {sid}.')
        firma = _firma_combo(combo)
        if firma in vistos_combo:
            raise ValueError(f'Combinación duplicada: {firma}')
        vistos_combo.add(firma)
        vistos_id.add(sid)
        limpio = {
            'id': sid,
            'accion': accion,
            'habilitado': bool(item.get('habilitado', True)),
            'combo': combo,
        }
        if accion == 'navigate' and item.get('path'):
            limpio['path'] = str(item['path']).strip()
        if accion == 'emit' and item.get('evento'):
            limpio['evento'] = str(item['evento']).strip()
        if item.get('etiqueta'):
            limpio['etiqueta'] = str(item['etiqueta']).strip()[:80]
        limpios.append(limpio)

    return {'habilitado': habilitado, 'atajos': limpios}
