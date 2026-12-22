"""Start one offline model in the foreground. Ctrl-C stops the server."""

import os
import secrets
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

MODEL = "mlx-community/Qwen3-VL-2B-Instruct-4bit"
REVISION = "9c4f5209e57b31f4b9dfba735de3fb983739c9cc"

if __name__ == "__main__":
    if sys.argv[1:] == ["--setup"]:
        print(snapshot_download(MODEL, revision=REVISION))
        sys.exit(0)

    os.environ["HF_HUB_OFFLINE"] = "1"
    try:
        model = Path(snapshot_download(MODEL, revision=REVISION, local_files_only=True))
        if not (model / "model.safetensors").is_file():
            raise FileNotFoundError
    except (OSError, ValueError):
        sys.exit("Model missing. Run pnpm setup:flux:mlx first.")

    cache = Path.home() / ".cache/flux-motion"
    cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    key = cache / "mlx.key"
    if not key.exists():
        with os.fdopen(
            os.open(key, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
        ) as f:
            f.write(secrets.token_urlsafe(32))
    os.environ["MLX_VLM_SERVER_API_KEY"] = key.read_text().strip()
    if not os.environ["MLX_VLM_SERVER_API_KEY"]:
        sys.exit("Empty local key. Remove ~/.cache/flux-motion/mlx.key and retry.")
    print(f"Starting {MODEL} on 127.0.0.1:8098. Stop with Ctrl-C.", flush=True)
    os.execv(
        sys.executable,
        [
            sys.executable,
            "-m",
            "mlx_vlm.server",
            "--host",
            "127.0.0.1",
            "--port",
            "8098",
            "--model",
            str(model),
            "--max-num-seqs",
            "1",
            "--max-tokens",
            "256",
            "--vision-cache-size",
            "8",
        ],
    )
