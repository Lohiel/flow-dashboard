#!/usr/bin/env python3
"""Gera icon.png (512x512) e icon.ico válidos para o Flow Dashboard.

Estilo: círculo Tokyo Night (azul #7aa2f7) com onda escura (#1a1b26).
PNG puro via stdlib (zlib+struct) — sem dependências externas.
"""
import math
import struct
import zlib
from pathlib import Path

BG = (26, 27, 38, 0)        # transparente fora do círculo
BLUE = (122, 162, 247, 255)  # tokyo blue
DARK = (26, 27, 38, 255)     # tokyo bg (onda)


def circle_icon(size: int) -> bytes:
    """Retorna scanlines RGBA de um círculo com onda."""
    rows = []
    cx = cy = (size - 1) / 2.0
    r = size / 2.0 - size * 0.02  # margem de 2%
    for y in range(size):
        row = bytearray()
        for x in range(size):
            dx = (x - cx) / r
            dy = (y - cy) / r
            dist = (dx * dx + dy * dy) ** 0.5
            if dist > 1.0:
                row += bytes(BG)
                continue
            # onda: senoide horizontal na metade inferior (suave)
            wave_y = cy + r * 0.25
            wave_line = wave_y - r * 0.14 * math.sin(dx * math.pi)
            px = DARK if y > wave_line else BLUE
            if dist > 0.97:  # borda suave
                alpha = max(0, min(255, int(255 * (1.0 - dist) / 0.03)))
                px = (px[0], px[1], px[2], alpha)
            row += bytes(px)
        rows.append(bytes(row))
    return b"".join(rows)


def write_png(path: Path, size: int) -> None:
    raw = b"".join(b"\x00" + circle_icon(size)[y * size * 4:(y + 1) * size * 4] for y in range(size))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8-bit RGBA
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)
    print(f"{path}: {size}x{size} RGBA PNG ({len(png)} bytes)")


def write_ico(path: Path, sizes: list[int]) -> None:
    """ICO com imagens PNG embutidas (formato Vista+)."""
    images = []
    for s in sizes:
        png_path = path.parent / f"ico_tmp_{s}.png"
        write_png(png_path, s)
        images.append((s, png_path.read_bytes()))
        png_path.unlink()

    header = struct.pack("<HHH", 0, 1, len(images))  # ico, 1 imagem, N entradas
    offset = 6 + 16 * len(images)
    entries = b""
    payload = b""
    for s, data in images:
        entries += struct.pack(
            "<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(data), offset
        )
        payload += data
        offset += len(data)
    path.write_bytes(header + entries + payload)
    print(f"{path}: ICO com {len(images)} tamanhos ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    icons = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
    write_png(icons / "icon.png", 512)
    write_ico(icons / "icon.ico", [16, 32, 64, 128])
    print("OK")
