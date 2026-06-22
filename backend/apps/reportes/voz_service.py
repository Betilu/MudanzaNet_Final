"""Comandos de voz / texto natural → consulta de reporte (Whisper + GPT + execute_report)."""

from __future__ import annotations

import json
import logging
from typing import Any

from django.conf import settings

from .query import execute_report, headers_for_keys
from .registry import list_sources_meta
from .serializers import EjecutarReporteSerializer

logger = logging.getLogger(__name__)


class VozReporteError(Exception):
    def __init__(self, message: str, code: str = 'voz_error'):
        super().__init__(message)
        self.code = code


def _cliente_openai():
    if not settings.OPENAI_API_KEY:
        raise VozReporteError('OPENAI_API_KEY no está configurada en el servidor.', 'openai_no_config')
    from openai import OpenAI

    return OpenAI(api_key=settings.OPENAI_API_KEY)


def transcribir_audio(archivo, nombre: str = 'comando.webm') -> str:
    cliente = _cliente_openai()
    archivo.seek(0)
    contenido = archivo.read()
    if not contenido:
        raise VozReporteError('El audio está vacío.', 'audio_vacio')
    try:
        resp = cliente.audio.transcriptions.create(
            model=settings.OPENAI_WHISPER_MODEL,
            file=(nombre, contenido, 'audio/webm'),
            language='es',
        )
    except Exception as exc:
        logger.exception('Whisper transcription failed')
        raise VozReporteError('No se pudo transcribir el audio.', 'whisper_error') from exc
    texto = (getattr(resp, 'text', None) or '').strip()
    if not texto:
        raise VozReporteError('No se detectó voz en el audio.', 'sin_transcripcion')
    return texto


def _catalogo_compacto() -> list[dict[str, Any]]:
    out = []
    for src in list_sources_meta():
        out.append({
            'slug': src['slug'],
            'label': src['label'],
            'columnas': [
                {
                    'key': c['key'],
                    'label': c['label'],
                    'type': c.get('type'),
                    'filter_ops': c.get('filter_ops', []),
                }
                for c in src.get('columns', [])
            ],
            'orden_defecto': src.get('default_order', []),
        })
    return out


def interpretar_texto_reporte(texto: str) -> dict[str, Any]:
    cliente = _cliente_openai()
    catalogo = _catalogo_compacto()
    sistema = (
        'Conviertes preguntas en español sobre datos de una empresa de mudanzas en una consulta JSON '
        'para el motor de reportes. Usa SOLO slugs de fuente y keys de columnas del catálogo. '
        'Fechas en ISO (YYYY-MM-DD). Estados comunes reservas: pendiente, confirmada, en_proceso, '
        'completada, cancelada. Cotizaciones: borrador, enviada, aceptada, rechazada, expirada. '
        'Pagos: pendiente, procesando, completado, fallido. '
        'Responde únicamente JSON con esta forma: '
        '{"fuente":"...","columnas":["..."],"filtros":[{"field":"...","op":"...","value":"..."}],'
        '"orden":[{"field":"...","desc":true}],"interpretacion":"..."}'
    )
    usuario = f'Catálogo:\n{json.dumps(catalogo, ensure_ascii=False)}\n\nComando:\n{texto}'
    try:
        resp = cliente.chat.completions.create(
            model=settings.OPENAI_CHAT_MODEL,
            messages=[
                {'role': 'system', 'content': sistema},
                {'role': 'user', 'content': usuario},
            ],
            temperature=0.1,
            response_format={'type': 'json_object'},
        )
        raw = resp.choices[0].message.content or '{}'
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise VozReporteError('La IA devolvió un formato inválido.', 'json_invalido') from exc
    except Exception as exc:
        logger.exception('GPT interpret failed')
        raise VozReporteError('No se pudo interpretar el comando.', 'gpt_error') from exc

    consulta = {
        'fuente': data.get('fuente'),
        'columnas': data.get('columnas') or [],
        'filtros': data.get('filtros') or [],
        'orden': data.get('orden') or [],
        'limit': 150,
        'offset': 0,
    }
    ser = EjecutarReporteSerializer(data=consulta)
    if not ser.is_valid():
        raise VozReporteError(
            f'Consulta no válida: {ser.errors}',
            'consulta_invalida',
        )
    return {
        **ser.validated_data,
        'interpretacion': (data.get('interpretacion') or '').strip() or texto,
    }


def ejecutar_consulta(consulta: dict[str, Any], empresa=None) -> dict[str, Any]:
    rows, total = execute_report(
        consulta['fuente'],
        consulta['columnas'],
        filters=consulta.get('filtros'),
        order=consulta.get('orden'),
        limit=consulta.get('limit', 150),
        offset=consulta.get('offset', 0),
        empresa=empresa,
    )
    headers = headers_for_keys(consulta['fuente'], consulta['columnas'])
    return {
        'total': total,
        'limit': consulta.get('limit', 150),
        'offset': consulta.get('offset', 0),
        'columnas': [{'key': k, 'label': lab} for k, lab in headers],
        'filas': rows,
    }


def procesar_comando_voz(*, texto: str | None = None, audio=None, empresa=None) -> dict[str, Any]:
    transcripcion = (texto or '').strip()
    if audio and not transcripcion:
        nombre = getattr(audio, 'name', None) or 'comando.webm'
        transcripcion = transcribir_audio(audio, nombre)
    if not transcripcion:
        raise VozReporteError('Indica audio o texto.', 'entrada_vacia')

    consulta = interpretar_texto_reporte(transcripcion)
    interpretacion = consulta.pop('interpretacion', transcripcion)
    resultado = ejecutar_consulta(consulta, empresa=empresa)
    return {
        'texto': transcripcion,
        'interpretacion': interpretacion,
        'consulta': {
            'fuente': consulta['fuente'],
            'columnas': consulta['columnas'],
            'filtros': consulta.get('filtros') or [],
            'orden': consulta.get('orden') or [],
        },
        'resultado': resultado,
    }
